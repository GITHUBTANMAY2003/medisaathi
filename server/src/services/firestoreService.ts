import { randomInt } from 'node:crypto';

import { FieldValue, type Query } from 'firebase-admin/firestore';

import {
  COLLECTIONS,
  doseLogIdFor,
  linkIdFor,
  type CaregiverInvite,
  type CaregiverLink,
  type CarePlan,
  type DoseLog,
  type DoseLogRequest,
  type DoseLogResult,
  type InvitationResponse,
  type LinkSummary,
  type Medicine,
  type MedicineInput,
  type RegisterRequest,
  type UserProfile,
  type UserRole,
  type WithId,
} from '../../../src/types/medisaathi';
import { AppError, conflict, forbidden, notFound } from '../errors';
import { firestore } from './firebaseAdmin';

/**
 * All Firestore access for MediSaathi lives here. Routes (and Member 5's agent) call these
 * functions; nothing else touches the collections directly. Every function takes the patient
 * or user id as an argument, and the ROUTES decide that id from the verified token or after an
 * authorization check. Never pass a client-supplied id straight through.
 */

const users = () => firestore().collection(COLLECTIONS.users);
const medicines = () => firestore().collection(COLLECTIONS.medicines);
const doseLogs = () => firestore().collection(COLLECTIONS.doseLogs);
const links = () => firestore().collection(COLLECTIONS.caregiverLinks);
const invites = () => firestore().collection(COLLECTIONS.caregiverInvites);

const isAlreadyExists = (err: unknown): boolean => {
  const code = (err as { code?: number | string } | null)?.code;
  return code === 6 || code === 'already-exists';
};

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export async function createUserProfile(
  uid: string,
  input: RegisterRequest,
): Promise<WithId<UserProfile>> {
  const data: UserProfile = {
    name: input.name,
    role: input.role,
    ...(input.language ? { language: input.language } : {}),
  };
  try {
    await users().doc(uid).create(data);
  } catch (err) {
    if (isAlreadyExists(err))
      throw conflict('This account already has a profile.', 'PROFILE_EXISTS');
    throw err;
  }
  return { id: uid, ...data };
}

export async function getUserProfile(uid: string): Promise<WithId<UserProfile> | null> {
  const snap = await users().doc(uid).get();
  return snap.exists ? { id: snap.id, ...(snap.data() as UserProfile) } : null;
}

export async function updateUserProfile(
  uid: string,
  patch: Partial<Pick<UserProfile, 'name' | 'language'>>,
): Promise<WithId<UserProfile>> {
  await users().doc(uid).update(patch);
  const profile = await getUserProfile(uid);
  if (!profile) throw notFound('Profile not found.', 'PROFILE_NOT_FOUND');
  return profile;
}

// ---------------------------------------------------------------------------
// Medicines
// ---------------------------------------------------------------------------

export async function createMedicine(
  patientId: string,
  input: MedicineInput,
): Promise<WithId<Medicine>> {
  const data: Medicine = { userId: patientId, ...input };
  const ref = medicines().doc();
  await ref.set(data);
  return { id: ref.id, ...data };
}

export async function listMedicines(patientId: string): Promise<WithId<Medicine>[]> {
  const snap = await medicines().where('userId', '==', patientId).get();
  return snap.docs
    .map((doc) => ({ id: doc.id, ...(doc.data() as Medicine) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function updateMedicine(
  patientId: string,
  medicineId: string,
  patch: Partial<MedicineInput>,
): Promise<WithId<Medicine>> {
  const ref = medicines().doc(medicineId);
  return firestore().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.data() as Medicine | undefined;
    // A medicine that belongs to someone else looks exactly like one that does not exist.
    if (!snap.exists || !current || current.userId !== patientId) {
      throw notFound('Medicine not found.', 'MEDICINE_NOT_FOUND');
    }
    tx.update(ref, patch);
    return { id: ref.id, ...current, ...patch };
  });
}

/** Deletes the medicine only. Past dose logs stay so adherence history is not lost. */
export async function deleteMedicine(patientId: string, medicineId: string): Promise<void> {
  const ref = medicines().doc(medicineId);
  await firestore().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.data() as Medicine | undefined;
    if (!snap.exists || !current || current.userId !== patientId) {
      throw notFound('Medicine not found.', 'MEDICINE_NOT_FOUND');
    }
    tx.delete(ref);
  });
}

// ---------------------------------------------------------------------------
// Dose logs
// ---------------------------------------------------------------------------

/**
 * Saves (or updates) the log for one scheduled dose. The log id is derived from the medicine
 * and scheduled time, so retrying the same request, for example after being offline, never
 * creates duplicates. Medicine stock goes down by one unit when a dose becomes TAKEN and back
 * up if it is changed away from TAKEN.
 */
