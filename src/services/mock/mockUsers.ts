// FAKE DEMO DATA — all people here are fictional. Not real medical records.
import type { UserProfile } from '@/types';

export const MOCK_PATIENT_ID = 'mock-patient-ramesh';
export const MOCK_PATIENT_2_ID = 'mock-patient-lakshmi';
export const MOCK_CAREGIVER_ID = 'mock-caregiver-priya';

export const mockUsers: UserProfile[] = [
  { id: MOCK_PATIENT_ID, name: 'Ramesh Kumar', age: 68, role: 'patient', language: 'hi' },
  { id: MOCK_PATIENT_2_ID, name: 'Lakshmi Iyer', age: 74, role: 'patient', language: 'ta' },
  { id: MOCK_CAREGIVER_ID, name: 'Priya Kumar', age: 39, role: 'caregiver', language: 'en' },
];
