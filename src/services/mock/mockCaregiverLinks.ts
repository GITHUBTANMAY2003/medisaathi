// FAKE DEMO DATA — Priya is linked to Ramesh (approved) and has a pending request for Lakshmi.
import type { CaregiverLink } from '@/types';

import { MOCK_CAREGIVER_ID, MOCK_PATIENT_2_ID, MOCK_PATIENT_ID } from './mockUsers';

export const mockCaregiverLinks: CaregiverLink[] = [
  { id: 'link-1', patientId: MOCK_PATIENT_ID, caregiverId: MOCK_CAREGIVER_ID, status: 'APPROVED' },
  { id: 'link-2', patientId: MOCK_PATIENT_2_ID, caregiverId: MOCK_CAREGIVER_ID, status: 'PENDING' },
];
