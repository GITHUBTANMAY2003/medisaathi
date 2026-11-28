// FAKE DEMO DATA — Priya is linked to Ramesh (approved). She has no link to Lakshmi yet:
// redeeming demo code LAK456 creates a PENDING one (see mockInvitations.ts).
import type { CaregiverLink } from '@/types';

import { MOCK_CAREGIVER_ID, MOCK_PATIENT_ID } from './mockUsers';

export const mockCaregiverLinks: CaregiverLink[] = [
  { id: 'link-1', patientId: MOCK_PATIENT_ID, caregiverId: MOCK_CAREGIVER_ID, status: 'APPROVED' },
];
