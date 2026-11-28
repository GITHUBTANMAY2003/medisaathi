/**
 * Core AI Engine — typed errors.
 *
 * Every expected failure is an AgentError with a stable code. The HTTP layer maps codes to
 * status codes and safe, user-friendly messages (http/httpErrors.ts). Internal details never
 * leave the server.
 */

export const AGENT_ERROR_CODES = [
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'PATIENT_NOT_LINKED',
  'NO_LINKED_PATIENT',
  'PATIENT_SELECTION_REQUIRED',
  'NOT_FOUND',
  'ACTION_NOT_FOUND',
  'CONVERSATION_NOT_FOUND',
  'ACTION_ALREADY_DECIDED',
  'ACTION_IN_PROGRESS',
  'PLAN_STALE',
  'INVALID_MEDICINE_REFERENCE',
  'PAYLOAD_MODIFIED',
  'ACTION_STORE_UNAVAILABLE',
  'ACTION_EXPIRED',
  'PAYLOAD_TOO_LARGE',
  'TOO_MANY_PENDING_ACTIONS',
  'RATE_LIMITED',
  'LLM_NOT_CONFIGURED',
  'LLM_TIMEOUT',
  'LLM_UNAVAILABLE',
  'LLM_FAILED',
  'LLM_LOOP_LIMIT',
  'MOCK_AUTH_DISABLED',
  'DATA_SOURCE_UNAVAILABLE',
  'RESPONSE_INVALID',
  'INTERNAL_ERROR',
] as const;

export type AgentErrorCode = (typeof AGENT_ERROR_CODES)[number];

export interface AgentErrorDetail {
  path: string;
  issue: string;
}

export class AgentError extends Error {
  readonly code: AgentErrorCode;
  readonly details?: AgentErrorDetail[];

  constructor(code: AgentErrorCode, internalMessage?: string, details?: AgentErrorDetail[]) {
    super(internalMessage ?? code);
    this.name = 'AgentError';
    this.code = code;
    this.details = details;
  }
}

/** Thrown at startup when configuration is invalid or unsafe. Never reaches a client. */
export class AgentConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AgentConfigError';
  }
}

export function isAgentError(error: unknown): error is AgentError {
  return error instanceof AgentError;
}
