/**
 * Conversation memory port.
 *
 * Stores ONLY the user's text and the assistant's final (safety-guarded) replies — never tool
 * results, arguments or identity data — with a short TTL. A conversation belongs to exactly one
 * (user, patient) pair; any other caller gets CONVERSATION_NOT_FOUND.
 */
import type { ConversationRecord } from '../core/agent.types';

export interface ConversationStore {
  get(conversationId: string): Promise<ConversationRecord | null>;
  save(record: ConversationRecord): Promise<void>;
  purgeExpired(now: Date): Promise<number>;
}
