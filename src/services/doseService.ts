/**
 * Dose logs. Owner: Member 4. Backed by the Express API.
 * Keep these function names and signatures (handbook Part 3).
 */
import type { DoseLog, DoseStatus } from '@/types';

import { apiRequest } from './api';

/** Optional time range for getDoseHistory, as ISO date-time strings (inclusive). */
export type DoseHistoryRange = {
  from?: string;
  to?: string;
};

type ApiDoseLog = {
  id: string;
  userId: string;
  medicineId: string;
  scheduledTime: string;
  status: DoseStatus | 'SNOOZED';
  takenAt?: string;
};

function toDoseLog(d: ApiDoseLog): DoseLog {
  return {
    id: d.id,
    userId: d.userId,
    medicineId: d.medicineId,
    scheduledTime: d.scheduledTime,
    status: d.status === 'SNOOZED' ? 'PENDING' : d.status,
    ...(d.takenAt ? { takenAt: d.takenAt } : {}),
  };
}

/**
 * Records a dose for the signed-in patient. Idempotent per (medicine, scheduled time):
 * logging again changes the status. TAKEN lowers stock; undoing it restores stock.
 */
export async function logDose(dose: Omit<DoseLog, 'id'>): Promise<DoseLog & { stock?: number }> {
  const body: Record<string, string> = {
    medicineId: dose.medicineId,
    scheduledTime: new Date(dose.scheduledTime).toISOString(),
    status: dose.status,
  };
  if (dose.status === 'TAKEN') body.takenAt = new Date(dose.takenAt ?? Date.now()).toISOString();
  const res = await apiRequest<{ log: ApiDoseLog; stock: number }>('/dose-logs', {
    method: 'POST',
    body,
  });
  return { ...toDoseLog(res.log), stock: res.stock };
}

/**
 * Lists a patient's dose logs (the patient, or an APPROVED caregiver), optionally within a range.
 * @returns logs sorted by scheduledTime, oldest first.
 */
export async function getDoseHistory(
  userId: string,
  range: DoseHistoryRange = {},
): Promise<DoseLog[]> {
  const res = await apiRequest<{ items: ApiDoseLog[] }>(
    `/patients/${encodeURIComponent(userId)}/dose-logs`,
    {
      query: {
        from: range.from ? new Date(range.from).toISOString() : undefined,
        to: range.to ? new Date(range.to).toISOString() : undefined,
        limit: 500,
      },
    },
  );
  return res.items.map(toDoseLog).sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));
}
