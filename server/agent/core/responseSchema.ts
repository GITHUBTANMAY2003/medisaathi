/**
 * Core AI Engine — zod schemas for every HTTP request and response.
 *
 * Requests are strict (unknown fields are rejected). Responses are validated before they are
 * sent, so a bug can never leak an unexpected field (or a malformed reply) to the app.
 */
import { z } from 'zod';

import type {
  AgentChatResponse,
  ApproveActionResponse,
  AuthContext,
  RejectActionResponse,
} from './agent.types';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const ID = z.string().trim().min(1).max(128);
const ROLE = z.enum(['patient', 'caregiver']);
const ISO = z.iso.datetime({ offset: true });

// ─── Requests ────────────────────────────────────────────────────────────────

export const ChatRequestSchema = z.strictObject({
  message: z.string().trim().min(1, 'message must not be empty').max(1000, 'message is too long (max 1000)'),
  /** Optional: which patient to talk about. Always checked against the verified identity. */
  patientId: ID.optional(),
});
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export const ActionParamsSchema = z.strictObject({
  actionId: z.uuid('actionId must be a UUID'),
});

/** Approve takes no body fields. A missing body is treated as {}. */
export const ApproveRequestSchema = z.preprocess((v) => v ?? {}, z.strictObject({}));

export const RejectRequestSchema = z.preprocess(
  (v) => v ?? {},
  z.strictObject({
    reason: z.string().trim().max(200, 'reason is too long (max 200)').optional(),
  }),
);

// ─── Identity ────────────────────────────────────────────────────────────────

export const AuthContextSchema = z.strictObject({
  userId: ID,
  role: ROLE,
  linkedPatientIds: z.array(ID).readonly(),
  authSource: z.enum(['mock', 'firebase']),
}) satisfies z.ZodType<AuthContext>;

// ─── Responses ───────────────────────────────────────────────────────────────

const ReminderPlanSchema = z.strictObject({
  patientId: ID,
  timeZone: z.string().min(1),
  source: z.literal('PRESCRIBED_TIMES'),
  items: z
    .array(
      z.strictObject({
        medicineId: ID,
        medicineName: z.string().min(1),
        dosage: z.string(),
        times: z.array(z.string().regex(HHMM)).min(1),
        instructions: z.string().optional(),
      }),
    )
    .min(1),
});

const ActorSchema = z.strictObject({ userId: ID, role: ROLE });

export const PublicAgentActionSchema = z.strictObject({
  actionId: z.uuid(),
  type: z.literal('CREATE_REMINDER_PLAN'),
  description: z.string().min(1),
  status: z.enum(['PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'EXPIRED', 'EXECUTION_FAILED']),
  patientId: ID,
  proposedBy: ActorSchema,
  decidedBy: ActorSchema.optional(),
  createdAt: ISO,
  expiresAt: ISO,
  details: ReminderPlanSchema,
});

export const AgentChatResponseSchema = z.strictObject({
  requestId: z.string().min(1),
  message: z.string().min(1).max(4000),
  actions: z.array(PublicAgentActionSchema).max(1),
  warnings: z.array(z.string().min(1)),
  requiresApproval: z.boolean(),
  pendingActionId: z.uuid().optional(),
  reason: z.string().optional(),
  toolsUsed: z.array(z.string()),
}).refine((r) => r.requiresApproval === r.actions.some((a) => a.status === 'PENDING_APPROVAL'), {
  message: 'requiresApproval must match the pending actions',
}) satisfies z.ZodType<AgentChatResponse>;

const ExecutionResultSchema = z.strictObject({
  planId: z.string().min(1),
  alreadyExecuted: z.boolean(),
  requiresPatientDeviceSync: z.boolean(),
  reminders: z.array(
    z.strictObject({ medicineId: ID, medicineName: z.string(), times: z.array(z.string().regex(HHMM)) }),
  ),
});

export const ApproveActionResponseSchema = z.strictObject({
  requestId: z.string().min(1),
  action: PublicAgentActionSchema,
  result: ExecutionResultSchema,
}) satisfies z.ZodType<ApproveActionResponse>;

export const RejectActionResponseSchema = z.strictObject({
  requestId: z.string().min(1),
  action: PublicAgentActionSchema,
}) satisfies z.ZodType<RejectActionResponse>;

export const ErrorResponseSchema = z.strictObject({
  error: z.strictObject({
    code: z.string().min(1),
    message: z.string().min(1),
    requestId: z.string().min(1),
    details: z.array(z.strictObject({ path: z.string(), issue: z.string() })).optional(),
  }),
});
export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;

/** Turns zod issues into safe details (paths and messages only — never the submitted values). */
export function toIssueDetails(error: z.ZodError): Array<{ path: string; issue: string }> {
  return error.issues.slice(0, 10).map((issue) => ({
    path: issue.path.map(String).join('.') || '(body)',
    issue: issue.message,
  }));
}
