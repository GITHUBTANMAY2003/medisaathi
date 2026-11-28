/**
 * Caregiver linking. Owner: Member 4.
 * MOCK: reads/writes the in-memory store in ./mock until the backend is ready.
 * Keep these function names and signatures (handbook Part 3).
 */
import type { CaregiverLink, UserProfile } from '@/types';

import { clone, mockDb, mockDelay, mockId } from './mock/mockDb';
import { MOCK_CAREGIVER_ID } from './mock/mockUsers';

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
  const invitation: CaregiverInvitation = {
    code: String(Math.floor(100000 + Math.random() * 900000)),
    patientId,
    expiresAt: new Date(Date.now() + INVITATION_LIFETIME_MS).toISOString(),
  };
  mockDb.invitations.push(invitation);
  return clone(invitation);
}

/**
 * Owner: Member 4. The signed-in caregiver submits the code the patient shared.
 * Creates a PENDING link; the patient then approves it with approveCaregiver().
 * Codes are single-use. The real version takes the caregiver from the signed-in
 * account (Firebase ID token), never from the app.
 * MOCK: the caregiver is the demo caregiver (Priya). Demo codes: "RAM123" (Ramesh, already
 * approved, returns that link) and "LAK456" (Lakshmi, creates a new PENDING link).
 * If that caregiver already has a non-revoked link to the patient, that link is returned.
 * @returns the PENDING link (or the existing link).
 * @throws if the code is unknown, already used or expired.
 */
export async function redeemInvitation(code: string): Promise<CaregiverLink> {
  await mockDelay();
  const normalized = code.trim().toUpperCase();
  const index = mockDb.invitations.findIndex((i) => i.code.toUpperCase() === normalized);
  const invitation = index === -1 ? undefined : mockDb.invitations[index];
  if (!invitation || new Date(invitation.expiresAt).getTime() < Date.now()) {
    throw new Error('This invitation code is not valid or has expired.');
  }
  mockDb.invitations.splice(index, 1); // single-use

  const caregiverId = MOCK_CAREGIVER_ID;
  const existing = mockDb.caregiverLinks.find(
    (l) =>
      l.patientId === invitation.patientId &&
      l.caregiverId === caregiverId &&
      l.status !== 'REVOKED',
  );
  if (existing) {
    return clone(existing);
  }

  const link: CaregiverLink = {
    id: mockId('link'),
    patientId: invitation.patientId,
    caregiverId,
    status: 'PENDING',
  };
  mockDb.caregiverLinks.push(link);
  return clone(link);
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
