/**
 * Shared data model for MediSaathi.
 *
 * Imported by the mobile app (`@/types/medisaathi`) and by the Express backend
 * (relative path). Keep this file free of React Native and Node imports.
 * Collection names and id helpers live here so every member uses the same ones.
 * Do not rename collections after integration starts.
 */

export const COLLECTIONS = {
  users: 'users',
  medicines: 'medicines',
  doseLogs: 'doseLogs',
  caregiverLinks: 'caregiverLinks',
  carePlans: 'carePlans',
  /** Added by Member 4: short-lived single-use caregiver invitation codes. Backend only. */
  caregiverInvites: 'caregiverInvites',
} as const;

export type WithId<T> = T & { id: string };

// ---------- users ----------

export const USER_ROLES = ['patient', 'caregiver'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export interface UserProfile {
  name: string;
  role: UserRole;
  language?: string;
  /** Convenience pointer for a caregiver's most recent approved patient. Never use it for authorization. */
  linkedPatientId?: string;
}

// ---------- medicines ----------

export interface Medicine {
  /** The patient who owns this medicine (always the authenticated patient, set by the server). */
  userId: string;
  name: string;
  dosage: string;
  frequency: string;
  /** 24-hour local times, "HH:mm", for example ["08:00", "20:00"]. */
  prescribedTimes: string[];
  /** Units left (tablets, or ml for liquids). Reduced automatically when a dose is logged as TAKEN. */
  stock: number;
  /** Optional: warn when stock falls to this number or below. */
  refillThreshold?: number;
  instructions?: string;
}

// ---------- dose logs ----------

// TODO(team): confirm these values with whoever owns the dose UI. Spec only says `DoseStatus`.
export const DOSE_STATUSES = ['PENDING', 'TAKEN', 'MISSED', 'SKIPPED', 'SNOOZED'] as const;
export type DoseStatus = (typeof DOSE_STATUSES)[number];

export interface DoseLog {
  userId: string;
  medicineId: string;
  /** UTC ISO 8601, normalised by the server (for example "2026-11-28T14:30:00.000Z"). */
  scheduledTime: string;
  status: DoseStatus;
  takenAt?: string;
}

// ---------- caregiver links ----------

export const LINK_STATUSES = ['PENDING', 'APPROVED', 'REVOKED'] as const;
export type CaregiverLinkStatus = (typeof LINK_STATUSES)[number];

export interface CaregiverLink {
  patientId: string;
  caregiverId: string;
  status: CaregiverLinkStatus;
  createdAt: string;
}

export interface CaregiverInvite {
  patientId: string;
  createdAt: string;
  expiresAt: string;
  usedAt?: string;
  usedBy?: string;
}

// ---------- care plans (shape owned by Member 5, the AI agent) ----------

export interface CarePlan {
  userId: string;
  createdAt: string;
  [key: string]: unknown;
}

// ---------- deterministic document ids ----------
// One link per (patient, caregiver) pair, and one dose log per (medicine, scheduled time).
// Firestore security rules depend on the link id format.

export const linkIdFor = (patientId: string, caregiverId: string): string =>
  `${patientId}_${caregiverId}`;

export const doseLogIdFor = (medicineId: string, scheduledTimeIso: string): string =>
  `${medicineId}_${scheduledTimeIso}`;

// ---------- API request and response shapes ----------

export interface RegisterRequest {
  name: string;
  role: UserRole;
  language?: string;
}

export type MedicineInput = Omit<Medicine, 'userId'>;

export interface DoseLogRequest {
  medicineId: string;
  scheduledTime: string;
  status: DoseStatus;
  takenAt?: string;
}

export interface DoseLogResult {
  log: WithId<DoseLog>;
  /** Medicine stock after this change. */
  stock: number;
}

export interface InvitationResponse {
  code: string;
  expiresAt: string;
}

export interface LinkSummary extends WithId<CaregiverLink> {
  /** Name of the other person in the link, for display. */
  counterpartName: string;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}
