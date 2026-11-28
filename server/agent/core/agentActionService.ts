/**
 * Core AI Engine — pending-action lifecycle (propose → approve | reject | expire).
 *
 *   PENDING_APPROVAL ──approve──► EXECUTING ──ok──► APPROVED (result stored, replayable)
 *          │                          └──error──► EXECUTION_FAILED (approve may retry)
 *          ├──reject──► REJECTED
 *          └──expiresAt passed──► EXPIRED
 *
 * Gemini proposes; this service validates; a human approves; only then does
 * AgentContextService.executeApprovedReminderPlan() run. Storage-agnostic (PendingActionStore).
 */
import { createHash, randomUUID } from 'node:crypto';

import type { AgentContextService } from '../adapters/agentContextService';
import type { PendingActionStore } from '../persistence/pendingActionStore';
import { validPrescribedTimes } from '../domain/schedule';
import type {
  AgentRequestContext,
  AuthContext,
  Medicine,
  PendingAction,
  PublicAgentAction,
  ReminderPlanExecutionResult,
  ReminderPlanItem,
} from './agent.types';
import { assertCanActForPatient } from './authorization';
import { AgentError, isAgentError } from './errors';

export const MAX_PENDING_ACTIONS_PER_ACTOR = 5;
export const MAX_MEDICINES_PER_PLAN = 20;

export interface AgentActionServiceDeps {
  store: PendingActionStore;
  contextService: AgentContextService;
  ttlMs: number;
  newId?: () => string;
}

/** Context for approve/reject: identity is known, patient comes from the stored action. */
export type DecisionContext = Omit<AgentRequestContext, 'patientId'>;

export interface ProposalExclusion {
  medicineId: string;
  reason: 'NOT_FOUND_OR_INACTIVE' | 'NO_PRESCRIBED_TIMES';
}

export type ProposalOutcome =
  | { ok: true; action: PendingAction; excluded: ProposalExclusion[] }
  | { ok: false; excluded: ProposalExclusion[] };

export interface ApproveOutcome {
  action: PendingAction;
  result: ReminderPlanExecutionResult;
}

