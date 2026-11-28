/**
 * In-memory store the mock services read and write. Resets when the app reloads.
 * Delete this folder once Member 4's Firebase services replace the mocks.
 */
import { mockCaregiverLinks } from './mockCaregiverLinks';
import { mockDoseLogs } from './mockDoseLogs';
import { mockInvitations } from './mockInvitations';
import { mockMedicines } from './mockMedicines';
import { mockUsers } from './mockUsers';

export const mockDb = {
  users: [...mockUsers],
  medicines: [...mockMedicines],
  doseLogs: [...mockDoseLogs],
  caregiverLinks: [...mockCaregiverLinks],
  invitations: [...mockInvitations],
};

/** Simulated network delay for mock services. */
export function mockDelay(ms = 300): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Copy returned data so screens can't change the mock store by accident. */
export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

let nextId = 1;
export function mockId(prefix: string): string {
  nextId += 1;
  return `${prefix}-${Date.now()}-${nextId}`;
}
