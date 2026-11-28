/**
 * Caregiver linking. Owner: Member 4. Backed by the Express API (/caregiver/*).
 *
 * Flow: patient createInvitation() -> caregiver redeemInvitation(code) -> PENDING link ->
 * patient approveCaregiver(linkId) -> APPROVED (caregiver can now read the patient's data).
 */
import type { CaregiverLink, UserProfile } from '@/types';

import { apiRequest } from './api';

/** A short-lived, single-use code the patient shares with a caregiver. */
export type CaregiverInvitation = {
  code: string;
  /** ISO date-time after which the code no longer works. */
  expiresAt: string;
};

/** A link plus the other person's name. */
export type LinkSummary = CaregiverLink & { counterpartName: string; createdAt: string };

/** Patient: creates a 6-digit single-use code to share with a caregiver. */
export async function createInvitation(): Promise<CaregiverInvitation> {
  return apiRequest<CaregiverInvitation>('/caregiver/invitations', { method: 'POST', body: {} });
}

/** Caregiver: submits the code the patient shared. Creates a PENDING link. */
export async function redeemInvitation(
  code: string,
): Promise<CaregiverLink & { patientName?: string }> {
  return apiRequest('/caregiver/redeem', { method: 'POST', body: { code: code.trim() } });
}

/** Patient: approves a pending caregiver link. */
export async function approveCaregiver(linkId: string): Promise<CaregiverLink> {
  return apiRequest(`/caregiver/links/${encodeURIComponent(linkId)}/approve`, {
    method: 'POST',
    body: {},
  });
}

/** Either side: ends a link. Access stops immediately. */
export async function revokeCaregiverLink(linkId: string): Promise<CaregiverLink> {
  return apiRequest(`/caregiver/links/${encodeURIComponent(linkId)}/revoke`, {
    method: 'POST',
    body: {},
  });
}

/** Links of the signed-in user (patient: their caregivers; caregiver: their patients). Not revoked. */
export async function getMyLinks(): Promise<LinkSummary[]> {
  return (await apiRequest<{ items: LinkSummary[] }>('/caregiver/links')).items;
}

/** Caregiver: every patient this caregiver is APPROVED to see. */
export async function getLinkedPatients(): Promise<UserProfile[]> {
  const res = await apiRequest<{ items: LinkSummary[] }>('/caregiver/patients');
  return res.items.map((l) => ({ id: l.patientId, name: l.counterpartName, role: 'patient' }));
}

/** Caregiver: the first approved patient, or null. */
export async function getLinkedPatient(_caregiverId?: string): Promise<UserProfile | null> {
  return (await getLinkedPatients())[0] ?? null;
}
