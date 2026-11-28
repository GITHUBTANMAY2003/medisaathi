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
export type ScheduleEntryStatus =
  'TAKEN' | 'SKIPPED' | 'RECORDED_MISSED' | 'UNCONFIRMED' | 'UPCOMING';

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
  /**
   * The same doses grouped by the recorded DoseStatus names.
   * PENDING = unconfirmed + upcoming (not confirmed either way); MISSED = only explicitly recorded misses.
   */
  statusTotals: StatusTotals;
  /** taken / (taken + skipped + recordedMissed + unconfirmed); null when nothing was due. */
  confirmedRate: number | null;
  perMedicine: Array<{ medicineId: string; medicineName: string; counts: AdherenceCounts }>;
}

export interface StatusTotals {
  TAKEN: number;
  PENDING: number;
  MISSED: number;
  SKIPPED: number;
}

/**
 * UNKNOWN when stock is not recorded; THRESHOLD_NOT_SET when stock is recorded but no refill
 * threshold is configured (we never invent one). No "days left" estimate: units per dose are not in the data.
 */
export type RefillState = 'OK' | 'LOW' | 'OUT' | 'UNKNOWN' | 'THRESHOLD_NOT_SET';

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

/** The only input to the single write path, AgentContextService.executeApprovedReminderPlan(). */
export interface ApprovedReminderPlan {
  actionId: string;
  /** Executing twice with the same key must not create anything twice. */
  idempotencyKey: string;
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

// ─── Agent actions ───────────────────────────────────────────────────────────

/**
 * PENDING_APPROVAL → APPROVED (approved, execution in progress) → COMPLETED | FAILED
 * PENDING_APPROVAL → REJECTED | EXPIRED
 * FAILED may be approved again (same idempotencyKey). REJECTED, EXPIRED and COMPLETED never execute.
 */
export type AgentActionStatus =
  'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'COMPLETED' | 'FAILED';

export type AgentActionType = 'CREATE_REMINDER_PLAN';

export interface ActionAuditEntry {
  event: 'PROPOSED' | 'APPROVED' | 'COMPLETED' | 'FAILED' | 'REJECTED' | 'EXPIRED';
  actorUserId: string;
  actorRole: UserRole | 'system';
  at: string;
}

export interface AgentActionRecord {
  actionId: string;
  actionType: AgentActionType;
  /** Who proposed (patient or linked caregiver). */
  actorUserId: string;
  actorRole: UserRole;
  /** Whose schedule changes. */
  patientId: string;
  /** Immutable after creation; protected by proposedPayloadHash. */
  proposedPayload: ReminderPlan;
  /** sha256 of the canonical proposedPayload. A mismatch at approval means the record was modified. */
  proposedPayloadHash: string;
  /** sha256 of the medicine fields the plan was built from. A mismatch means the prescription changed. */
  medicineFingerprint: string;
  idempotencyKey: string;
  status: AgentActionStatus;
  createdAt: string;
  expiresAt: string;
  approvedAt?: string;
  approvedByUserId?: string;
  approvedByRole?: UserRole;
  executedAt?: string;
  rejectedAt?: string;
  rejectedByUserId?: string;
  rejectedByRole?: UserRole;
  rejectionReason?: string;
  failureCode?: string;
  result?: ReminderPlanExecutionResult;
  audit: ActionAuditEntry[];
}

export interface PublicAgentAction {
  actionId: string;
  actionType: AgentActionType;
  /** Same as actionType (handbook AgentResponse field name). */
  type: AgentActionType;
  /** One-line summary. */
  description: string;
  /** One plain-language line per medicine, for the approval card. */
  reviewLines: string[];
  disclaimer: string;
  status: AgentActionStatus;
  patientId: string;
  proposedBy: { userId: string; role: UserRole };
  decidedBy?: { userId: string; role: UserRole };
  createdAt: string;
  expiresAt: string;
  approvedAt?: string;
  executedAt?: string;
  proposedPayload: ReminderPlan;
}

// ─── HTTP response payloads ──────────────────────────────────────────────────

/** Server-computed numbers the app can render directly (never taken from model text). */
export interface ChatSummary {
  today?: {
    date: string;
    timeZone: string;
    totals: Record<ScheduleEntryStatus, number>;
  };
  adherence?: {
    period: AdherencePeriod;
    fromDate: string;
    toDate: string;
    counts: AdherenceCounts;
    statusTotals: StatusTotals;
    confirmedRate: number | null;
  };
  refill?: {
    needsAttention: Array<{
      medicineName: string;
      state: RefillState;
      stock?: number;
      refillThreshold?: number;
    }>;
  };
}

export type ToolCallOutcome =
  | 'OK'
  | 'UNKNOWN_TOOL'
  | 'INVALID_ARGUMENTS'
  | 'BUDGET_EXHAUSTED'
  | 'PROPOSAL_LIMIT_REACHED'
  | 'TOOL_ERROR';

/** What the agent did, without arguments or results. */
export interface ToolActivity {
  modelRounds: number;
  toolCalls: number;
  calls: Array<{ tool: string; outcome: ToolCallOutcome; resultCount?: number }>;
}

export interface AgentChatResponse {
  requestId: string;
  /** Pass back on the next chat request to continue the same conversation. */
  conversationId: string;
  message: string;
  summary?: ChatSummary;
  /** The draft awaiting approval, when one was created in this turn. */
  pendingAction?: PublicAgentAction;
  /** Same as [pendingAction] (kept for the handbook's AgentResponse shape). */
  actions: PublicAgentAction[];
  warnings: string[];
  requiresApproval: boolean;
  pendingActionId?: string;
  reason?: string;
  toolsUsed: string[];
  toolActivity: ToolActivity;
}

// ─── Conversations ───────────────────────────────────────────────────────────

export interface ConversationTurn {
  role: 'user' | 'assistant';
  text: string;
  at: string;
}

export interface ConversationRecord {
  conversationId: string;
  ownerUserId: string;
  patientId: string;
  turns: ConversationTurn[];
  updatedAt: string;
  expiresAt: string;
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
