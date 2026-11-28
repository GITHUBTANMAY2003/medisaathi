/**
 * In-memory ConversationStore — STANDALONE DEVELOPMENT AND SINGLE-INSTANCE DEMO ONLY.
 * Lost on restart and not shared across instances (same limits as InMemoryPendingActionStore).
 * The entry count is capped so memory stays bounded.
 */
import type { ConversationRecord } from '../core/agent.types';
import type { ConversationStore } from './conversationStore';

const clone = <T>(value: T): T => structuredClone(value);

export class InMemoryConversationStore implements ConversationStore {
  private readonly records = new Map<string, ConversationRecord>();
  private readonly maxEntries: number;

  constructor(maxEntries = 1000) {
    this.maxEntries = maxEntries;
  }

  async get(conversationId: string): Promise<ConversationRecord | null> {
    const record = this.records.get(conversationId);
    return record ? clone(record) : null;
  }

  async save(record: ConversationRecord): Promise<void> {
    this.records.delete(record.conversationId); // re-insert to keep insertion order = recency
    this.records.set(record.conversationId, clone(record));
    while (this.records.size > this.maxEntries) {
      const oldest = this.records.keys().next().value as string;
      this.records.delete(oldest);
    }
  }

  async purgeExpired(now: Date): Promise<number> {
    let removed = 0;
    for (const [id, record] of this.records) {
      if (new Date(record.expiresAt).getTime() <= now.getTime()) {
        this.records.delete(id);
        removed += 1;
      }
    }
    return removed;
  }
}
