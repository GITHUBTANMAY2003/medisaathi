/**
 * Caregiver linking. Owner: Member 4.
 * MOCK: reads/writes the in-memory store in ./mock until the backend is ready.
 * Keep these function names and signatures (handbook Part 3).
 */
import type { CaregiverLink, UserProfile } from '@/types';

import { clone, mockDb, mockDelay } from './mock/mockDb';

/** A short-lived, single-use code the patient shares with a caregiver. */
export type CaregiverInvitation = {
  code: string;
  patientId: string;
  /** ISO date-time after which the code no longer works. */
  expiresAt: string;
};

const INVITATION_LIFETIME_MS = 15 * 60 * 1000;

/**
 * Owner: Member 4. Creates an invitation code for a patient to share with a caregiver.
 * @returns the code and when it expires.
 */
export async function createInvitation(patientId: string): Promise<CaregiverInvitation> {
  await mockDelay();
  const code = String(Math.floor(100000 + Math.random() * 900000));
  return {
    code,
    patientId,
    expiresAt: new Date(Date.now() + INVITATION_LIFETIME_MS).toISOString(),
  };
}

/**
 * Owner: Member 4. The patient approves a pending caregiver link.
 * @returns the link, now APPROVED.
 * @throws if no link has this id.
 */
export async function approveCaregiver(linkId: string): Promise<CaregiverLink> {
  await mockDelay();
  const link = mockDb.caregiverLinks.find((l) => l.id === linkId);
  if (!link) {
    throw new Error(`Caregiver link not found: ${linkId}`);
  }
  link.status = 'APPROVED';
  return clone(link);
}

/**
 * Owner: Member 4. Finds the patient a caregiver is approved to see.
 * Only APPROVED links count; pending or revoked links return nothing.
 * @returns the linked patient's profile, or null if there is none.
 */
export async function getLinkedPatient(caregiverId: string): Promise<UserProfile | null> {
  await mockDelay();
  const link = mockDb.caregiverLinks.find(
    (l) => l.caregiverId === caregiverId && l.status === 'APPROVED',
  );
  const patient = link ? mockDb.users.find((u) => u.id === link.patientId) : undefined;
  return patient ? clone(patient) : null;
}
