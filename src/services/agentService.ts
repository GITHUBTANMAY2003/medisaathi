/**
 * AI assistant. Owner: Member 5.
 * Calls the backend (POST /api/agent/chat, /api/agent/actions/:id/approve|reject) with the Firebase
 * ID token. The Gemini key never goes in the app. Contract: server/agent/INTEGRATION_NOTES.md §3.
 */
import { ApiError, apiRequest } from './api';

export type AgentActionStatus =
  'PENDING_APPROVAL' | 'APPROVED' | 'COMPLETED' | 'FAILED' | 'REJECTED' | 'EXPIRED';

export interface AgentAction {
  actionId: string;
  type: string;
  actionType?: string;
  description: string;
  reviewLines?: string[];
  disclaimer?: string;
  status: AgentActionStatus;
  patientId?: string;
  createdAt?: string;
  expiresAt?: string;
}

export interface AgentSummary {
  today?: {
    date: string;
    totals: Partial<
      Record<'TAKEN' | 'SKIPPED' | 'RECORDED_MISSED' | 'UNCONFIRMED' | 'UPCOMING', number>
    >;
  };
  adherence?: {
    period: string;
    fromDate?: string;
    toDate?: string;
    counts?: Partial<
      Record<'taken' | 'skipped' | 'recordedMissed' | 'unconfirmed' | 'upcoming', number>
    >;
    confirmedRate?: number | null;
  };
  refill?: {
    needsAttention?: {
      medicineName: string;
      state: string;
      stock?: number;
      refillThreshold?: number;
    }[];
  };
}

/** Response shape from the handbook (Member 5, section F) plus the extra fields the server sends. */
export interface AgentResponse {
  requestId?: string;
  conversationId?: string;
  message: string;
  actions: AgentAction[];
  pendingAction?: AgentAction | null;
  reason?: string;
  warnings: string[];
  requiresApproval: boolean;
  toolsUsed?: string[];
  summary?: AgentSummary;
}

export interface ApproveResult {
  action: AgentAction;
  result?: {
    planId: string;
    alreadyExecuted: boolean;
    requiresPatientDeviceSync: boolean;
    reminders: { medicineId: string; medicineName: string; times: string[] }[];
  };
}

export type ChatOptions = { conversationId?: string; patientId?: string; signal?: AbortSignal };

/**
 * Sends the user's message to the AI agent.
 * Proposed changes come back as actions with status PENDING_APPROVAL; nothing is saved yet.
 */
export async function sendAgentMessage(
  message: string,
  options: ChatOptions = {},
): Promise<AgentResponse> {
  const body: Record<string, string> = { message: message.trim().slice(0, 1000) };
  if (options.conversationId) body.conversationId = options.conversationId;
  if (options.patientId) body.patientId = options.patientId;
  try {
    const res = await apiRequest<AgentResponse>('/api/agent/chat', {
      method: 'POST',
      body,
      ...(options.signal ? { signal: options.signal } : {}),
    });
    return { ...res, actions: res.actions ?? [], warnings: res.warnings ?? [] };
  } catch (err) {
    // The conversation expired (30 min) or the server restarted: start a new one.
    if (
      err instanceof ApiError &&
      err.code === 'CONVERSATION_NOT_FOUND' &&
      options.conversationId
    ) {
      return sendAgentMessage(message, { ...options, conversationId: undefined });
    }
    throw err;
  }
}

/** Approves one proposed action. The backend re-checks the user and the action first. */
export async function approveAgentAction(actionId: string): Promise<ApproveResult> {
  return apiRequest<ApproveResult>(`/api/agent/actions/${encodeURIComponent(actionId)}/approve`, {
    method: 'POST',
    body: {},
  });
}

/** Rejects one proposed action. Nothing is executed. */
export async function rejectAgentAction(actionId: string, reason?: string): Promise<ApproveResult> {
  return apiRequest<ApproveResult>(`/api/agent/actions/${encodeURIComponent(actionId)}/reject`, {
    method: 'POST',
    body: reason ? { reason: reason.slice(0, 200) } : {},
  });
}

/** Friendly text for agent error codes (INTEGRATION_NOTES §3.5). */
export function agentErrorText(err: unknown): string {
  if (!(err instanceof ApiError)) return err instanceof Error ? err.message : String(err);
  switch (err.code) {
    case 'LLM_NOT_CONFIGURED':
      return 'The AI is not configured on the server (GEMINI_API_KEY / GEMINI_MODEL in server/.env).';
    case 'LLM_TIMEOUT':
      return 'The assistant took too long to answer. Please try again.';
    case 'RATE_LIMITED':
      return 'Too many messages in a minute. Please wait a moment and try again.';
    case 'PLAN_STALE':
    case 'INVALID_MEDICINE_REFERENCE':
    case 'ACTION_EXPIRED':
      return 'This draft is out of date. Please ask the assistant for a new one.';
    case 'NO_LINKED_PATIENT':
      return 'Link a patient first, then ask the assistant about them.';
    default:
      return err.message;
  }
}
