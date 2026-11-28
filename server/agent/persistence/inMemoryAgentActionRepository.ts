/**
 * In-memory AgentActionRepository — STANDALONE DEVELOPMENT AND SINGLE-INSTANCE DEMO ONLY.
 *
 * ⚠ NOT PRODUCTION-READY:
 *  - All actions DISAPPEAR ON RESTART (approval links then return 404).
 *  - It is NOT SHARED between backend instances: a draft created on instance A is invisible to B.
 *  - transition() is atomic only inside this single Node.js process (synchronous check-and-write
 *    on the event loop). Across instances it guarantees nothing, so "execute at most once" would
 *    rely solely on the adapter's idempotencyKey.
 *  - No durable audit trail.
 * Production needs persistent storage with transactional / conditional writes, e.g. a Firestore
 * transaction on agentActions/{actionId}, a SQL `UPDATE … WHERE status IN (…)`, or Redis WATCH/MULTI,
 * plus a unique index on idempotencyKey.
 */
import type { AgentActionRecord, AgentActionStatus } from '../core/agent.types';
import type { AgentActionRepository, OpenDuplicateQuery } from './agentActionRepository';

const clone = <T>(value: T): T => structuredClone(value);

export class InMemoryAgentActionRepository implements AgentActionRepository {
  private readonly byId = new Map<string, AgentActionRecord>();
  private readonly idByKey = new Map<string, string>();

  async create(action: AgentActionRecord): Promise<void> {
    if (this.byId.has(action.actionId)) {
      throw new Error('duplicate actionId');
    }
    if (this.idByKey.has(action.idempotencyKey)) {
      throw new Error('duplicate idempotencyKey');
    }
    this.byId.set(action.actionId, clone(action));
    this.idByKey.set(action.idempotencyKey, action.actionId);
  }

  async getById(actionId: string): Promise<AgentActionRecord | null> {
    const action = this.byId.get(actionId);
    return action ? clone(action) : null;
  }

  async getByIdempotencyKey(idempotencyKey: string): Promise<AgentActionRecord | null> {
    const id = this.idByKey.get(idempotencyKey);
    return id ? this.getById(id) : null;
  }

  async findOpenDuplicate(q: OpenDuplicateQuery): Promise<AgentActionRecord | null> {
    for (const action of this.byId.values()) {
      if (
        action.status === 'PENDING_APPROVAL' &&
        action.actorUserId === q.actorUserId &&
        action.patientId === q.patientId &&
        action.proposedPayloadHash === q.proposedPayloadHash &&
        new Date(action.expiresAt).getTime() > q.now.getTime()
      ) {
        return clone(action);
      }
    }
    return null;
  }

  async transition(
    actionId: string,
    from: readonly AgentActionStatus[],
    patch: (current: AgentActionRecord) => Partial<AgentActionRecord>,
  ): Promise<AgentActionRecord | null> {
    // No await between the check and the write: atomic within this process.
    const current = this.byId.get(actionId);
    if (!current || !from.includes(current.status)) {
      return null;
    }
    const changes = clone(patch(clone(current)));
    const updated: AgentActionRecord = {
      ...current,
      ...changes,
      // Identity and the proposal itself can never be changed by a transition.
      actionId: current.actionId,
      actionType: current.actionType,
      actorUserId: current.actorUserId,
      actorRole: current.actorRole,
      patientId: current.patientId,
      proposedPayload: current.proposedPayload,
      proposedPayloadHash: current.proposedPayloadHash,
      medicineFingerprint: current.medicineFingerprint,
      idempotencyKey: current.idempotencyKey,
      createdAt: current.createdAt,
    };
    this.byId.set(actionId, updated);
    return clone(updated);
  }

  async countPendingByActor(actorUserId: string, now: Date): Promise<number> {
    let count = 0;
    for (const action of this.byId.values()) {
      if (
        action.actorUserId === actorUserId &&
        action.status === 'PENDING_APPROVAL' &&
        new Date(action.expiresAt) > now
      ) {
        count += 1;
      }
    }
    return count;
  }

  async deletePending(actionId: string): Promise<void> {
    const action = this.byId.get(actionId);
    if (action?.status === 'PENDING_APPROVAL') {
      this.byId.delete(actionId);
      this.idByKey.delete(action.idempotencyKey);
    }
  }

  async purgeExpired(now: Date): Promise<number> {
    let removed = 0;
    for (const [id, action] of this.byId) {
      const neverExecuted = action.status === 'PENDING_APPROVAL' || action.status === 'EXPIRED';
      if (neverExecuted && new Date(action.expiresAt).getTime() <= now.getTime()) {
        this.byId.delete(id);
        this.idByKey.delete(action.idempotencyKey);
        removed += 1;
      }
    }
    return removed;
  }

  // ─── Test helpers (not part of the port) ───────────────────────────────────

  size(): number {
    return this.byId.size;
  }

  /** Simulates storage corruption or tampering, bypassing all safeguards. TESTS ONLY. */
  unsafeOverwriteForTest(actionId: string, mutate: (record: AgentActionRecord) => void): void {
    const record = this.byId.get(actionId);
    if (record) {
      mutate(record);
    }
  }
}
