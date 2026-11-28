/**
 * INTEGRATION POINT 1 (real implementation): the AI agent's AgentContextService backed by the
 * backend's own Firestore service functions.
 *
 * - Reads go through firestoreService (listMedicines, listDoseLogs). Nothing here queries
 *   Firestore directly, so Member 4's ownership/authorization rules stay in one place.
 * - All numbers are computed by the agent's pure domain calculators (domain/*), exactly like the
 *   mock adapter, so the AI's answers do not change when the data source changes.
 * - The ONLY write is executeApprovedReminderPlan -> carePlans/{idempotencyKey}, create-if-absent in
 *   a transaction, so a draft can never be executed twice.
 * - No Firestore types (Timestamp, refs, snapshots) leave this file.
 *
 * The data source is injectable so the contract suite and HTTP tests run without the emulator.
 */
import type { AgentContextService } from '../../agent/adapters/agentContextService';
import type {
  AdherencePeriod,
  AdherenceSummary,
  AgentRequestContext,
  ApprovedReminderPlan,
  DoseLog,
  Medicine,
  RefillStatus,
  ReminderPlanExecutionResult,
  TodaySchedule,
} from '../../agent/core/agent.types';
import { assertCanActForPatient } from '../../agent/core/authorization';
import { AgentError, isAgentError } from '../../agent/core/errors';
import { summarizeAdherence } from '../../agent/domain/adherence';
import { computeRefillStatus } from '../../agent/domain/refill';
import { buildDaySchedule, validPrescribedTimes } from '../../agent/domain/schedule';
import { addDaysToDateKey, localDateKey, zonedTimeToUtc } from '../../agent/domain/time';
import type {
  CarePlan,
  DoseLog as StoredDoseLog,
  Medicine as StoredMedicine,
  WithId,
} from '../shared/types';
import { DOSE_STATUSES } from '../shared/types';
import {
  carePlanIdFor,
  getCarePlan,
  listDoseLogs,
  listMedicines,
  saveCarePlanIfAbsent,
} from '../services/firestoreService';

/** The backend functions this adapter needs. Defaults to the real Firestore service. */
export interface AgentDataSource {
  listMedicines(patientId: string): Promise<WithId<StoredMedicine>[]>;
  listDoseLogs(
    patientId: string,
    query: { from: string; to: string; limit: number },
  ): Promise<WithId<StoredDoseLog>[]>;
  getCarePlan(planId: string): Promise<WithId<CarePlan> | null>;
  saveCarePlanIfAbsent(
    planId: string,
    plan: CarePlan,
  ): Promise<{ created: boolean; plan: WithId<CarePlan> }>;
}

export const firestoreDataSource: AgentDataSource = {
  listMedicines,
  listDoseLogs,
  getCarePlan,
  saveCarePlanIfAbsent,
};

export interface FirestoreAgentContextOptions {
  dataSource?: AgentDataSource;
  /** Logs only error class names, never data. */
  log?: (line: string) => void;
}

/** listDoseLogs is capped; 500 covers 8 days of up to ~60 doses per day. */
const DOSE_LOG_LIMIT = 500;

/** Shape of the result we store inside the carePlans document, so replays return the same answer. */
interface StoredPlanResult {
  requiresPatientDeviceSync: boolean;
  reminders: ReminderPlanExecutionResult['reminders'];
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** Stored medicine -> the agent's read model. Every stored medicine is active (the backend deletes, it never deactivates). */
export function toAgentMedicine(doc: WithId<StoredMedicine>): Medicine {
  // refillThreshold is not part of the stored model today. Read it if a future version stores it;
  // never invent a default (the agent then reports THRESHOLD_NOT_SET).
  const threshold = (doc as { refillThreshold?: unknown }).refillThreshold;
  return {
    id: doc.id,
    userId: doc.userId,
    name: doc.name,
    dosage: doc.dosage,
    frequency: doc.frequency,
    prescribedTimes: Array.isArray(doc.prescribedTimes)
      ? doc.prescribedTimes.filter((t) => typeof t === 'string')
      : [],
    ...(isCount(doc.stock) ? { stock: doc.stock } : {}),
    ...(isCount(threshold) ? { refillThreshold: threshold } : {}),
    ...(typeof doc.instructions === 'string' && doc.instructions.length > 0
      ? { instructions: doc.instructions }
      : {}),
    active: true,
  };
}

/**
 * Stored dose log -> the agent's read model. A status outside DOSE_STATUSES (for example an old
 * SNOOZED log written before SNOOZED was removed) is not a confirmation, so it counts as PENDING.
 */
export function toAgentDoseLog(doc: WithId<StoredDoseLog>): DoseLog {
  const known = (DOSE_STATUSES as readonly string[]).includes(doc.status);
  return {
    id: doc.id,
    userId: doc.userId,
    medicineId: doc.medicineId,
    scheduledTime: doc.scheduledTime,
    status: known ? doc.status : 'PENDING',
    ...(doc.status === 'TAKEN' && doc.takenAt ? { takenAt: doc.takenAt } : {}),
  };
}

export class FirestoreAgentContextService implements AgentContextService {
  private readonly data: AgentDataSource;
  private readonly log: (line: string) => void;

  constructor(options: FirestoreAgentContextOptions = {}) {
    this.data = options.dataSource ?? firestoreDataSource;
    this.log = options.log ?? console.error;
  }

  async getMyMedicines(ctx: AgentRequestContext): Promise<Medicine[]> {
    assertCanActForPatient(ctx.auth, ctx.patientId);
    return this.activeMedicines(ctx.patientId);
  }

