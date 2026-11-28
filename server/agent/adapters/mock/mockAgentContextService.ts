/**
 * External Adapter Layer — MOCK AgentContextService backed by synthetic fixtures.
 *
 * DEVELOPMENT/TEST ONLY. In-memory; executed plans are lost on restart.
 */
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
} from '../../core/agent.types';
import type { AgentContextService } from '../agentContextService';
import { assertCanActForPatient } from '../../core/authorization';
import { AgentError } from '../../core/errors';
import { summarizeAdherence } from '../../domain/adherence';
import { computeRefillStatus } from '../../domain/refill';
import { buildDaySchedule, validPrescribedTimes } from '../../domain/schedule';
import { localDateKey } from '../../domain/time';
import { buildFixtureDoseLogs, fixtureMedicines } from './fixtures';

export interface MockAgentContextOptions {
  /** Override fixture medicines (tests). Defaults to fixtureMedicines. */
  medicines?: readonly Medicine[];
  /** Override dose logs (tests). Defaults to deterministic logs generated from ctx.now. */
  doseLogs?: (now: Date, timeZone: string) => DoseLog[];
  /** Simulated latency in ms (default 0). */
  latencyMs?: number;
}

type StoredPlan = { plan: ApprovedReminderPlan; result: ReminderPlanExecutionResult };

const clone = <T>(value: T): T => structuredClone(value);

export class MockAgentContextService implements AgentContextService {
  private medicines: Medicine[];
  private readonly doseLogsFor: (now: Date, timeZone: string) => DoseLog[];
  private readonly latencyMs: number;
  /** Keyed by idempotencyKey: the same key never executes twice. */
  private readonly executedPlans = new Map<string, StoredPlan>();
  /** How many times execution really ran (not replays). For tests. */
  executionCount = 0;
  /** patientId → medicineId → active reminder times (mock stand-in for the real reminder store). */
  private readonly activeReminders = new Map<string, Map<string, string[]>>();
  private failNextCalls = new Set<keyof AgentContextService>();

  constructor(options: MockAgentContextOptions = {}) {
    this.medicines = clone([...(options.medicines ?? fixtureMedicines)]);
    this.doseLogsFor = options.doseLogs ?? buildFixtureDoseLogs;
    this.latencyMs = options.latencyMs ?? 0;
  }

  async getMyMedicines(ctx: AgentRequestContext): Promise<Medicine[]> {
    await this.enter(ctx, 'getMyMedicines');
    return clone(this.activeMedicines(ctx.patientId));
  }

  async getTodaySchedule(ctx: AgentRequestContext): Promise<TodaySchedule> {
    await this.enter(ctx, 'getTodaySchedule');
    const date = localDateKey(ctx.now, ctx.timeZone);
    return {
      date,
      timeZone: ctx.timeZone,
      entries: buildDaySchedule({
        medicines: this.activeMedicines(ctx.patientId),
        doseLogs: this.logsFor(ctx),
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
    await this.enter(ctx, 'getAdherenceSummary');
    return summarizeAdherence({
      medicines: this.activeMedicines(ctx.patientId),
      doseLogs: this.logsFor(ctx),
      period,
      timeZone: ctx.timeZone,
      now: ctx.now,
    });
  }

  async getRefillStatus(ctx: AgentRequestContext): Promise<RefillStatus[]> {
    await this.enter(ctx, 'getRefillStatus');
    return computeRefillStatus(this.activeMedicines(ctx.patientId));
  }

  async executeApprovedReminderPlan(
    ctx: AgentRequestContext,
    plan: ApprovedReminderPlan,
  ): Promise<ReminderPlanExecutionResult> {
    await this.enter(ctx, 'executeApprovedReminderPlan');
    if (plan.patientId !== ctx.patientId) {
      throw new AgentError('PATIENT_NOT_LINKED', 'plan patient does not match request patient');
    }

    const existing = this.executedPlans.get(plan.idempotencyKey);
    if (existing) {
      return { ...clone(existing.result), alreadyExecuted: true };
    }

    // Defence in depth: the plan must still match the saved prescriptions exactly.
    const active = this.activeMedicines(ctx.patientId);
    const reminders = plan.items.map((item) => {
      const medicine = active.find((m) => m.id === item.medicineId);
      const prescribed = medicine ? validPrescribedTimes(medicine) : [];
      if (!medicine || prescribed.join(',') !== [...item.times].sort().join(',')) {
        throw new AgentError('PLAN_STALE', 'plan no longer matches the saved prescription');
      }
      return { medicineId: medicine.id, medicineName: medicine.name, times: prescribed };
    });

    const result: ReminderPlanExecutionResult = {
      planId: `plan-${plan.actionId}`,
      alreadyExecuted: false,
      requiresPatientDeviceSync: plan.approvedByUserId !== plan.patientId,
      reminders,
    };
    this.executionCount += 1;
    // Mock "active reminder" state: approved configuration per medicine (replaces earlier config).
    const patientReminders =
      this.activeReminders.get(plan.patientId) ?? new Map<string, string[]>();
    for (const r of reminders) {
      patientReminders.set(r.medicineId, [...r.times]);
    }
    this.activeReminders.set(plan.patientId, patientReminders);
    this.executedPlans.set(plan.idempotencyKey, { plan: clone(plan), result: clone(result) });
    return clone(result);
  }

  // ─── Test helpers (not part of AgentContextService) ────────────────────────

  /** Plans persisted by executeApprovedReminderPlan, for assertions. */
  getExecutedPlans(): ApprovedReminderPlan[] {
    return [...this.executedPlans.values()].map((p) => clone(p.plan));
  }

  /** Active reminder configuration for a patient after approvals: { medicineId: times }. */
  getActiveRemindersForTest(patientId: string): Record<string, string[]> {
    return Object.fromEntries(
      clone([...(this.activeReminders.get(patientId) ?? new Map()).entries()]),
    );
  }

  /** Simulate a teammate editing a medicine between proposal and approval. */
  updateMedicineForTest(medicineId: string, changes: Partial<Medicine>): void {
    this.medicines = this.medicines.map((m) => (m.id === medicineId ? { ...m, ...changes } : m));
  }

  /** Make the next call to `method` fail as an unavailable data source. */
  failNext(method: keyof AgentContextService): void {
    this.failNextCalls.add(method);
  }

  // ─── Internals ─────────────────────────────────────────────────────────────

  private async enter(ctx: AgentRequestContext, method: keyof AgentContextService): Promise<void> {
    assertCanActForPatient(ctx.auth, ctx.patientId);
    if (this.latencyMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.latencyMs));
    }
    if (this.failNextCalls.delete(method)) {
      throw new AgentError('DATA_SOURCE_UNAVAILABLE', `simulated failure in ${method}`);
    }
  }

  private activeMedicines(patientId: string): Medicine[] {
    return this.medicines.filter((m) => m.userId === patientId && m.active);
  }

  private logsFor(ctx: AgentRequestContext): DoseLog[] {
    return this.doseLogsFor(ctx.now, ctx.timeZone).filter((l) => l.userId === ctx.patientId);
  }
}
