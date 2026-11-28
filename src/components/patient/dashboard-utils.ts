import type { DoseHistoryRange } from '@/services/doseService';
import type { DoseLog, DoseStatus, Medicine, UserProfile } from '@/types';

export type TodayDoseItem = {
  key: string;
  medicineId: string;
  medicineName: string;
  dosage?: string;
  instructions?: string;
  scheduledTime: string;
  scheduledTimestamp: number;
  status: DoseStatus;
  isPastUnconfirmed: boolean;
  isDerived: boolean;
};

export type TodayScheduleResult = {
  items: TodayDoseItem[];
  hasIncompleteScheduleInfo: boolean;
};

export type NextDoseResult =
  | { state: 'upcoming'; item: TodayDoseItem }
  | { state: 'none-remaining' }
  | { state: 'incomplete' }
  | { state: 'no-medicines' };

export type TodayProgressSummary = {
  total: number;
  taken: number;
  /** PENDING doses whose time has passed (isPastUnconfirmed). Not proof of a miss. */
  notConfirmed: number;
  /** PENDING doses still in the future. */
  upcoming: number;
  missed: number;
  skipped: number;
  completionRatio: number;
};

export type RefillWarningItem = {
  medicineId: string;
  name: string;
  stock: number;
  refillThreshold: number;
};

export type RefillSummary = {
  warnings: RefillWarningItem[];
  hasTrackableStock: boolean;
};

const TIME_PATTERN = /^([01]?\d|2[0-3]):([0-5]\d)$/;

const NON_DAILY_KEYWORDS = [
  'as needed',
  'prn',
  'week',
  'month',
  'alternate',
  'other day',
  'sos',
  'when required',
];

const DAILY_KEYWORDS = [
  'daily',
  'every day',
  'everyday',
  'once a day',
  'twice a day',
  'times a day',
];

const DAILY_CODES = new Set(['od', 'bd', 'bid', 'tid', 'qid', 'q24h']);

/**
 * Returns the inclusive local calendar day boundaries as ISO strings matching
 * `getDoseHistory(userId, range)` (`time >= from && time <= to`).
 */
export function getTodayLocalRange(now = new Date()): DoseHistoryRange {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  return { from: start.toISOString(), to: end.toISOString() };
}

