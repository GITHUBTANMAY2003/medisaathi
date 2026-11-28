/**
 * Dose logs. Owner: Member 4.
 * MOCK: reads/writes the in-memory store in ./mock until Firebase is ready.
 * Keep these function names and signatures (handbook Part 3).
 */
import type { DoseLog } from '@/types';

import { clone, mockDb, mockDelay, mockId } from './mock/mockDb';

/** Optional time range for getDoseHistory, as ISO date-time strings (inclusive). */
export type DoseHistoryRange = {
  from?: string;
  to?: string;
};

/**
 * Owner: Member 4. Records a dose (taken, skipped, missed or pending).
 * @returns the saved dose log with its new id.
 */
export async function logDose(dose: Omit<DoseLog, 'id'>): Promise<DoseLog> {
  await mockDelay();
  const saved: DoseLog = { ...dose, id: mockId('dose') };
  mockDb.doseLogs.push(saved);
  return clone(saved);
}

/**
 * Owner: Member 4. Lists a patient's dose logs, optionally within a time range.
 * @returns logs sorted by scheduledTime, oldest first; an empty array if none.
 */
export async function getDoseHistory(
  userId: string,
  range: DoseHistoryRange = {},
): Promise<DoseLog[]> {
  await mockDelay();
  const from = range.from ? new Date(range.from).getTime() : -Infinity;
  const to = range.to ? new Date(range.to).getTime() : Infinity;
  return clone(
    mockDb.doseLogs
      .filter((log) => {
        const time = new Date(log.scheduledTime).getTime();
        return log.userId === userId && time >= from && time <= to;
      })
      .sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime)),
  );
}
