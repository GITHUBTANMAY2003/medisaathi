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
  PublicAgentAction,
  RejectActionResponse,
} from './agent.types';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const ID = z.string().trim().min(1).max(128);
const ROLE = z.enum(['patient', 'caregiver']);
const ISO = z.iso.datetime({ offset: true });

// ─── Requests ────────────────────────────────────────────────────────────────

export const ChatRequestSchema = z.strictObject({
  message: z
    .string()
    .trim()
    .min(1, 'message must not be empty')
    .max(1000, 'message is too long (max 1000)'),
  /** Optional: which patient to talk about. Always checked against the verified identity. */
  patientId: ID.optional(),
  /** Optional: continue an earlier conversation (from a previous response). */
  conversationId: z.uuid('conversationId must be a UUID').optional(),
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

export const ACTION_STATUSES = [
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'EXPIRED',
  'COMPLETED',
  'FAILED',
] as const;

export const PublicAgentActionSchema = z.strictObject({
  actionId: z.uuid(),
  actionType: z.literal('CREATE_REMINDER_PLAN'),
  type: z.literal('CREATE_REMINDER_PLAN'),
  description: z.string().min(1),
  reviewLines: z.array(z.string().min(1)).min(1),
  disclaimer: z.string().min(1),
  status: z.enum(ACTION_STATUSES),
  patientId: ID,
  proposedBy: ActorSchema,
  decidedBy: ActorSchema.optional(),
  createdAt: ISO,
  expiresAt: ISO,
  approvedAt: ISO.optional(),
  executedAt: ISO.optional(),
  proposedPayload: ReminderPlanSchema,
}) satisfies z.ZodType<PublicAgentAction>;

const COUNT = z.number().int().min(0);
const AdherenceCountsSchema = z.strictObject({
  taken: COUNT,
  skipped: COUNT,
  recordedMissed: COUNT,
  unconfirmed: COUNT,
  upcoming: COUNT,
});
const DATE_KEY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const ChatSummarySchema = z.strictObject({
  today: z
    .strictObject({
      date: DATE_KEY,
      timeZone: z.string().min(1),
      totals: z.strictObject({
        TAKEN: COUNT,
        SKIPPED: COUNT,
        RECORDED_MISSED: COUNT,
        UNCONFIRMED: COUNT,
        UPCOMING: COUNT,
      }),
    })
    .optional(),
  adherence: z
    .strictObject({
      period: z.enum(['today', 'last_7_days']),
      fromDate: DATE_KEY,
      toDate: DATE_KEY,
      counts: AdherenceCountsSchema,
      statusTotals: z.strictObject({ TAKEN: COUNT, PENDING: COUNT, MISSED: COUNT, SKIPPED: COUNT }),
      confirmedRate: z.number().min(0).max(1).nullable(),
    })
    .optional(),
  refill: z
    .strictObject({
      needsAttention: z.array(
        z.strictObject({
          medicineName: z.string().min(1),
          state: z.enum(['OK', 'LOW', 'OUT', 'UNKNOWN', 'THRESHOLD_NOT_SET']),
          stock: COUNT.optional(),
          refillThreshold: COUNT.optional(),
        }),
      ),
    })
    .optional(),
});

export const ToolActivitySchema = z.strictObject({
  modelRounds: COUNT,
  toolCalls: COUNT,
  calls: z.array(
    z.strictObject({
      tool: z.string().min(1),
      outcome: z.enum([
        'OK',
        'UNKNOWN_TOOL',
        'INVALID_ARGUMENTS',
        'BUDGET_EXHAUSTED',
        'PROPOSAL_LIMIT_REACHED',
        'TOOL_ERROR',
      ]),
      resultCount: COUNT.optional(),
    }),
  ),
});

export const AgentChatResponseSchema = z
  .strictObject({
    requestId: z.string().min(1),
    conversationId: z.uuid(),
    message: z.string().min(1).max(4000),
    summary: ChatSummarySchema.optional(),
    pendingAction: PublicAgentActionSchema.optional(),
    actions: z.array(PublicAgentActionSchema).max(1),
    warnings: z.array(z.string().min(1)),
    requiresApproval: z.boolean(),
    pendingActionId: z.uuid().optional(),
    reason: z.string().optional(),
    toolsUsed: z.array(z.string()),
    toolActivity: ToolActivitySchema,
  })
  .refine((r) => r.requiresApproval === (r.pendingAction?.status === 'PENDING_APPROVAL'), {
    message: 'requiresApproval must match pendingAction',
  })
  .refine(
    (r) =>
      r.actions.length === (r.pendingAction ? 1 : 0) &&
      r.pendingActionId === r.pendingAction?.actionId,
    {
      message: 'actions / pendingActionId must mirror pendingAction',
    },
  ) satisfies z.ZodType<AgentChatResponse>;

const ExecutionResultSchema = z.strictObject({
  planId: z.string().min(1),
  alreadyExecuted: z.boolean(),
  requiresPatientDeviceSync: z.boolean(),
  reminders: z.array(
    z.strictObject({
      medicineId: ID,
      medicineName: z.string(),
      times: z.array(z.string().regex(HHMM)),
    }),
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