/** Returns a local time-of-day greeting. */
export function getTimeGreeting(now = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** Formats the current local date for the dashboard header. */
export function formatLocalDate(now = new Date()): string {
  return now.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

/** Formats an ISO timestamp or Date as a readable local time string. */
export function formatLocalTime(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    return 'Time unavailable';
  }
  return date.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Resolves the patient display name from the profile or auth context without
 * falling back to a hardcoded name.
 */
export function resolvePatientDisplayName(
  user: { name?: string } | null,
  profile: UserProfile | null,
): string | null {
  const profileName = profile?.name.trim();
  if (profileName) return profileName;
  const authName = user?.name?.trim();
  return authName || null;
}

/**
 * Checks whether a medicine frequency explicitly represents a daily schedule.
 * Conservative by design: returns false for PRN, weekly, or unrecognized labels.
 */
export function isSupportedDailyFrequency(frequency: string): boolean {
  const normalized = frequency.trim().toLowerCase();
  if (!normalized) return false;
  if (NON_DAILY_KEYWORDS.some((keyword) => normalized.includes(keyword))) {
    return false;
  }
  if (DAILY_CODES.has(normalized)) {
    return true;
  }
  return DAILY_KEYWORDS.some((keyword) => normalized.includes(keyword));
}

function parseLocalTimeSlot(timeStr: string, dayReference: Date): Date | null {
  const match = TIME_PATTERN.exec(timeStr.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const date = new Date(dayReference);
  date.setHours(hours, minutes, 0, 0);
  return date;
}

/**
 * Combines today's recorded `DoseLog` entries with supported daily `prescribedTimes`
 * from active medicines without duplicating already-recorded occurrences.
 */
export function buildTodaySchedule(
  medicines: readonly Medicine[],
  doseLogs: readonly DoseLog[],
  now = new Date(),
): TodayScheduleResult {
  const medicineById = new Map<string, Medicine>();
  for (const medicine of medicines) {
    medicineById.set(medicine.id, medicine);
  }

  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(now);
  dayEnd.setHours(23, 59, 59, 999);
  const startMs = dayStart.getTime();
  const endMs = dayEnd.getTime();
  const nowMs = now.getTime();

  const items: TodayDoseItem[] = [];
  const recordedMinuteKeys = new Set<string>();

  for (const log of doseLogs) {
    const scheduledDate = new Date(log.scheduledTime);
    const scheduledMs = scheduledDate.getTime();
    if (Number.isNaN(scheduledMs) || scheduledMs < startMs || scheduledMs > endMs) {
      continue;
    }

    const medicine = medicineById.get(log.medicineId);
    const slotKey = `${log.medicineId}|${scheduledDate.getHours()}:${scheduledDate.getMinutes()}`;
    recordedMinuteKeys.add(slotKey);

    items.push({
      key: log.id,
      medicineId: log.medicineId,
      medicineName: medicine?.name ?? 'Saved medicine',
      dosage: medicine?.dosage,
      instructions: medicine?.instructions,
      scheduledTime: log.scheduledTime,
      scheduledTimestamp: scheduledMs,
      status: log.status,
      isPastUnconfirmed: log.status === 'PENDING' && scheduledMs < nowMs,
      isDerived: false,
    });
  }

  let hasIncompleteScheduleInfo = false;

  for (const medicine of medicines) {
    if (!medicine.active) continue;

    const supportsDaily = isSupportedDailyFrequency(medicine.frequency);
    if (!supportsDaily || medicine.prescribedTimes.length === 0) {
      hasIncompleteScheduleInfo = true;
      continue;
    }

    const seenMedicineSlots = new Set<string>();
    for (const rawTime of medicine.prescribedTimes) {
      const slotDate = parseLocalTimeSlot(rawTime, now);
      if (!slotDate) {
        hasIncompleteScheduleInfo = true;
        continue;
      }

      const slotKey = `${medicine.id}|${slotDate.getHours()}:${slotDate.getMinutes()}`;
      if (recordedMinuteKeys.has(slotKey) || seenMedicineSlots.has(slotKey)) {
        continue;
      }
      seenMedicineSlots.add(slotKey);

      const scheduledMs = slotDate.getTime();
      items.push({
        key: `derived-${medicine.id}-${slotDate.getHours()}-${slotDate.getMinutes()}`,
        medicineId: medicine.id,
        medicineName: medicine.name,
        dosage: medicine.dosage,
        instructions: medicine.instructions,
        scheduledTime: slotDate.toISOString(),
        scheduledTimestamp: scheduledMs,
        status: 'PENDING',
        isPastUnconfirmed: scheduledMs < nowMs,
        isDerived: true,
      });
    }
  }

  items.sort((a, b) => {
    if (a.scheduledTimestamp !== b.scheduledTimestamp) {
      return a.scheduledTimestamp - b.scheduledTimestamp;
    }
    return a.medicineName.localeCompare(b.medicineName);
  });

  return { items, hasIncompleteScheduleInfo };
}

/**
 * Finds the next upcoming `PENDING` dose at or after `now`.
 * Excludes confirmed taken, skipped, missed, and already-past pending occurrences.
 */
export function getNextScheduledDose(
  schedule: TodayScheduleResult,
  medicines: readonly Medicine[],
  now = new Date(),
): NextDoseResult {
  const nowMs = now.getTime();
  const nextUpcoming = schedule.items.find(
    (item) => item.status === 'PENDING' && item.scheduledTimestamp >= nowMs,
  );

  if (nextUpcoming) {
    return { state: 'upcoming', item: nextUpcoming };
  }

  if (medicines.length === 0 && schedule.items.length === 0) {
    return { state: 'no-medicines' };
  }

  if (schedule.hasIncompleteScheduleInfo) {
    return { state: 'incomplete' };
  }

  return { state: 'none-remaining' };
}

/** Computes today's adherence counts safely without division by zero. */
export function computeTodayProgress(items: readonly TodayDoseItem[]): TodayProgressSummary {
  let taken = 0;
  let notConfirmed = 0;
  let upcoming = 0;
  let missed = 0;
  let skipped = 0;

  for (const item of items) {
    if (item.status === 'TAKEN') taken += 1;
    else if (item.status === 'PENDING') {
      if (item.isPastUnconfirmed) notConfirmed += 1;
      else upcoming += 1;
    } else if (item.status === 'MISSED') missed += 1;
    else if (item.status === 'SKIPPED') skipped += 1;
  }

  const total = items.length;
  return {
    total,
    taken,
    notConfirmed,
    upcoming,
    missed,
    skipped,
    completionRatio: total > 0 ? taken / total : 0,
  };
}

/**
 * Identifies active medicines whose stock is at or below `refillThreshold`
 * only when both numeric fields are present and valid.
 */
export function getRefillWarnings(medicines: readonly Medicine[]): RefillSummary {
  const warnings: RefillWarningItem[] = [];
  let hasTrackableStock = false;

  for (const medicine of medicines) {
    if (!medicine.active) continue;
    const { stock, refillThreshold } = medicine;
    const validStock = typeof stock === 'number' && Number.isFinite(stock) && stock >= 0;
    const validThreshold =
      typeof refillThreshold === 'number' &&
      Number.isFinite(refillThreshold) &&
      refillThreshold >= 0;

    if (validStock && validThreshold) {
      hasTrackableStock = true;
      if (stock <= refillThreshold) {
        warnings.push({
          medicineId: medicine.id,
          name: medicine.name,
          stock,
          refillThreshold,
        });
      }
    }
  }

  warnings.sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name));
  return { warnings, hasTrackableStock };
}
