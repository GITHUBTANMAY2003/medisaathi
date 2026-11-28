/**
 * Core AI Engine — approval-gated action lifecycle.
 *
 *   PENDING_APPROVAL ──approve──► APPROVED ──adapter ok──► COMPLETED (result stored; repeats replay it)
 *          │                         └────adapter error──► FAILED (may be approved again, same key)
 *          ├──reject──► REJECTED      (never executes)
 *          └──expiry──► EXPIRED       (never executes)
 *
 * Gemini proposes. This service validates and stores a PENDING_APPROVAL record. A person approves.
 * Only then — after every check is repeated — does AgentContextService.executeApprovedReminderPlan()
 * run. That adapter call is the ONLY place a reminder configuration becomes active.
 *
 * Independent of storage: everything goes through AgentActionRepository.
 */
import { createHash, randomUUID } from 'node:crypto';

import type { AgentContextService } from '../adapters/agentContextService';
import type { AgentActionRepository } from '../persistence/agentActionRepository';
import { isValidHHMM } from '../domain/time';
import type {
  AgentActionRecord,
  AgentActionStatus,
  AgentRequestContext,
  AuthContext,
  Medicine,
  PublicAgentAction,
  ReminderPlan,
  ReminderPlanExecutionResult,
  ReminderPlanItem,
} from './agent.types';
import { assertCanActForPatient } from './authorization';
import { isDeadlineError, withTimeout } from './async';
import { AgentError, isAgentError } from './errors';
import { SAFETY_WARNINGS } from './safetyGuards';
import { TEXT_LIMITS, cleanText, fitsLimit } from './untrustedText';

export const MAX_PENDING_ACTIONS_PER_ACTOR = 5;
export const MAX_MEDICINES_PER_PLAN = 20;
/** An APPROVED record older than this is treated as an interrupted execution and may be resumed. */
export const EXECUTION_LOCK_MS = 60_000;
/** Default bound on each adapter call made during approval (must stay below EXECUTION_LOCK_MS). */
export const ADAPTER_TIMEOUT_MS = 15_000;

export interface AgentActionServiceDeps {
  repository: AgentActionRepository;
  contextService: AgentContextService;
  ttlMs: number;
  newId?: () => string;
  adapterTimeoutMs?: number;
}

/** Context for approve/reject: identity is known; the patient comes from the stored action. */
export type DecisionContext = Omit<AgentRequestContext, 'patientId'>;

export type ExclusionReason =
  | 'NOT_FOUND_OR_INACTIVE'
  | 'NO_PRESCRIBED_TIMES'
  | 'INVALID_PRESCRIBED_TIME'
  | 'MISSING_DOSAGE'
  /** Name/dosage/instructions too long or empty after cleaning: shown in full or not at all. */
  | 'RECORD_UNREADABLE';

export interface ProposalExclusion {
  medicineId: string;
  reason: ExclusionReason;
}

export type ProposalOutcome =
  | { ok: true; action: AgentActionRecord; excluded: ProposalExclusion[]; reused: boolean }
  | { ok: false; excluded: ProposalExclusion[] };

export interface ApproveOutcome {
  action: AgentActionRecord;
  result: ReminderPlanExecutionResult;
}

// ─── Pure helpers ────────────────────────────────────────────────────────────

const sha256 = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

/** Canonical hash of the proposal; any change to the stored payload changes it. */
export function hashPayload(payload: ReminderPlan): string {
  return sha256([
    payload.patientId,
    payload.timeZone,
    payload.source,
    payload.items.map((i) => [
      i.medicineId,
      i.medicineName,
      i.dosage,
      [...i.times],
      i.instructions ?? null,
    ]),
  ]);
}

/** Hash of exactly the medicine fields a plan depends on. */
export function fingerprintMedicines(medicines: Medicine[]): string {
  return sha256(
    [...medicines]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((m) => [
        m.id,
        m.name,
        m.dosage,
        m.active,
        [...m.prescribedTimes].sort(),
        m.instructions ?? null,
      ]),
  );
}

