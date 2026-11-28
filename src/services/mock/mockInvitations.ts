// FAKE DEMO DATA — invitation codes a caregiver can redeem.
// RAM123 → Ramesh (Priya is already approved, so it returns that link).
// LAK456 → Lakshmi (creates a new PENDING link for Priya; approve it with approveCaregiver).
import { MOCK_PATIENT_2_ID, MOCK_PATIENT_ID } from './mockUsers';

export type MockInvitation = {
  code: string;
  patientId: string;
  /** ISO date-time after which the code no longer works. */
  expiresAt: string;
};

export const DEMO_INVITATION_CODE = 'RAM123';
export const DEMO_PENDING_INVITATION_CODE = 'LAK456';

// Far in the future so the demo codes never expire.
const NEVER = '2099-12-31T23:59:59.000Z';

export const mockInvitations: MockInvitation[] = [
  { code: DEMO_INVITATION_CODE, patientId: MOCK_PATIENT_ID, expiresAt: NEVER },
  { code: DEMO_PENDING_INVITATION_CODE, patientId: MOCK_PATIENT_2_ID, expiresAt: NEVER },
];
