/**
 * Caregiver biometric check. Owner: Member 6.
 * MOCK: reports success. The real version uses expo-local-authentication.
 * Biometric success is NOT caregiver authorization: the caregiver must also be
 * signed in and linked to the patient.
 * Keep this function name and signature (handbook Part 3).
 */
import { mockDelay } from './mock/mockDb';

export type BiometricResult = {
  success: boolean;
  error?: string;
};

/**
 * Owner: Member 6. Shows the device's biometric prompt (fingerprint, face or device PIN).
 * @returns whether the person passed the check.
 */
export async function authenticateCaregiver(): Promise<BiometricResult> {
  await mockDelay();
  return { success: true };
}