/** Builds one item exactly from the saved record, or says why it cannot (never fills gaps). */
export function buildPlanItem(medicine: Medicine | undefined): ReminderPlanItem | ExclusionReason {
  if (!medicine || !medicine.active) {
    return 'NOT_FOUND_OR_INACTIVE';
  }
  if (cleanText(medicine.dosage) === '') {
    return 'MISSING_DOSAGE';
  }
  if (
    cleanText(medicine.name) === '' ||
    !fitsLimit(medicine.name, TEXT_LIMITS.name) ||
    !fitsLimit(medicine.dosage, TEXT_LIMITS.dosage) ||
    (medicine.instructions !== undefined &&
      !fitsLimit(medicine.instructions, TEXT_LIMITS.instructions))
  ) {
    return 'RECORD_UNREADABLE';
  }
  if (medicine.prescribedTimes.length === 0) {
    return 'NO_PRESCRIBED_TIMES';
  }
  // A partially valid list would silently drop a dose, so one bad time excludes the medicine.
  if (!medicine.prescribedTimes.every(isValidHHMM)) {
    return 'INVALID_PRESCRIBED_TIME';
  }
  return {
    medicineId: medicine.id,
    // Cleaned (no control characters or fake line breaks) but never truncated.
    medicineName: cleanText(medicine.name),
    dosage: cleanText(medicine.dosage),
    times: [...new Set(medicine.prescribedTimes)].sort(),
    ...(medicine.instructions && cleanText(medicine.instructions)
      ? { instructions: cleanText(medicine.instructions) }
      : {}),
  };
}

export function describePlan(items: ReminderPlanItem[]): string {
  return `Daily reminders for ${items.map((i) => `${i.medicineName} (${i.times.join(', ')})`).join(', ')}`;
}

export function reviewLines(items: ReminderPlanItem[]): string[] {
  return items.map(
    (i) =>
      `${i.medicineName} — ${i.dosage} — at ${i.times.join(', ')}${i.instructions ? ` — ${i.instructions}` : ''}`,
  );
}

export function toPublicAction(action: AgentActionRecord): PublicAgentAction {
  const decided =
    action.approvedByUserId && action.approvedByRole
      ? { userId: action.approvedByUserId, role: action.approvedByRole }
      : action.rejectedByUserId && action.rejectedByRole
        ? { userId: action.rejectedByUserId, role: action.rejectedByRole }
        : undefined;
  return {
    actionId: action.actionId,
    actionType: action.actionType,
    type: action.actionType,
    description: describePlan(action.proposedPayload.items),
    reviewLines: reviewLines(action.proposedPayload.items),
    disclaimer: SAFETY_WARNINGS.draftDisclaimer,
    status: action.status,
    patientId: action.patientId,
    proposedBy: { userId: action.actorUserId, role: action.actorRole },
    ...(decided ? { decidedBy: decided } : {}),
    createdAt: action.createdAt,
    expiresAt: action.expiresAt,
    ...(action.approvedAt ? { approvedAt: action.approvedAt } : {}),
    ...(action.executedAt ? { executedAt: action.executedAt } : {}),
    proposedPayload: action.proposedPayload,
  };
}

// ─── Service ─────────────────────────────────────────────────────────────────

export class AgentActionService {
  private readonly repo: AgentActionRepository;
  private readonly contextService: AgentContextService;
  private readonly ttlMs: number;
  private readonly newId: () => string;
  private readonly adapterTimeoutMs: number;

  constructor(deps: AgentActionServiceDeps) {
    this.repo = deps.repository;
    this.contextService = deps.contextService;
    this.ttlMs = deps.ttlMs;
    this.newId = deps.newId ?? randomUUID;
    this.adapterTimeoutMs = Math.min(
      deps.adapterTimeoutMs ?? ADAPTER_TIMEOUT_MS,
      EXECUTION_LOCK_MS - 1000,
    );
  }

