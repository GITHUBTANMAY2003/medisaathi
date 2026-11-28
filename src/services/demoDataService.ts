/**
 * Demo helper: fills a fresh patient account with three medicines and a week of dose history,
 * all through the real API (so stock, adherence and the AI assistant see real data).
 */
import type { DoseStatus } from '@/types';
import { addDays, atTime, startOfDay } from '@/utils/schedule';

import { logDose } from './doseService';
import { addMedicine } from './medicineService';

const SAMPLE = [
  {
    name: 'Metformin',
    dosage: '500 mg tablet',
    frequency: 'Twice daily',
    prescribedTimes: ['08:00', '20:00'],
    stock: 40,
    refillThreshold: 10,
    instructions: 'After food',
  },
  {
    name: 'Amlodipine',
    dosage: '5 mg tablet',
    frequency: 'Once daily',
    prescribedTimes: ['09:00'],
    stock: 9,
    refillThreshold: 7,
    instructions: 'For blood pressure',
  },
  {
    name: 'Calcium syrup',
    dosage: '5 ml',
    frequency: 'Once daily',
    prescribedTimes: ['14:00'],
    stock: 150,
    refillThreshold: 30,
    instructions: 'Shake well',
  },
];

/** Deterministic pattern so the demo always looks the same: mostly taken, a few missed/skipped. */
function pattern(dayIndex: number, slotIndex: number): DoseStatus {
  const n = (dayIndex * 7 + slotIndex * 3) % 11;
  if (n === 4) return 'MISSED';
  if (n === 9) return 'SKIPPED';
  return 'TAKEN';
}

export async function seedDemoData(patientId: string, days = 7): Promise<number> {
  const today = startOfDay(new Date());
  const meds = [];
  for (const s of SAMPLE) {
    meds.push(await addMedicine({ ...s, userId: patientId, active: true }));
  }
  let count = 0;
  await Promise.all(
    meds.map(async (med, medIndex) => {
      for (let d = days; d >= 1; d -= 1) {
        const day = addDays(today, -d);
        for (const [timeIndex, time] of med.prescribedTimes.entries()) {
          const at = atTime(day, time);
          const status = pattern(d, medIndex * 2 + timeIndex);
          await logDose({
            userId: patientId,
            medicineId: med.id,
            scheduledTime: at.toISOString(),
            status,
            ...(status === 'TAKEN'
              ? { takenAt: new Date(at.getTime() + 6 * 60000).toISOString() }
              : {}),
          });
          count += 1;
        }
      }
    }),
  );
  return count;
}
