/**
 * External Adapter Layer — SYNTHETIC FIXTURES (fictional people, fictional schedules).
 *
 * Not real patients and not real prescriptions. IDs for Ramesh, Lakshmi and Priya (and med-1…med-4)
 * match the frontend mocks in src/services/mock so both sides describe the same demo world.
 *
 * Deterministic: dose logs are a pure function of (now, timeZone). Tests pass a fixed `now`.
 * Contains data only — no business logic.
 */
import type {
  CaregiverLink,
  DoseLog,
  DoseStatus,
  Medicine,
  UserProfile,
} from '../../../../src/types';
import { addDaysToDateKey, localDateKey, zonedTimeToUtc } from '../../domain/time';

export const FIXTURE_IDS = {
  patientRamesh: 'mock-patient-ramesh',
  patientLakshmi: 'mock-patient-lakshmi',
  patientGopal: 'mock-patient-gopal', // has no medicines (empty-list case)
  caregiverPriya: 'mock-caregiver-priya', // APPROVED → Ramesh, PENDING → Lakshmi
  caregiverArjun: 'mock-caregiver-arjun', // APPROVED → Lakshmi, REVOKED → Ramesh
  caregiverMeera: 'mock-caregiver-meera', // no links at all (unlinked caregiver)
} as const;

export const fixtureUsers: readonly UserProfile[] = [
  { id: FIXTURE_IDS.patientRamesh, name: 'Ramesh Kumar', age: 68, role: 'patient', language: 'hi' },
  {
    id: FIXTURE_IDS.patientLakshmi,
    name: 'Lakshmi Iyer',
    age: 74,
    role: 'patient',
    language: 'ta',
  },
  { id: FIXTURE_IDS.patientGopal, name: 'Gopal Rao', age: 71, role: 'patient', language: 'te' },
  {
    id: FIXTURE_IDS.caregiverPriya,
    name: 'Priya Kumar',
    age: 39,
    role: 'caregiver',
    language: 'en',
  },
  {
    id: FIXTURE_IDS.caregiverArjun,
    name: 'Arjun Iyer',
    age: 45,
    role: 'caregiver',
    language: 'en',
  },
  { id: FIXTURE_IDS.caregiverMeera, name: 'Meera Das', age: 33, role: 'caregiver', language: 'bn' },
];

export const fixtureCaregiverLinks: readonly CaregiverLink[] = [
  {
    id: 'link-1',
    patientId: FIXTURE_IDS.patientRamesh,
    caregiverId: FIXTURE_IDS.caregiverPriya,
    status: 'APPROVED',
  },
  {
    id: 'link-2',
    patientId: FIXTURE_IDS.patientLakshmi,
    caregiverId: FIXTURE_IDS.caregiverPriya,
    status: 'PENDING',
  },
  {
    id: 'link-3',
    patientId: FIXTURE_IDS.patientLakshmi,
    caregiverId: FIXTURE_IDS.caregiverArjun,
    status: 'APPROVED',
  },
  {
    id: 'link-4',
    patientId: FIXTURE_IDS.patientRamesh,
    caregiverId: FIXTURE_IDS.caregiverArjun,
    status: 'REVOKED',
  },
];

