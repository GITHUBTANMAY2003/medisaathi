/**
 * Demo sign-in used by the mock AuthContext. Owner: Member 4.
 * MOCK ONLY: Member 4 replaces this with Firebase Authentication and then deletes this file.
 * This file exists so that screens and context never import src/services/mock directly.
 */
import type { UserProfile, UserRole } from '@/types';

import { MOCK_CAREGIVER_ID, MOCK_PATIENT_ID, mockUsers } from './mock/mockUsers';

/**
 * Owner: Member 4. Returns the fake demo user for a role (Ramesh for patient, Priya for caregiver).
 * @throws if the mock data has no user for that role.
 */
export function getDemoUser(role: UserRole): UserProfile {
  const id = role === 'patient' ? MOCK_PATIENT_ID : MOCK_CAREGIVER_ID;
  const user = mockUsers.find((u) => u.id === id);
  if (!user) {
    throw new Error(`No demo user for role: ${role}`);
  }
  return { ...user };
}
