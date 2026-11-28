/**
 * Pure helpers that turn medicines + dose logs into today's schedule and adherence numbers.
 * Used by the patient dashboard, history and the caregiver dashboard so every screen agrees.
 *
 * Rule shown in the design: adherence = taken / (taken + missed + skipped).
 * "Missed" = logged MISSED, or not confirmed more than GRACE_MINUTES after the scheduled time.
 */
import type { DoseLog, DoseStatus, Medicine } from '@/types';

export const GRACE_MINUTES = 60;

export type SlotState = 'TAKEN' | 'SKIPPED' | 'MISSED' | 'DUE' | 'UPCOMING';

export interface DoseSlot {
  key: string;
  medicine: Medicine;
  time: string; // HH:mm
  scheduledAt: Date;
  log?: DoseLog;
  state: SlotState;
}

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d: Date, days: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}

export function atTime(day: Date, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const x = startOfDay(day);
  x.setHours(h ?? 0, m ?? 0, 0, 0);
  return x;
}

export function sameDay(a: Date, b: Date): boolean {
  return startOfDay(a).getTime() === startOfDay(b).getTime();
}

function stateFor(status: DoseStatus | undefined, scheduledAt: Date, now: Date): SlotState {
  if (status === 'TAKEN') return 'TAKEN';
  if (status === 'SKIPPED') return 'SKIPPED';
  if (status === 'MISSED') return 'MISSED';
  const diffMin = (now.getTime() - scheduledAt.getTime()) / 60000;
  if (diffMin > GRACE_MINUTES) return 'MISSED';
  if (diffMin >= -30) return 'DUE';
  return 'UPCOMING';
}

/** Index logs by "medicineId|epochMs" so a slot finds its log in O(1). */
export function indexLogs(logs: DoseLog[]): Map<string, DoseLog> {
  const map = new Map<string, DoseLog>();
  for (const log of logs) {
    map.set(`${log.medicineId}|${new Date(log.scheduledTime).getTime()}`, log);
  }
  return map;
}

/**
 * The day a medicine "starts" counting: its earliest dose log, or today if it has none.
 * The backend does not store when a medicine was added, so this avoids counting days before it existed.
 */
export function medicineStartDays(medicines: Medicine[], logs: DoseLog[], today: Date) {
  const start = new Map<string, number>();
  for (const m of medicines) start.set(m.id, startOfDay(today).getTime());
  for (const log of logs) {
    const day = startOfDay(new Date(log.scheduledTime)).getTime();
    const cur = start.get(log.medicineId);
    if (cur !== undefined && day < cur) start.set(log.medicineId, day);
  }
  return start;
}

export function slotsForDay(
  medicines: Medicine[],
  logs: DoseLog[] | Map<string, DoseLog>,
  day: Date,
  now: Date = new Date(),
  startDays?: Map<string, number>,
): DoseSlot[] {
  const index = logs instanceof Map ? logs : indexLogs(logs);
  const dayMs = startOfDay(day).getTime();
  const slots: DoseSlot[] = [];
  for (const medicine of medicines) {
    if (!medicine.active) continue;
    const start = startDays?.get(medicine.id);
    if (start !== undefined && dayMs < start) continue;
    for (const time of medicine.prescribedTimes) {
      const scheduledAt = atTime(day, time);
      const log = index.get(`${medicine.id}|${scheduledAt.getTime()}`);
      slots.push({
        key: `${medicine.id}|${scheduledAt.toISOString()}`,
        medicine,
        time,
        scheduledAt,
        ...(log ? { log } : {}),
        state: stateFor(log?.status, scheduledAt, now),
      });
    }
  }
  return slots.sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());
}

export interface DayStats {
  date: Date;
  label: string;
  taken: number;
  missed: number;
  skipped: number;
  pending: number;
  total: number;
}

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function dailyStats(
  medicines: Medicine[],
  logs: DoseLog[],
  days: number,
  now: Date = new Date(),
): DayStats[] {
  const index = indexLogs(logs);
  const starts = medicineStartDays(medicines, logs, now);
  const result: DayStats[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const day = addDays(startOfDay(now), -i);
    const slots = slotsForDay(medicines, index, day, now, starts);
    const s: DayStats = {
      date: day,
      label: i === 0 ? 'Today' : `${WEEKDAY[day.getDay()]} ${day.getDate()}`,
      taken: 0,
      missed: 0,
      skipped: 0,
      pending: 0,
      total: slots.length,
    };
    for (const slot of slots) {
      if (slot.state === 'TAKEN') s.taken += 1;
      else if (slot.state === 'MISSED') s.missed += 1;
      else if (slot.state === 'SKIPPED') s.skipped += 1;
      else s.pending += 1;
    }
    result.push(s);
  }
  return result;
}

export function adherence(stats: DayStats[]) {
  const taken = stats.reduce((n, s) => n + s.taken, 0);
  const missed = stats.reduce((n, s) => n + s.missed, 0);
  const skipped = stats.reduce((n, s) => n + s.skipped, 0);
  const denom = taken + missed + skipped;
  return { taken, missed, skipped, pct: denom === 0 ? null : Math.round((taken / denom) * 100) };
}

export function formatTime(d: Date | string): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function formatHHmm(hhmm: string): string {
  return formatTime(atTime(new Date(), hhmm));
}

export function greeting(now: Date = new Date()): string {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}
