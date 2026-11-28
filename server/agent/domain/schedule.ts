/**
 * Domain — builds a day's dose schedule from medicines + dose logs (pure).
 *
 * The same function is used by the mock adapter today and by Member 4's real adapter later,
 * so the numbers the AI sees cannot change when the data source changes.
 */
import type { DoseLog, Medicine, ScheduleEntry, ScheduleEntryStatus } from '../core/agent.types';
import { isValidHHMM, zonedTimeToUtc } from './time';

/** A log matches a slot when its scheduledTime is within this window of the slot. */
const MATCH_WINDOW_MS = 60 * 1000;

export interface DayScheduleInput {
  medicines: Medicine[];
  doseLogs: DoseLog[];
  dateKey: string; // YYYY-MM-DD in timeZone
  timeZone: string;
  now: Date;
}

/** Valid, de-duplicated, sorted prescribed times. Invalid strings are ignored, never guessed. */
export function validPrescribedTimes(medicine: Medicine): string[] {
  return [...new Set(medicine.prescribedTimes.filter(isValidHHMM))].sort();
}

function statusFor(log: DoseLog | undefined, slot: Date, now: Date): ScheduleEntryStatus {
  switch (log?.status) {
    case 'TAKEN':
      return 'TAKEN';
    case 'SKIPPED':
      return 'SKIPPED';
    case 'MISSED':
      return 'RECORDED_MISSED';
    default:
      // PENDING or no log at all: unconfirmed once the time has passed, never "missed".
      return slot.getTime() <= now.getTime() ? 'UNCONFIRMED' : 'UPCOMING';
  }
}

export function buildDaySchedule(input: DayScheduleInput): ScheduleEntry[] {
  const { medicines, doseLogs, dateKey, timeZone, now } = input;
  const entries: ScheduleEntry[] = [];

  for (const medicine of medicines) {
    if (!medicine.active) {
      continue;
    }
    const logs = doseLogs.filter((l) => l.medicineId === medicine.id);
    for (const localTime of validPrescribedTimes(medicine)) {
      const slot = zonedTimeToUtc(dateKey, localTime, timeZone);
      const log = logs.find(
        (l) => Math.abs(new Date(l.scheduledTime).getTime() - slot.getTime()) < MATCH_WINDOW_MS,
      );
      const status = statusFor(log, slot, now);
      entries.push({
        medicineId: medicine.id,
        medicineName: medicine.name,
        dosage: medicine.dosage,
        ...(medicine.instructions ? { instructions: medicine.instructions } : {}),
        localTime,
        scheduledTime: slot.toISOString(),
        status,
        ...(status === 'TAKEN' && log?.takenAt ? { takenAt: log.takenAt } : {}),
      });
    }
  }

  return entries.sort(
    (a, b) =>
      a.scheduledTime.localeCompare(b.scheduledTime) ||
      a.medicineName.localeCompare(b.medicineName),
  );
}
