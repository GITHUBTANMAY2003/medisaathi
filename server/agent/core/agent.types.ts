/**
 * Core AI Engine — shared types.
 *
 * Canonical data shapes come from the FROZEN shared contract in src/types/index.ts (Member 4).
 * They are imported type-only, so nothing from the mobile app is loaded at runtime.
 * No Firebase, Firestore or React Native types may appear in this file.
 */
import type { DoseLog, DoseStatus, Medicine, UserProfile, UserRole } from '../../../src/types';

export type { DoseLog, DoseStatus, Medicine, UserProfile, UserRole };

// ─── Identity ────────────────────────────────────────────────────────────────

/** Verified identity of the caller. Produced only by an auth middleware, never by the client or Gemini. */
export interface AuthContext {
  userId: string;
  role: UserRole;
  /** Caregiver: patients with an APPROVED link. Patient: always empty. */
  linkedPatientIds: readonly string[];
  authSource: 'mock' | 'firebase';
}

/** Everything a tool or adapter call needs. Built by the controller from verified auth. */
export interface AgentRequestContext {
  auth: AuthContext;
  /** Already authorized for `auth` (see core/authorization.ts). */
  patientId: string;
  timeZone: string;
  now: Date;
  requestId: string;
}

// ─── Read models returned by the adapter ─────────────────────────────────────

export type AdherencePeriod = 'today' | 'last_7_days';

/**
 * UNCONFIRMED = the dose time has passed but nobody confirmed it. It is NOT proof of a missed dose.
 * RECORDED_MISSED = a log explicitly says MISSED.
 */
export type ScheduleEntryStatus = 'TAKEN' | 'SKIPPED' | 'RECORDED_MISSED' | 'UNCONFIRMED' | 'UPCOMING';

export interface ScheduleEntry {
  medicineId: string;
  medicineName: string;
  dosage: string;
  instructions?: string;
  /** Local "HH:MM" in the request time zone, copied from prescribedTimes. */
  localTime: string;
  /** ISO date-time of the scheduled dose. */
  scheduledTime: string;
  status: ScheduleEntryStatus;
  takenAt?: string;
}

export interface TodaySchedule {
  date: string; // YYYY-MM-DD in timeZone
  timeZone: string;
  entries: ScheduleEntry[];
}

export interface AdherenceCounts {
  taken: number;
  skipped: number;
  recordedMissed: number;
  unconfirmed: number;
  upcoming: number;
}

export interface AdherenceSummary {
  period: AdherencePeriod;
  timeZone: string;
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
  counts: AdherenceCounts;
  /** taken / (taken + skipped + recordedMissed + unconfirmed); null when nothing was due. */
  confirmedRate: number | null;
  perMedicine: Array<{ medicineId: string; medicineName: string; counts: AdherenceCounts }>;
}

/** UNKNOWN when stock is not recorded. No "days left" estimate: units per dose are not in the data. */
export type RefillState = 'OK' | 'LOW' | 'OUT' | 'UNKNOWN';

export interface RefillStatus {
  medicineId: string;
  medicineName: string;
  stock?: number;
  refillThreshold?: number;
  state: RefillState;
}

// ─── Reminder plans ──────────────────────────────────────────────────────────

export interface ReminderPlanItem {
  medicineId: string;
  medicineName: string;
  dosage: string;
  /** Copied exactly from Medicine.prescribedTimes. Never produced by the model. */
  times: string[];
  instructions?: string;
}

export interface ReminderPlan {
  patientId: string;
  timeZone: string;
  source: 'PRESCRIBED_TIMES';
  items: ReminderPlanItem[];
}

/** The only input to the single write path, executeApprovedReminderPlan(). */
export interface ApprovedReminderPlan {
  /** Also the idempotency key: executing the same actionId twice must not duplicate anything. */
  actionId: string;
  patientId: string;
  timeZone: string;
  approvedByUserId: string;
  approvedByRole: UserRole;
  items: Array<{ medicineId: string; times: string[] }>;
}

export interface ReminderPlanExecutionResult {
  planId: string;
  alreadyExecuted: boolean;
  /** True when someone other than the patient approved: the patient's device must sync the plan. */
  requiresPatientDeviceSync: boolean;
  /** The device schedules these with Member 6's scheduleMedicineReminder(). */
  reminders: Array<{ medicineId: string; medicineName: string; times: string[] }>;
}

// ─── Pending actions ─────────────────────────────────────────────────────────

export type PendingActionStatus =
  | 'PENDING_APPROVAL'
  | 'EXECUTING'
  | 'APPROVED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'EXECUTION_FAILED';

/** EXECUTING is internal; clients see PENDING_APPROVAL until execution finishes. */
export type PublicActionStatus = Exclude<PendingActionStatus, 'EXECUTING'>;

export type PendingActionType = 'CREATE_REMINDER_PLAN';

export interface ActionAuditEntry {
  event: 'PROPOSED' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'EXECUTION_FAILED';
  actorUserId: string;
  actorRole: UserRole | 'system';
  at: string;
}

export interface PendingAction {
  actionId: string;
  type: PendingActionType;
  /** Whose schedule changes. */
  patientId: string;
  /** Who proposed (patient or linked caregiver). */
  actorUserId: string;
  actorRole: UserRole;
  decidedByUserId?: string;
  decidedByRole?: UserRole;
  plan: ReminderPlan;
  /** Hash of the medicines the plan was built from; detects edits made before approval. */
  planFingerprint: string;
  status: PendingActionStatus;
  createdAt: string;
  expiresAt: string;
  decidedAt?: string;
  rejectionReason?: string;
  result?: ReminderPlanExecutionResult;
  audit: ActionAuditEntry[];
}

export interface PublicAgentAction {
  actionId: string;
  type: PendingActionType;
  description: string;
  status: PublicActionStatus;
  patientId: string;
  proposedBy: { userId: string; role: UserRole };
  decidedBy?: { userId: string; role: UserRole };
  createdAt: string;
  expiresAt: string;
  details: ReminderPlan;
}

// ─── HTTP response payloads ──────────────────────────────────────────────────

export interface AgentChatResponse {
  requestId: string;
  message: string;
  actions: PublicAgentAction[];
  warnings: string[];
  requiresApproval: boolean;
  pendingActionId?: string;
  reason?: string;
  toolsUsed: string[];
}

export interface ApproveActionResponse {
  requestId: string;
  action: PublicAgentAction;
  result: ReminderPlanExecutionResult;
}

export interface RejectActionResponse {
  requestId: string;
  action: PublicAgentAction;
}
