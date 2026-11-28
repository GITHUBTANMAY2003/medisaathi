// FAKE DEMO DATA — fictional schedules for testing the UI. Not real prescriptions.
import type { Medicine } from '@/types';

import { MOCK_PATIENT_2_ID, MOCK_PATIENT_ID } from './mockUsers';

export const mockMedicines: Medicine[] = [
  {
    id: 'med-1',
    userId: MOCK_PATIENT_ID,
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
    userId: MOCK_PATIENT_ID,
    name: 'Amlodipine',
    dosage: '5 mg tablet',
    frequency: 'Once daily',
    prescribedTimes: ['08:00'],
    stock: 6, // below refillThreshold: shows a refill warning
    refillThreshold: 7,
    active: true,
  },
  {
    id: 'med-3',
    userId: MOCK_PATIENT_ID,
    name: 'Atorvastatin',
    dosage: '10 mg tablet',
    frequency: 'Once daily at night',
    prescribedTimes: ['21:30'],
    stock: 20,
    refillThreshold: 7,
    active: true,
  },
  {
    id: 'med-4',
    userId: MOCK_PATIENT_2_ID,
    name: 'Levothyroxine',
    dosage: '50 mcg tablet',
    frequency: 'Once daily',
    prescribedTimes: ['07:00'],
    stock: 30,
    refillThreshold: 10,
    instructions: 'Empty stomach, 30 minutes before breakfast',
    active: true,
  },
];