  /**
   * Steps 2–6: read the saved medicines, check completeness, build the structured proposal from
   * the saved record only, and store it as PENDING_APPROVAL. Writes NOTHING to patient data.
   */
  async proposeReminderPlan(
    ctx: AgentRequestContext,
    medicineIds: string[],
  ): Promise<ProposalOutcome> {
    assertCanActForPatient(ctx.auth, ctx.patientId);

    // Canonical order, so the same request always yields the same payload (and payload hash).
    const ids = [...new Set(medicineIds)].sort().slice(0, MAX_MEDICINES_PER_PLAN);
    const medicines = await this.contextService.getMyMedicines(ctx);

    const excluded: ProposalExclusion[] = [];
    const items: ReminderPlanItem[] = [];
    const used: Medicine[] = [];
    for (const id of ids) {
      const medicine = medicines.find((m) => m.id === id);
      const item = buildPlanItem(medicine);
      if (typeof item === 'string') {
        excluded.push({ medicineId: id, reason: item });
      } else {
        items.push(item);
        used.push(medicine!);
      }
    }
    if (items.length === 0) {
      return { ok: false, excluded };
    }

    const proposedPayload: ReminderPlan = {
      patientId: ctx.patientId,
      timeZone: ctx.timeZone,
      source: 'PRESCRIBED_TIMES',
      items,
    };
    const proposedPayloadHash = hashPayload(proposedPayload);

    const duplicate = await this.store(() =>
      this.repo.findOpenDuplicate({
        actorUserId: ctx.auth.userId,
        patientId: ctx.patientId,
        proposedPayloadHash,
        now: ctx.now,
      }),
    );
    if (duplicate) {
      return { ok: true, action: duplicate, excluded, reused: true }; // the same draft, asked for again
    }
    if (
      (await this.store(() => this.repo.countPendingByActor(ctx.auth.userId, ctx.now))) >=
      MAX_PENDING_ACTIONS_PER_ACTOR
    ) {
      throw new AgentError('TOO_MANY_PENDING_ACTIONS', 'pending action limit reached');
    }

    const actionId = this.newId();
    const createdAt = ctx.now.toISOString();
    const action: AgentActionRecord = {
      actionId,
      actionType: 'CREATE_REMINDER_PLAN',
      actorUserId: ctx.auth.userId,
      actorRole: ctx.auth.role,
      patientId: ctx.patientId,
      proposedPayload,
      proposedPayloadHash,
      medicineFingerprint: fingerprintMedicines(used),
      idempotencyKey: `reminder-plan:${actionId}`,
      status: 'PENDING_APPROVAL',
      createdAt,
      expiresAt: new Date(ctx.now.getTime() + this.ttlMs).toISOString(),
      audit: [
        {
          event: 'PROPOSED',
          actorUserId: ctx.auth.userId,
          actorRole: ctx.auth.role,
          at: createdAt,
        },
      ],
    };
    await this.store(() => this.repo.create(action));
    return { ok: true, action, excluded, reused: false };
  }