export const fixtureMedicines: readonly Medicine[] = [
  // Ramesh — 4 active medicines
  {
    id: 'med-1',
    userId: FIXTURE_IDS.patientRamesh,
    name: 'Metformin',
    dosage: '500 mg tablet',
    frequency: 'Twice daily',
    prescribedTimes: ['08:00', '20:00'],
    stock: 24,
    refillThreshold: 10,
    instructions: 'After food',
    active: true,
  },
  {
    id: 'med-2',
    userId: FIXTURE_IDS.patientRamesh,
    name: 'Amlodipine',
    dosage: '5 mg tablet',
    frequency: 'Once daily',
    prescribedTimes: ['08:00'],
    stock: 6,
    refillThreshold: 7,
    active: true, // LOW
  },
  {
    id: 'med-3',
    userId: FIXTURE_IDS.patientRamesh,
    name: 'Atorvastatin',
    dosage: '10 mg tablet',
    frequency: 'Once daily at night',
    prescribedTimes: ['21:30'],
    stock: 20,
    refillThreshold: 7,
    active: true,
  },
  {
    id: 'med-5',
    userId: FIXTURE_IDS.patientRamesh,
    name: 'Pantoprazole',
    dosage: '40 mg tablet',
    frequency: 'Once daily before breakfast',
    prescribedTimes: ['07:30'],
    stock: 0,
    refillThreshold: 5,
    instructions: 'Before breakfast',
    active: true, // OUT
  },
  // Lakshmi — 3 active + 1 inactive
  {
    id: 'med-4',
    userId: FIXTURE_IDS.patientLakshmi,
    name: 'Levothyroxine',
    dosage: '50 mcg tablet',
    frequency: 'Once daily',
    prescribedTimes: ['07:00'],
    stock: 30,
    instructions: 'Empty stomach, 30 minutes before breakfast',
    active: true, // no threshold → THRESHOLD_NOT_SET
  },
  {
    id: 'med-6',
    userId: FIXTURE_IDS.patientLakshmi,
    name: 'Calcium with Vitamin D3',
    dosage: '500 mg tablet',
    frequency: 'Once daily after lunch',
    prescribedTimes: ['13:00'],
    instructions: 'After lunch',
    active: true, // stock UNKNOWN
  },
  {
    id: 'med-7',
    userId: FIXTURE_IDS.patientLakshmi,
    name: 'Losartan',
    dosage: '50 mg tablet',
    frequency: 'Twice daily',
    prescribedTimes: ['09:00', '21:00'],
    stock: 9,
    refillThreshold: 10,
    active: true, // LOW
  },
  {
    id: 'med-8',
    userId: FIXTURE_IDS.patientLakshmi,
    name: 'Vitamin B12',
    dosage: '1500 mcg tablet',
    frequency: 'Once daily',
    prescribedTimes: ['10:00'],
    stock: 12,
    refillThreshold: 5,
    active: false, // inactive
  },
];

/** Days of history generated, today included. */
export const FIXTURE_HISTORY_DAYS = 7;

/**
 * Deterministic exceptions keyed by "medicineId|dayOffset|HH:MM" (dayOffset 0 = today).
 * Everything else in the past is TAKEN; future slots today are PENDING.
 * 'NONE' means no log was ever written (also unconfirmed, not missed).
 */
const OVERRIDES: Record<string, DoseStatus | 'NONE'> = {
  'med-1|1|20:00': 'MISSED',
  'med-1|3|20:00': 'MISSED',
  'med-1|5|20:00': 'PENDING',
  'med-2|0|08:00': 'PENDING',
  'med-2|6|08:00': 'SKIPPED',
  'med-3|1|21:30': 'MISSED',
  'med-3|2|21:30': 'NONE',
  'med-3|4|21:30': 'SKIPPED',
  'med-5|2|07:30': 'MISSED',
  'med-4|5|07:00': 'MISSED',
  'med-6|0|13:00': 'NONE',
  'med-6|3|13:00': 'SKIPPED',
  'med-7|1|21:00': 'NONE',
  'med-7|2|21:00': 'MISSED',
};

const TAKEN_DELAY_MS = 10 * 60 * 1000;

export function buildFixtureDoseLogs(now: Date, timeZone: string): DoseLog[] {
  const today = localDateKey(now, timeZone);
  const logs: DoseLog[] = [];

  for (let dayOffset = FIXTURE_HISTORY_DAYS - 1; dayOffset >= 0; dayOffset -= 1) {
    const dateKey = addDaysToDateKey(today, -dayOffset);
    for (const medicine of fixtureMedicines) {
      if (!medicine.active) {
        continue;
      }
      for (const time of medicine.prescribedTimes) {
        const slot = zonedTimeToUtc(dateKey, time, timeZone);
        const isFuture = slot.getTime() > now.getTime();
        const status: DoseStatus | 'NONE' = isFuture
          ? 'PENDING'
          : (OVERRIDES[`${medicine.id}|${dayOffset}|${time}`] ?? 'TAKEN');
        if (status === 'NONE') {
          continue;
        }
        logs.push({
          id: `dose-${medicine.id}-${dateKey}-${time.replace(':', '')}`,
          userId: medicine.userId,
          medicineId: medicine.id,
          scheduledTime: slot.toISOString(),
          status,
          ...(status === 'TAKEN'
            ? { takenAt: new Date(slot.getTime() + TAKEN_DELAY_MS).toISOString() }
            : {}),
        });
      }
    }
  }
  return logs;
}
