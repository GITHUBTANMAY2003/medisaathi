/**
 * In-memory PendingActionStore — STANDALONE DEVELOPMENT AND SINGLE-INSTANCE DEMO ONLY.
 *
 * Why this is not suitable for production:
 *  - A restart loses every pending action (approval links start returning 404).
 *  - With more than one server instance, a proposal stored on instance A is invisible to B, and the
 *    compare-and-set below is only atomic inside one Node.js process, so idempotency across
 *    instances is not guaranteed.
 *  - No durable audit trail; memory grows with traffic (bounded only by purgeExpired()).
 * Production needs a shared store with atomic transitions (Firestore transaction, Redis, SQL).
 */
import type { PendingAction, PendingActionStatus } from '../core/agent.types';
import type { PendingActionStore } from './pendingActionStore';

const clone = <T>(value: T): T => structuredClone(value);

export class InMemoryPendingActionStore implements PendingActionStore {
  private readonly actions = new Map<string, PendingAction>();

  async create(action: PendingAction): Promise<void> {
    if (this.actions.has(action.actionId)) {
      throw new Error('duplicate actionId');
    }
    this.actions.set(action.actionId, clone(action));
  }

  async get(actionId: string): Promise<PendingAction | null> {
    const action = this.actions.get(actionId);
    return action ? clone(action) : null;
  }

  async transition(
    actionId: string,
    from: readonly PendingActionStatus[],
    patch: (current: PendingAction) => Partial<PendingAction>,
  ): Promise<PendingAction | null> {
    // Synchronous read-check-write: atomic within this single-threaded process.
    const current = this.actions.get(actionId);
    if (!current || !from.includes(current.status)) {
      return null;
    }
    const updated: PendingAction = { ...current, ...clone(patch(clone(current))), actionId: current.actionId };
    this.actions.set(actionId, updated);
    return clone(updated);
  }

  async countPendingByActor(actorUserId: string, now: Date): Promise<number> {
    let count = 0;
    for (const action of this.actions.values()) {
      if (
        action.actorUserId === actorUserId &&
        action.status === 'PENDING_APPROVAL' &&
        new Date(action.expiresAt).getTime() > now.getTime()
      ) {
        count += 1;
      }
    }
    return count;
  }

  async delete(actionId: string): Promise<void> {
    this.actions.delete(actionId);
  }

  async purgeExpired(now: Date): Promise<number> {
    let removed = 0;
    for (const [id, action] of this.actions) {
      const undecided = action.status === 'PENDING_APPROVAL' || action.status === 'EXPIRED';
      if (undecided && new Date(action.expiresAt).getTime() <= now.getTime()) {
        this.actions.delete(id);
        removed += 1;
      }
    }
    return removed;
  }

  /** Test helper. */
  size(): number {
    return this.actions.size;
  }
}