  /** Steps 9–12. Every check is repeated against current data before the single adapter call. */
  async approve(ctx: DecisionContext, actionId: string): Promise<ApproveOutcome> {
    const action = await this.loadAuthorized(ctx.auth, actionId);

    // Repeated request after success: return the stored result, never execute again.
    if (action.status === 'COMPLETED' && action.result) {
      return { action, result: { ...action.result, alreadyExecuted: true } };
    }

    const resumable = action.status === 'APPROVED' && isStaleLock(action, ctx.now);
    if (!resumable) {
      this.assertStatus(action.status, ['PENDING_APPROVAL', 'FAILED']);
      await this.assertNotExpired(ctx, action);
    }

    // Integrity: the stored proposal must be exactly what was proposed.
    if (
      hashPayload(action.proposedPayload) !== action.proposedPayloadHash ||
      action.proposedPayload.patientId !== action.patientId
    ) {
      await this.fail(ctx, action, 'PAYLOAD_MODIFIED');
      throw new AgentError('PAYLOAD_MODIFIED', 'stored proposal does not match its hash');
    }

    // Revalidate against the CURRENT saved prescription.
    const requestCtx: AgentRequestContext = { ...ctx, patientId: action.patientId };
    const current = await withTimeout(
      this.contextService.getMyMedicines(requestCtx),
      this.adapterTimeoutMs,
      'DATA_SOURCE_UNAVAILABLE',
    );
    const referenced = action.proposedPayload.items.map((i) =>
      current.find((m) => m.id === i.medicineId),
    );
    if (referenced.some((m) => m === undefined || !m.active)) {
      throw new AgentError(
        'INVALID_MEDICINE_REFERENCE',
        'a referenced medicine no longer exists or is inactive',
      );
    }
    const stillIdentical = action.proposedPayload.items.every((item, index) => {
      const rebuilt = buildPlanItem(referenced[index]);
      return (
        typeof rebuilt !== 'string' &&
        rebuilt.times.join(',') === item.times.join(',') &&
        rebuilt.dosage === item.dosage
      );
    });
    if (
      !stillIdentical ||
      fingerprintMedicines(referenced as Medicine[]) !== action.medicineFingerprint
    ) {
      throw new AgentError('PLAN_STALE', 'the saved prescription changed after the proposal');
    }

    // Atomic claim: exactly one request moves the action to APPROVED and executes it.
    const at = ctx.now.toISOString();
    const claimFrom: AgentActionStatus[] = resumable
      ? ['APPROVED']
      : ['PENDING_APPROVAL', 'FAILED'];
    const claimed = await this.store(() =>
      this.repo.transition(actionId, claimFrom, (a) => ({
        status: 'APPROVED',
        approvedAt: at,
        approvedByUserId: ctx.auth.userId,
        approvedByRole: ctx.auth.role,
        audit: [
          ...a.audit,
          { event: 'APPROVED', actorUserId: ctx.auth.userId, actorRole: ctx.auth.role, at },
        ],
      })),
    );
    if (!claimed) {
      return this.resolveLostRace(actionId);
    }

    // THE single execution boundary.
    let result: ReminderPlanExecutionResult;
    try {
      result = await withTimeout(
        this.contextService.executeApprovedReminderPlan(requestCtx, {
          actionId: claimed.actionId,
          idempotencyKey: claimed.idempotencyKey,
          patientId: claimed.patientId,
          timeZone: claimed.proposedPayload.timeZone,
          approvedByUserId: ctx.auth.userId,
          approvedByRole: ctx.auth.role,
          items: claimed.proposedPayload.items.map((i) => ({
            medicineId: i.medicineId,
            times: [...i.times],
          })),
        }),
        this.adapterTimeoutMs,
        'DATA_SOURCE_UNAVAILABLE',
      );
    } catch (error) {
      if (isDeadlineError(error)) {
        // Outcome unknown: the write may still finish. Stay APPROVED (not FAILED); after EXECUTION_LOCK_MS a
        // retry resumes with the SAME idempotencyKey, so the adapter can never apply the plan twice.
        throw new AgentError('DATA_SOURCE_UNAVAILABLE', 'reminder plan execution timed out');
      }
      const code = isAgentError(error) ? error.code : 'DATA_SOURCE_UNAVAILABLE';
      await this.fail(ctx, claimed, code, ['APPROVED']);
      throw isAgentError(error) &&
        ['PLAN_STALE', 'PATIENT_NOT_LINKED', 'INVALID_MEDICINE_REFERENCE'].includes(error.code)
        ? error
        : new AgentError('DATA_SOURCE_UNAVAILABLE', 'reminder plan execution failed');
    }

    const completed = await this.store(() =>
      this.repo.transition(actionId, ['APPROVED'], (a) => ({
        status: 'COMPLETED',
        executedAt: at,
        result,
        audit: [
          ...a.audit,
          { event: 'COMPLETED', actorUserId: ctx.auth.userId, actorRole: ctx.auth.role, at },
        ],
      })),
    );
    if (!completed) {
      throw new AgentError('INTERNAL_ERROR', 'action changed during execution');
    }
    return { action: completed, result };
  }