/** Stable hash of exactly the medicine fields a reminder plan depends on. */
export function fingerprintMedicines(medicines: Medicine[]): string {
  const canonical = [...medicines]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((m) => [m.id, m.name, m.dosage, m.active, validPrescribedTimes(m)]);
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

export function describePlan(items: ReminderPlanItem[]): string {
  return `Daily reminders for ${items.map((i) => `${i.medicineName} (${i.times.join(', ')})`).join(', ')}`;
}

export function toPublicAction(action: PendingAction): PublicAgentAction {
  return {
    actionId: action.actionId,
    type: action.type,
    description: describePlan(action.plan.items),
    status: action.status === 'EXECUTING' ? 'PENDING_APPROVAL' : action.status,
    patientId: action.patientId,
    proposedBy: { userId: action.actorUserId, role: action.actorRole },
    ...(action.decidedByUserId && action.decidedByRole
      ? { decidedBy: { userId: action.decidedByUserId, role: action.decidedByRole } }
      : {}),
    createdAt: action.createdAt,
    expiresAt: action.expiresAt,
    details: action.plan,
  };
}

export class AgentActionService {
  private readonly store: PendingActionStore;
  private readonly contextService: AgentContextService;
  private readonly ttlMs: number;
  private readonly newId: () => string;

  constructor(deps: AgentActionServiceDeps) {
    this.store = deps.store;
    this.contextService = deps.contextService;
    this.ttlMs = deps.ttlMs;
    this.newId = deps.newId ?? randomUUID;
  }

  /**
   * Creates a PENDING_APPROVAL reminder plan. Writes NOTHING to patient data.
   * Times are copied from the verified prescription; the model only chooses medicine ids.
   */
  async proposeReminderPlan(ctx: AgentRequestContext, medicineIds: string[]): Promise<ProposalOutcome> {
    assertCanActForPatient(ctx.auth, ctx.patientId);

    const ids = [...new Set(medicineIds)].slice(0, MAX_MEDICINES_PER_PLAN);
    const medicines = await this.contextService.getMyMedicines(ctx);

    const excluded: ProposalExclusion[] = [];
    const chosen: Medicine[] = [];
    const items: ReminderPlanItem[] = [];
    for (const id of ids) {
      const medicine = medicines.find((m) => m.id === id && m.active);
      if (!medicine) {
        excluded.push({ medicineId: id, reason: 'NOT_FOUND_OR_INACTIVE' });
        continue;
      }
      const times = validPrescribedTimes(medicine);
      if (times.length === 0) {
        excluded.push({ medicineId: id, reason: 'NO_PRESCRIBED_TIMES' });
        continue;
      }
      chosen.push(medicine);
      items.push({
        medicineId: medicine.id,
        medicineName: medicine.name,
        dosage: medicine.dosage,
        times,
        ...(medicine.instructions ? { instructions: medicine.instructions } : {}),
      });
    }

    if (items.length === 0) {
      return { ok: false, excluded };
    }

    if ((await this.store.countPendingByActor(ctx.auth.userId, ctx.now)) >= MAX_PENDING_ACTIONS_PER_ACTOR) {
      throw new AgentError('TOO_MANY_PENDING_ACTIONS', 'pending action limit reached');
    }

    const createdAt = ctx.now.toISOString();
    const action: PendingAction = {
      actionId: this.newId(),
      type: 'CREATE_REMINDER_PLAN',
      patientId: ctx.patientId,
      actorUserId: ctx.auth.userId,
      actorRole: ctx.auth.role,
      plan: { patientId: ctx.patientId, timeZone: ctx.timeZone, source: 'PRESCRIBED_TIMES', items },
      planFingerprint: fingerprintMedicines(chosen),
      status: 'PENDING_APPROVAL',
      createdAt,
      expiresAt: new Date(ctx.now.getTime() + this.ttlMs).toISOString(),
      audit: [{ event: 'PROPOSED', actorUserId: ctx.auth.userId, actorRole: ctx.auth.role, at: createdAt }],
    };
    await this.store.create(action);
    return { ok: true, action, excluded };
  }

  async approve(ctx: DecisionContext, actionId: string): Promise<ApproveOutcome> {
    const action = await this.loadAuthorized(ctx.auth, actionId);

    if (action.status === 'APPROVED' && action.result) {
      return { action, result: { ...action.result, alreadyExecuted: true } }; // idempotent replay
    }
    await this.assertDecidable(ctx, action);

    const requestCtx: AgentRequestContext = { ...ctx, patientId: action.patientId };
    const current = (await this.contextService.getMyMedicines(requestCtx)).filter((m) =>
      action.plan.items.some((i) => i.medicineId === m.id),
    );
    if (current.length !== action.plan.items.length || fingerprintMedicines(current) !== action.planFingerprint) {
      throw new AgentError('PLAN_STALE', 'medicines changed after the plan was proposed');
    }

    const at = ctx.now.toISOString();
    const locked = await this.store.transition(actionId, ['PENDING_APPROVAL', 'EXECUTION_FAILED'], () => ({
      status: 'EXECUTING',
      decidedByUserId: ctx.auth.userId,
      decidedByRole: ctx.auth.role,
      decidedAt: at,
    }));
    if (!locked) {
      return this.resolveLostRace(actionId);
    }

    let result: ReminderPlanExecutionResult;
    try {
      result = await this.contextService.executeApprovedReminderPlan(requestCtx, {
        actionId: locked.actionId,
        patientId: locked.patientId,
        timeZone: locked.plan.timeZone,
        approvedByUserId: ctx.auth.userId,
        approvedByRole: ctx.auth.role,
        items: locked.plan.items.map((i) => ({ medicineId: i.medicineId, times: [...i.times] })),
      });
    } catch (error) {
      await this.store.transition(actionId, ['EXECUTING'], (a) => ({
        status: 'EXECUTION_FAILED',
        audit: [...a.audit, { event: 'EXECUTION_FAILED', actorUserId: ctx.auth.userId, actorRole: ctx.auth.role, at }],
      }));
      if (isAgentError(error) && (error.code === 'PLAN_STALE' || error.code === 'PATIENT_NOT_LINKED')) {
        throw error;
      }
      throw new AgentError('DATA_SOURCE_UNAVAILABLE', 'reminder plan execution failed');
    }

    const approved = await this.store.transition(actionId, ['EXECUTING'], (a) => ({
      status: 'APPROVED',
      result,
      audit: [...a.audit, { event: 'APPROVED', actorUserId: ctx.auth.userId, actorRole: ctx.auth.role, at }],
    }));
    if (!approved) {
      throw new AgentError('INTERNAL_ERROR', 'action changed during execution');
    }
    return { action: approved, result };
  }

  async reject(ctx: DecisionContext, actionId: string, reason?: string): Promise<PendingAction> {
    const action = await this.loadAuthorized(ctx.auth, actionId);
    if (action.status === 'REJECTED') {
      return action; // idempotent replay
    }
    await this.assertDecidable(ctx, action);

    const at = ctx.now.toISOString();
    const rejected = await this.store.transition(actionId, ['PENDING_APPROVAL', 'EXECUTION_FAILED'], (a) => ({
      status: 'REJECTED',
      decidedByUserId: ctx.auth.userId,
      decidedByRole: ctx.auth.role,
      decidedAt: at,
      ...(reason ? { rejectionReason: reason } : {}),
      audit: [...a.audit, { event: 'REJECTED', actorUserId: ctx.auth.userId, actorRole: ctx.auth.role, at }],
    }));
    if (!rejected) {
      const latest = await this.store.get(actionId);
      if (latest?.status === 'REJECTED') {
        return latest;
      }
      throw new AgentError(latest?.status === 'EXECUTING' ? 'ACTION_IN_PROGRESS' : 'ACTION_ALREADY_DECIDED');
    }
    return rejected;
  }

  /** Removes proposals created by a chat turn that ultimately failed. */
  async discard(actionIds: string[]): Promise<void> {
    await Promise.all(actionIds.map((id) => this.store.delete(id)));
  }

  // ─── Internals ─────────────────────────────────────────────────────────────

  private async loadAuthorized(auth: AuthContext, actionId: string): Promise<PendingAction> {
    const action = await this.store.get(actionId);
    if (!action) {
      throw new AgentError('ACTION_NOT_FOUND');
    }
    // Re-checked on every decision against the CURRENT verified links (a revoked link loses access).
    assertCanActForPatient(auth, action.patientId);
    return action;
  }

  private async assertDecidable(ctx: DecisionContext, action: PendingAction): Promise<void> {
    switch (action.status) {
      case 'EXECUTING':
        throw new AgentError('ACTION_IN_PROGRESS');
      case 'EXPIRED':
        throw new AgentError('ACTION_EXPIRED');
      case 'APPROVED':
      case 'REJECTED':
        throw new AgentError('ACTION_ALREADY_DECIDED');
      case 'PENDING_APPROVAL':
      case 'EXECUTION_FAILED':
        break;
    }
    if (ctx.now.getTime() >= new Date(action.expiresAt).getTime()) {
      await this.store.transition(action.actionId, ['PENDING_APPROVAL', 'EXECUTION_FAILED'], (a) => ({
        status: 'EXPIRED',
        audit: [...a.audit, { event: 'EXPIRED', actorUserId: 'system', actorRole: 'system', at: ctx.now.toISOString() }],
      }));
      throw new AgentError('ACTION_EXPIRED');
    }
  }

  private async resolveLostRace(actionId: string): Promise<ApproveOutcome> {
    const latest = await this.store.get(actionId);
    if (latest?.status === 'APPROVED' && latest.result) {
      return { action: latest, result: { ...latest.result, alreadyExecuted: true } };
    }
    throw new AgentError(latest?.status === 'EXECUTING' ? 'ACTION_IN_PROGRESS' : 'ACTION_ALREADY_DECIDED');
  }
}
