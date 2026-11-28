// FAKE DEMO DATA — generated dose logs for the last 7 days (today included),
// relative to the current date. Night doses are missed more often.
import type { DoseLog, DoseStatus, Medicine } from '@/types';

import { mockMedicines } from './mockMedicines';

const DAYS = 7;

/** Which past days (1 = yesterday … 6) each dose slot was missed or skipped. Fixed so data is stable. */
const NIGHT_PATTERN: Record<number, DoseStatus> = {
  1: 'MISSED',
  3: 'MISSED',
  4: 'SKIPPED',
  5: 'MISSED',
};
const DAY_PATTERN: Record<number, DoseStatus> = { 2: 'MISSED', 6: 'SKIPPED' };

function atTime(dayOffset: number, time: string): Date {
  const [hours, minutes] = time.split(':').map(Number);
  const date = new Date();
  date.setDate(date.getDate() - dayOffset);
  date.setHours(hours, minutes, 0, 0);
  return date;
}

function statusFor(dayOffset: number, time: string, scheduled: Date, now: Date): DoseStatus {
  if (dayOffset === 0) {
    return scheduled.getTime() <= now.getTime() ? 'TAKEN' : 'PENDING';
  }
  const isNight = Number(time.split(':')[0]) >= 20;
  return (isNight ? NIGHT_PATTERN : DAY_PATTERN)[dayOffset] ?? 'TAKEN';
}

function buildDoseLogs(medicines: Medicine[]): DoseLog[] {
  const now = new Date();
  const logs: DoseLog[] = [];
  for (let dayOffset = DAYS - 1; dayOffset >= 0; dayOffset -= 1) {
    for (const medicine of medicines) {
      for (const time of medicine.prescribedTimes) {
        const scheduled = atTime(dayOffset, time);
        const status = statusFor(dayOffset, time, scheduled, now);
        logs.push({
          id: `dose-${medicine.id}-${dayOffset}-${time.replace(':', '')}`,
          userId: medicine.userId,
          medicineId: medicine.id,
          scheduledTime: scheduled.toISOString(),
          status,
          ...(status === 'TAKEN'
            ? { takenAt: new Date(scheduled.getTime() + 10 * 60 * 1000).toISOString() }
            : {}),
        });
      }
    }
  }
  return logs;
}

export const mockDoseLogs: DoseLog[] = buildDoseLogs(mockMedicines);
