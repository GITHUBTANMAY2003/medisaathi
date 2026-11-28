/**
 * Agent-action persistence port.
 *
 * agentActionService.ts owns the lifecycle rules and depends only on this interface. A repository
 * stores records and performs ATOMIC compare-and-set transitions; it never decides what is allowed.
 *
 * Contract every implementation must honour:
 *  - create() rejects a duplicate actionId or idempotencyKey.
 *  - transition() is atomic: it applies the patch only if the current status is in `from`, and
 *    exactly one of several concurrent callers can win. In production this must hold across ALL
 *    backend instances (database transaction / conditional write), not just one process.
 *  - Returned records are copies; mutating them never changes stored data.
 */
import type { AgentActionRecord, AgentActionStatus } from '../core/agent.types';

export interface OpenDuplicateQuery {
  actorUserId: string;
  patientId: string;
  proposedPayloadHash: string;
  now: Date;
}

export interface AgentActionRepository {
  create(action: AgentActionRecord): Promise<void>;
  getById(actionId: string): Promise<AgentActionRecord | null>;
  getByIdempotencyKey(idempotencyKey: string): Promise<AgentActionRecord | null>;
  /** An unexpired PENDING_APPROVAL action with the same actor, patient and payload (re-asked draft). */
  findOpenDuplicate(query: OpenDuplicateQuery): Promise<AgentActionRecord | null>;
  /**
   * Atomic status update. Returns the updated record, or null if the record does not exist or its
   * status was not in `from` (another request won the race).
   */
  transition(
    actionId: string,
    from: readonly AgentActionStatus[],
    patch: (current: AgentActionRecord) => Partial<AgentActionRecord>,
  ): Promise<AgentActionRecord | null>;
  countPendingByActor(actorUserId: string, now: Date): Promise<number>;
  /** Removes a draft created by a chat turn that failed. Only PENDING_APPROVAL records are removed. */
  deletePending(actionId: string): Promise<void>;
  /** Removes expired, never-executed records. Returns how many were removed. */
  purgeExpired(now: Date): Promise<number>;
}