  /** Never executes anything. */
  async reject(
    ctx: DecisionContext,
    actionId: string,
    reason?: string,
  ): Promise<AgentActionRecord> {
    const action = await this.loadAuthorized(ctx.auth, actionId);
    if (action.status === 'REJECTED') {
      return action; // repeated request
    }
    this.assertStatus(action.status, ['PENDING_APPROVAL', 'FAILED']);
    await this.assertNotExpired(ctx, action);

    const at = ctx.now.toISOString();
    const rejected = await this.store(() =>
      this.repo.transition(actionId, ['PENDING_APPROVAL', 'FAILED'], (a) => ({
        status: 'REJECTED',
        rejectedAt: at,
        rejectedByUserId: ctx.auth.userId,
        rejectedByRole: ctx.auth.role,
        ...(reason ? { rejectionReason: reason } : {}),
        audit: [
          ...a.audit,
          { event: 'REJECTED', actorUserId: ctx.auth.userId, actorRole: ctx.auth.role, at },
        ],
      })),
    );
    if (rejected) {
      return rejected;
    }
    const latest = await this.store(() => this.repo.getById(actionId));
    if (latest?.status === 'REJECTED') {
      return latest;
    }
    throw new AgentError(
      latest?.status === 'APPROVED' ? 'ACTION_IN_PROGRESS' : 'ACTION_ALREADY_DECIDED',
    );
  }

  /** Removes drafts created by a chat turn that ultimately failed (best effort). */
  async discard(actionIds: string[]): Promise<void> {
    await Promise.allSettled(actionIds.map((id) => this.repo.deletePending(id)));
  }

  // ─── Internals ─────────────────────────────────────────────────────────────

  /** Repository errors become a safe 503; AgentErrors pass through. */
  private async store<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (isAgentError(error)) {
        throw error;
      }
      throw new AgentError('ACTION_STORE_UNAVAILABLE', 'agent action repository failed');
    }
  }

  private async loadAuthorized(auth: AuthContext, actionId: string): Promise<AgentActionRecord> {
    const action = await this.store(() => this.repo.getById(actionId));
    if (!action) {
      throw new AgentError('ACTION_NOT_FOUND');
    }
    // Patient: own record only. Caregiver: CURRENT approved link (a revoked link loses access).
    assertCanActForPatient(auth, action.patientId);
    return action;
  }

  private assertStatus(status: AgentActionStatus, allowed: AgentActionStatus[]): void {
    if (allowed.includes(status)) {
      return;
    }
    if (status === 'APPROVED') {
      throw new AgentError('ACTION_IN_PROGRESS');
    }
    if (status === 'EXPIRED') {
      throw new AgentError('ACTION_EXPIRED');
    }
    throw new AgentError('ACTION_ALREADY_DECIDED');
  }

  private async assertNotExpired(ctx: DecisionContext, action: AgentActionRecord): Promise<void> {
    if (ctx.now.getTime() < new Date(action.expiresAt).getTime()) {
      return;
    }
    await this.store(() =>
      this.repo.transition(action.actionId, ['PENDING_APPROVAL', 'FAILED'], (a) => ({
        status: 'EXPIRED',
        audit: [
          ...a.audit,
          {
            event: 'EXPIRED',
            actorUserId: 'system',
            actorRole: 'system',
            at: ctx.now.toISOString(),
          },
        ],
      })),
    );
    throw new AgentError('ACTION_EXPIRED');
  }

  private async fail(
    ctx: DecisionContext,
    action: AgentActionRecord,
    failureCode: string,
    from: AgentActionStatus[] = ['PENDING_APPROVAL', 'FAILED', 'APPROVED'],
  ): Promise<void> {
    const at = ctx.now.toISOString();
    await this.repo
      .transition(action.actionId, from, (a) => ({
        status: 'FAILED',
        failureCode,
        audit: [
          ...a.audit,
          { event: 'FAILED', actorUserId: ctx.auth.userId, actorRole: ctx.auth.role, at },
        ],
      }))
      .catch(() => null); // the original error is what the caller needs to see
  }

  private async resolveLostRace(actionId: string): Promise<ApproveOutcome> {
    const latest = await this.store(() => this.repo.getById(actionId));
    if (latest?.status === 'COMPLETED' && latest.result) {
      return { action: latest, result: { ...latest.result, alreadyExecuted: true } };
    }
    throw new AgentError(
      latest?.status === 'APPROVED' ? 'ACTION_IN_PROGRESS' : 'ACTION_ALREADY_DECIDED',
    );
  }
}

function isStaleLock(action: AgentActionRecord, now: Date): boolean {
  return (
    action.approvedAt !== undefined &&
    now.getTime() - new Date(action.approvedAt).getTime() > EXECUTION_LOCK_MS
  );
}