export async function logDose(patientId: string, input: DoseLogRequest): Promise<DoseLogResult> {
  const medRef = medicines().doc(input.medicineId);
  const logRef = doseLogs().doc(doseLogIdFor(input.medicineId, input.scheduledTime));

  return firestore().runTransaction(async (tx) => {
    const medSnap = await tx.get(medRef);
    const med = medSnap.data() as Medicine | undefined;
    if (!medSnap.exists || !med || med.userId !== patientId) {
      throw notFound('Medicine not found.', 'MEDICINE_NOT_FOUND');
    }
    const prevSnap = await tx.get(logRef);
    const prev = prevSnap.exists ? (prevSnap.data() as DoseLog) : undefined;

    const log: DoseLog = {
      userId: patientId,
      medicineId: input.medicineId,
      scheduledTime: input.scheduledTime,
      status: input.status,
      ...(input.status === 'TAKEN' ? { takenAt: input.takenAt ?? new Date().toISOString() } : {}),
    };

    const wasTaken = prev?.status === 'TAKEN';
    const isTaken = input.status === 'TAKEN';
    let stock = med.stock;
    if (!wasTaken && isTaken) stock = Math.max(0, stock - 1);
    else if (wasTaken && !isTaken) stock += 1;

    tx.set(logRef, log);
    if (stock !== med.stock) tx.update(medRef, { stock });
    return { log: { id: logRef.id, ...log }, stock };
  });
}

export interface DoseLogQuery {
  /** UTC ISO instant, inclusive. */
  from?: string;
  /** UTC ISO instant, inclusive. */
  to?: string;
  limit?: number;
}

/** Newest first. Needs the composite index in firestore.indexes.json when deployed. */
export async function listDoseLogs(
  patientId: string,
  query: DoseLogQuery = {},
): Promise<WithId<DoseLog>[]> {
  let q: Query = doseLogs().where('userId', '==', patientId);
  if (query.from) q = q.where('scheduledTime', '>=', query.from);
  if (query.to) q = q.where('scheduledTime', '<=', query.to);
  const snap = await q
    .orderBy('scheduledTime', 'desc')
    .limit(query.limit ?? 200)
    .get();
  return snap.docs.map((doc) => ({ id: doc.id, ...(doc.data() as DoseLog) }));
}

// ---------------------------------------------------------------------------
// Caregiver linking: invite code -> PENDING link -> patient approves -> APPROVED
// ---------------------------------------------------------------------------

const inviteTtlMs = () => Math.max(1, Number(process.env.INVITE_TTL_MINUTES ?? 10)) * 60_000;

/** Creates a 6-digit single-use code. Any earlier codes from this patient stop working. */
export async function createInvitation(patientId: string): Promise<InvitationResponse> {
  const old = await invites().where('patientId', '==', patientId).get();
  if (!old.empty) {
    const batch = firestore().batch();
    old.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
  }

  const now = Date.now();
  const invite: CaregiverInvite = {
    patientId,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + inviteTtlMs()).toISOString(),
  };

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    try {
      await invites().doc(code).create(invite);
      return { code, expiresAt: invite.expiresAt };
    } catch (err) {
      if (!isAlreadyExists(err)) throw err;
    }
  }
  throw new AppError(503, 'INVITE_BUSY', 'Could not create a code. Try again.');
}

export interface RedeemResult extends WithId<CaregiverLink> {
  patientName: string;
}

/** Caregiver enters the code. Creates a PENDING link; the patient must still approve it. */
export async function redeemInvitation(caregiverId: string, code: string): Promise<RedeemResult> {
  return firestore().runTransaction(async (tx) => {
    const invalid = () => notFound('That code is not valid or has expired.', 'INVITE_INVALID');
    const inviteRef = invites().doc(code);
    const inviteSnap = await tx.get(inviteRef);
    const invite = inviteSnap.data() as CaregiverInvite | undefined;
    if (
      !inviteSnap.exists ||
      !invite ||
      invite.usedAt ||
      Date.parse(invite.expiresAt) <= Date.now()
    ) {
      throw invalid();
    }

    const patientSnap = await tx.get(users().doc(invite.patientId));
    const patient = patientSnap.data() as UserProfile | undefined;
    if (!patient || patient.role !== 'patient') throw invalid();

    const linkRef = links().doc(linkIdFor(invite.patientId, caregiverId));
    const existing = (await tx.get(linkRef)).data() as CaregiverLink | undefined;
    if (existing?.status === 'APPROVED') {
      throw conflict('You are already linked to this patient.', 'ALREADY_LINKED');
    }

    const now = new Date().toISOString();
    const link: CaregiverLink = {
      patientId: invite.patientId,
      caregiverId,
      status: 'PENDING',
      createdAt: now,
    };
    tx.set(linkRef, link);
    tx.update(inviteRef, { usedAt: now, usedBy: caregiverId });
    return { id: linkRef.id, ...link, patientName: patient.name };
  });
}