  async getTodaySchedule(ctx: AgentRequestContext): Promise<TodaySchedule> {
    assertCanActForPatient(ctx.auth, ctx.patientId);
    const [medicines, doseLogs] = await Promise.all([
      this.activeMedicines(ctx.patientId),
      this.recentDoseLogs(ctx),
    ]);
    const date = localDateKey(ctx.now, ctx.timeZone);
    return {
      date,
      timeZone: ctx.timeZone,
      entries: buildDaySchedule({
        medicines,
        doseLogs,
        dateKey: date,
        timeZone: ctx.timeZone,
        now: ctx.now,
      }),
    };
  }

  async getAdherenceSummary(
    ctx: AgentRequestContext,
    period: AdherencePeriod,
  ): Promise<AdherenceSummary> {
    assertCanActForPatient(ctx.auth, ctx.patientId);
    const [medicines, doseLogs] = await Promise.all([
      this.activeMedicines(ctx.patientId),
      this.recentDoseLogs(ctx),
    ]);
    return summarizeAdherence({
      medicines,
      doseLogs,
      period,
      timeZone: ctx.timeZone,
      now: ctx.now,
    });
  }

  async getRefillStatus(ctx: AgentRequestContext): Promise<RefillStatus[]> {
    assertCanActForPatient(ctx.auth, ctx.patientId);
    return computeRefillStatus(await this.activeMedicines(ctx.patientId));
  }

  async executeApprovedReminderPlan(
    ctx: AgentRequestContext,
    plan: ApprovedReminderPlan,
  ): Promise<ReminderPlanExecutionResult> {
    assertCanActForPatient(ctx.auth, ctx.patientId);
    if (plan.patientId !== ctx.patientId) {
      throw new AgentError('PATIENT_NOT_LINKED', 'plan patient does not match request patient');
    }
    const planId = carePlanIdFor(plan.idempotencyKey);

    // Same order as the mock adapter: a plan that already ran is reported as such, even if the
    // prescription changed afterwards.
    const existing = await this.guard('getCarePlan', () => this.data.getCarePlan(planId));
    if (existing) return replayOf(existing);

    // Defence in depth: the plan must still match the saved prescriptions exactly.
    const active = await this.activeMedicines(ctx.patientId);
    const reminders = plan.items.map((item) => {
      const medicine = active.find((m) => m.id === item.medicineId);
      const prescribed = medicine ? validPrescribedTimes(medicine) : [];
      if (!medicine || prescribed.join(',') !== [...item.times].sort().join(',')) {
        throw new AgentError('PLAN_STALE', 'plan no longer matches the saved prescription');
      }
      return { medicineId: medicine.id, medicineName: medicine.name, times: prescribed };
    });

    const result: StoredPlanResult = {
      requiresPatientDeviceSync: plan.approvedByUserId !== plan.patientId,
      reminders,
    };
    const document: CarePlan = {
      userId: plan.patientId,
      createdAt: new Date().toISOString(),
      type: 'REMINDER_PLAN',
      source: 'AI_AGENT_APPROVED',
      status: 'ACTIVE',
      actionId: plan.actionId,
      idempotencyKey: plan.idempotencyKey,
      timeZone: plan.timeZone,
      approvedByUserId: plan.approvedByUserId,
      approvedByRole: plan.approvedByRole,
      ...result,
    };

    const saved = await this.guard('saveCarePlanIfAbsent', () =>
      this.data.saveCarePlanIfAbsent(planId, document),
    );
    // Lost a race with a concurrent approval of the same draft: report the stored plan, write nothing.
    if (!saved.created) return replayOf(saved.plan);
    return { planId: saved.plan.id, alreadyExecuted: false, ...result };
  }

  // ─── Internals ─────────────────────────────────────────────────────────────

  private async activeMedicines(patientId: string): Promise<Medicine[]> {
    const docs = await this.guard('listMedicines', () => this.data.listMedicines(patientId));
    return docs.filter((doc) => doc.userId === patientId).map(toAgentMedicine);
  }

  /** Dose logs from the start of (today - 7) to the end of (today + 1), local time: covers "today" and "last_7_days". */
  private async recentDoseLogs(ctx: AgentRequestContext): Promise<DoseLog[]> {
    const today = localDateKey(ctx.now, ctx.timeZone);
    const from = zonedTimeToUtc(addDaysToDateKey(today, -7), '00:00', ctx.timeZone).toISOString();
    const to = new Date(
      zonedTimeToUtc(addDaysToDateKey(today, 2), '00:00', ctx.timeZone).getTime() - 1,
    ).toISOString();
    const docs = await this.guard('listDoseLogs', () =>
      this.data.listDoseLogs(ctx.patientId, { from, to, limit: DOSE_LOG_LIMIT }),
    );
    if (docs.length >= DOSE_LOG_LIMIT)
      this.log(`[agent-adapter] listDoseLogs hit the ${DOSE_LOG_LIMIT} limit; oldest logs omitted`);
    return docs.filter((doc) => doc.userId === ctx.patientId).map(toAgentDoseLog);
  }

  /** Data-source failures become DATA_SOURCE_UNAVAILABLE. Only the error class name is logged, never data. */
  private async guard<T>(operation: string, run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (isAgentError(error)) throw error;
      this.log(
        `[agent-adapter] ${operation} failed: ${error instanceof Error ? error.name : typeof error}`,
      );
      throw new AgentError('DATA_SOURCE_UNAVAILABLE', `${operation} failed`);
    }
  }
}

function replayOf(stored: WithId<CarePlan>): ReminderPlanExecutionResult {
  const data = stored as WithId<CarePlan> & Partial<StoredPlanResult>;
  return {
    planId: stored.id,
    alreadyExecuted: true,
    requiresPatientDeviceSync: data.requiresPatientDeviceSync === true,
    reminders: Array.isArray(data.reminders) ? structuredClone(data.reminders) : [],
  };
}
