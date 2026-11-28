/**
 * Domain — adherence summary (pure).
 *
 * Unconfirmed doses are counted separately and never treated as missed. Only logs that
 * explicitly say MISSED count as recordedMissed.
 */
import type {
  AdherenceCounts,
  AdherencePeriod,
  AdherenceSummary,
  DoseLog,
  Medicine,
  ScheduleEntry,
  StatusTotals,
} from '../core/agent.types';
import { buildDaySchedule } from './schedule';
import { addDaysToDateKey, localDateKey } from './time';

const PERIOD_DAYS: Record<AdherencePeriod, number> = { today: 1, last_7_days: 7 };

const emptyCounts = (): AdherenceCounts => ({
  taken: 0,
  skipped: 0,
  recordedMissed: 0,
  unconfirmed: 0,
  upcoming: 0,
});

function addEntry(counts: AdherenceCounts, entry: ScheduleEntry): void {
  switch (entry.status) {
    case 'TAKEN':
      counts.taken += 1;
      break;
    case 'SKIPPED':
      counts.skipped += 1;
      break;
    case 'RECORDED_MISSED':
      counts.recordedMissed += 1;
      break;
    case 'UNCONFIRMED':
      counts.unconfirmed += 1;
      break;
    case 'UPCOMING':
      counts.upcoming += 1;
      break;
  }
}

/** Groups counts by recorded DoseStatus. Unconfirmed and upcoming doses are PENDING, never MISSED. */
export function toStatusTotals(counts: AdherenceCounts): StatusTotals {
  return {
    TAKEN: counts.taken,
    PENDING: counts.unconfirmed + counts.upcoming,
    MISSED: counts.recordedMissed,
    SKIPPED: counts.skipped,
  };
}

export interface AdherenceInput {
  medicines: Medicine[];
  doseLogs: DoseLog[];
  period: AdherencePeriod;
  timeZone: string;
  now: Date;
}

export function summarizeAdherence(input: AdherenceInput): AdherenceSummary {
  const { medicines, doseLogs, period, timeZone, now } = input;
  const toDate = localDateKey(now, timeZone);
  const fromDate = addDaysToDateKey(toDate, -(PERIOD_DAYS[period] - 1));

  const counts = emptyCounts();
  const perMedicine = new Map<
    string,
    { medicineId: string; medicineName: string; counts: AdherenceCounts }
  >();

  for (let offset = PERIOD_DAYS[period] - 1; offset >= 0; offset -= 1) {
    const dateKey = addDaysToDateKey(toDate, -offset);
    for (const entry of buildDaySchedule({ medicines, doseLogs, dateKey, timeZone, now })) {
      addEntry(counts, entry);
      let row = perMedicine.get(entry.medicineId);
      if (!row) {
        row = {
          medicineId: entry.medicineId,
          medicineName: entry.medicineName,
          counts: emptyCounts(),
        };
        perMedicine.set(entry.medicineId, row);
      }
      addEntry(row.counts, entry);
    }
  }

  const due = counts.taken + counts.skipped + counts.recordedMissed + counts.unconfirmed;
  return {
    period,
    timeZone,
    fromDate,
    toDate,
    counts,
    statusTotals: toStatusTotals(counts),
    confirmedRate: due === 0 ? null : Math.round((counts.taken / due) * 100) / 100,
    perMedicine: [...perMedicine.values()].sort((a, b) =>
      a.medicineName.localeCompare(b.medicineName),
    ),
  };
}