/** The caller's links (REVOKED ones are hidden), newest first, with the other person's name. */
export async function listLinksForUser(uid: string, role: UserRole): Promise<LinkSummary[]> {
  const field = role === 'patient' ? 'patientId' : 'caregiverId';
  const snap = await links().where(field, '==', uid).get();
  const items = await Promise.all(
    snap.docs
      .map((doc) => ({ id: doc.id, ...(doc.data() as CaregiverLink) }))
      .filter((link) => link.status !== 'REVOKED')
      .map(async (link): Promise<LinkSummary> => {
        const other = await getUserProfile(role === 'patient' ? link.caregiverId : link.patientId);
        return { ...link, counterpartName: other?.name ?? 'Unknown' };
      }),
  );
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function approveLink(
  patientId: string,
  linkId: string,
): Promise<WithId<CaregiverLink>> {
  const linkRef = links().doc(linkId);
  return firestore().runTransaction(async (tx) => {
    const linkSnap = await tx.get(linkRef);
    const link = linkSnap.data() as CaregiverLink | undefined;
    if (!linkSnap.exists || !link || link.patientId !== patientId) {
      throw notFound('Request not found.', 'LINK_NOT_FOUND');
    }
    if (link.status !== 'PENDING') {
      throw conflict('Only waiting requests can be approved.', 'LINK_NOT_PENDING');
    }
    const caregiverRef = users().doc(link.caregiverId);
    const caregiver = (await tx.get(caregiverRef)).data() as UserProfile | undefined;

    tx.update(linkRef, { status: 'APPROVED' });
    // Convenience pointer for the UI only. Authorization always checks the link document.
    if (caregiver && !caregiver.linkedPatientId)
      tx.update(caregiverRef, { linkedPatientId: patientId });
    return { id: linkRef.id, ...link, status: 'APPROVED' };
  });
}

/** Either side of the link can end it. */
export async function revokeLink(actorUid: string, linkId: string): Promise<WithId<CaregiverLink>> {
  const linkRef = links().doc(linkId);
  return firestore().runTransaction(async (tx) => {
    const linkSnap = await tx.get(linkRef);
    const link = linkSnap.data() as CaregiverLink | undefined;
    if (
      !linkSnap.exists ||
      !link ||
      (link.patientId !== actorUid && link.caregiverId !== actorUid)
    ) {
      throw notFound('Link not found.', 'LINK_NOT_FOUND');
    }
    if (link.status === 'REVOKED') throw conflict('This link was already ended.', 'LINK_REVOKED');

    const caregiverRef = users().doc(link.caregiverId);
    const caregiver = (await tx.get(caregiverRef)).data() as UserProfile | undefined;

    tx.update(linkRef, { status: 'REVOKED' });
    if (caregiver?.linkedPatientId === link.patientId) {
      tx.update(caregiverRef, { linkedPatientId: FieldValue.delete() });
    }
    return { id: linkRef.id, ...link, status: 'REVOKED' };
  });
}

/**
 * Patient ids a caregiver may currently act for: only APPROVED links. Used to build the AI agent's
 * verified AuthContext. PENDING and REVOKED links never count.
 */
export async function listApprovedPatientIds(caregiverId: string): Promise<string[]> {
  const snap = await links().where('caregiverId', '==', caregiverId).get();
  return snap.docs
    .map((doc) => doc.data() as CaregiverLink)
    .filter((link) => link.status === 'APPROVED')
    .map((link) => link.patientId)
    .sort();
}

// ---------------------------------------------------------------------------
// Care plans (written only by the AI agent after a person approves a draft)
// ---------------------------------------------------------------------------

const carePlans = () => firestore().collection(COLLECTIONS.carePlans);

/** Firestore document ids may not contain "/". The agent's idempotency keys never do, but be safe. */
export const carePlanIdFor = (idempotencyKey: string): string =>
  idempotencyKey.replaceAll('/', '_');

export async function getCarePlan(planId: string): Promise<WithId<CarePlan> | null> {
  const snap = await carePlans().doc(planId).get();
  return snap.exists ? { id: snap.id, ...(snap.data() as CarePlan) } : null;
}

/**
 * Create-if-absent inside a transaction, so two concurrent approvals of the same draft can never
 * write twice. Returns the stored plan and whether this call created it.
 */
export async function saveCarePlanIfAbsent(
  planId: string,
  plan: CarePlan,
): Promise<{ created: boolean; plan: WithId<CarePlan> }> {
  const ref = carePlans().doc(planId);
  return firestore().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) return { created: false, plan: { id: ref.id, ...(snap.data() as CarePlan) } };
    tx.create(ref, plan);
    return { created: true, plan: { id: ref.id, ...plan } };
  });
}

// ---------------------------------------------------------------------------
// Authorization helper (Member 5: call this before reading ANY patient's data)
// ---------------------------------------------------------------------------

export interface Caller {
  uid: string;
  role: UserRole;
}

/**
 * Throws 403 unless `caller` may read `patientId`'s data: the patient themself, or a caregiver
 * with an APPROVED link. The patientId must never be trusted just because the client sent it.
 */
export async function authorizePatientAccess(
  caller: Caller,
  patientId: string,
): Promise<'self' | 'caregiver'> {
  if (caller.role === 'patient') {
    if (caller.uid === patientId) return 'self';
    throw forbidden('You can only see your own records.');
  }
  const snap = await links().doc(linkIdFor(patientId, caller.uid)).get();
  const link = snap.data() as CaregiverLink | undefined;
  if (link?.status === 'APPROVED') return 'caregiver';
  throw forbidden('You are not linked to this patient, or the patient has not approved you yet.');
}
