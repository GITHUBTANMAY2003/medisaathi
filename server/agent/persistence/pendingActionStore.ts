/**
 * Pending-action persistence port.
 *
 * The lifecycle rules live in core/agentActionService.ts; a store only stores and performs an
 * atomic compare-and-set. Any implementation (in-memory now; Firestore transaction or Redis later)
 * must make `transition` atomic across all server instances.
 */
import type { PendingAction, PendingActionStatus } from '../core/agent.types';

export interface PendingActionStore {
  create(action: PendingAction): Promise<void>;
  get(actionId: string): Promise<PendingAction | null>;
  /**
   * Atomically applies `patch` only if the current status is one of `from`.
   * Returns the updated action, or null if the status did not match (someone else won the race).
   */
  transition(
    actionId: string,
    from: readonly PendingActionStatus[],
    patch: (current: PendingAction) => Partial<PendingAction>,
  ): Promise<PendingAction | null>;
  /** Pending (not yet decided, not expired at `now`) actions proposed by this user. */
  countPendingByActor(actorUserId: string, now: Date): Promise<number>;
  /** Removes an action (used to discard proposals from a chat turn that failed). */
  delete(actionId: string): Promise<void>;
  /** Removes expired, undecided actions. Returns how many were removed. */
  purgeExpired(now: Date): Promise<number>;
}
