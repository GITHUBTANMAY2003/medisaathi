/**
 * FROZEN — changes need Member 1 + Member 4 approval.
 *
 * Shared data contracts from ANTIGRAVITY_TEAM_RULES.md, section 5. Every module imports
 * these types; renaming a field breaks other members' screens and services.
 */

export type UserRole =
  | "patient"
  | "caregiver";

export type DoseStatus =
  | "PENDING"
  | "TAKEN"
  | "MISSED"
  | "SKIPPED";

export interface UserProfile {
  id: string;
  name: string;
  age?: number;
  role: UserRole;
  language?: string;
}

export interface Medicine {
  id: string;
  userId: string;
  name: string;
  dosage: string;
  frequency: string;
  prescribedTimes: string[];
  stock?: number;
  refillThreshold?: number;
  instructions?: string;
  active: boolean;
}

export interface DoseLog {
  id: string;
  userId: string;
  medicineId: string;
  scheduledTime: string;
  status: DoseStatus;
  takenAt?: string;
}

export interface CaregiverLink {
  id: string;
  patientId: string;
  caregiverId: string;
  status: "PENDING" | "APPROVED" | "REVOKED";
}
