/**
 * HTTP layer — central error handling and the error code → status table.
 *
 * Every error response has the shape { error: { code, message, requestId, details? } }.
 * Messages are fixed, plain-language strings. Internal exception text, stack traces, SDK errors,
 * tokens and medical data are never sent to the client and never logged.
 */
import { randomUUID } from 'node:crypto';

import type { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from 'express';

import { type AgentErrorCode, isAgentError } from '../core/errors';
import type { ErrorResponse } from '../core/responseSchema';

export const ERROR_TABLE: Record<AgentErrorCode, { status: number; message: string }> = {
  VALIDATION_FAILED: {
    status: 400,
    message: 'The request is not valid. Please check it and try again.',
  },
  PATIENT_SELECTION_REQUIRED: { status: 400, message: 'Please choose which patient you mean.' },
  UNAUTHENTICATED: { status: 401, message: 'Please sign in again.' },
  PATIENT_NOT_LINKED: { status: 403, message: 'You do not have access to this patient.' },
  NO_LINKED_PATIENT: { status: 403, message: 'No patient has approved your caregiver access yet.' },
  NOT_FOUND: { status: 404, message: 'This address does not exist.' },
  ACTION_NOT_FOUND: { status: 404, message: 'This request could not be found.' },
  CONVERSATION_NOT_FOUND: {
    status: 404,
    message: 'This conversation has ended. Please start a new one.',
  },
  ACTION_ALREADY_DECIDED: {
    status: 409,
    message: 'This request was already approved or rejected.',
  },
  ACTION_IN_PROGRESS: {
    status: 409,
    message: 'This request is already being processed. Please wait a moment.',
  },
  PLAN_STALE: {
    status: 409,
    message: 'The medicines changed since this draft was made. Please ask for a new draft.',
  },
  INVALID_MEDICINE_REFERENCE: {
    status: 409,
    message: 'A medicine in this draft is no longer in the saved list. Please ask for a new draft.',
  },
  PAYLOAD_MODIFIED: {
    status: 409,
    message: 'This draft could not be verified, so it was not used. Please ask for a new draft.',
  },
  ACTION_STORE_UNAVAILABLE: {
    status: 503,
    message: 'Drafts cannot be processed right now. Please try again shortly.',
  },
  ACTION_EXPIRED: { status: 410, message: 'This draft has expired. Please ask for a new one.' },
  PAYLOAD_TOO_LARGE: { status: 413, message: 'The message is too long.' },
  RATE_LIMITED: { status: 429, message: 'Too many requests. Please wait a moment and try again.' },
  TOO_MANY_PENDING_ACTIONS: {
    status: 429,
    message: 'Please approve or reject your open drafts first.',
  },
  INTERNAL_ERROR: { status: 500, message: 'Something went wrong. Please try again.' },
  RESPONSE_INVALID: { status: 500, message: 'Something went wrong. Please try again.' },
  LLM_FAILED: {
    status: 502,
    message: 'The assistant could not answer right now. Please try again.',
  },
  LLM_LOOP_LIMIT: {
    status: 502,
    message: 'The assistant could not finish that request. Please try a simpler question.',
  },
  LLM_NOT_CONFIGURED: { status: 503, message: 'The assistant is not available right now.' },
  LLM_UNAVAILABLE: {
    status: 503,
    message: 'The assistant is busy right now. Please try again shortly.',
  },
  MOCK_AUTH_DISABLED: { status: 503, message: 'The service is not available right now.' },
  DATA_SOURCE_UNAVAILABLE: {
    status: 503,
    message: 'Medicine information is not available right now. Please try again.',
  },
  LLM_TIMEOUT: { status: 504, message: 'The assistant took too long to answer. Please try again.' },
};

/** Assigns an X-Request-Id to every request (res.locals.requestId). */
export const requestIdMiddleware: RequestHandler = (_req, res, next) => {
  const requestId = randomUUID();
  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
};

export function requestIdOf(res: Response): string {
  return typeof res.locals.requestId === 'string' ? res.locals.requestId : 'unknown';
}

export function sendError(
  res: Response,
  code: AgentErrorCode,
  details?: ErrorResponse['error']['details'],
): void {
  const entry = ERROR_TABLE[code];
  const body: ErrorResponse = {
    error: {
      code,
      message: entry.message,
      requestId: requestIdOf(res),
      ...(details?.length ? { details } : {}),
    },
  };
  res.status(entry.status).json(body);
}

export const notFoundHandler: RequestHandler = (_req: Request, res: Response) => {
  sendError(res, 'NOT_FOUND');
};

interface BodyParserError {
  type?: string;
  status?: number;
}

export function createErrorHandler(
  log: (line: string) => void = console.error,
): ErrorRequestHandler {
  return (error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    const requestId = requestIdOf(res);

    if (isAgentError(error)) {
      if (ERROR_TABLE[error.code].status >= 500) {
        log(`[agent] ${requestId} ${error.code}`);
      }
      sendError(res, error.code, error.details);
      return;
    }

    const parserError = error as BodyParserError;
    if (parserError?.type === 'entity.too.large') {
      sendError(res, 'PAYLOAD_TOO_LARGE');
      return;
    }
    if (
      parserError?.type === 'entity.parse.failed' ||
      parserError?.type === 'encoding.unsupported'
    ) {
      sendError(res, 'VALIDATION_FAILED', [{ path: '(body)', issue: 'Body must be valid JSON' }]);
      return;
    }

    // Unexpected: log only the error class name, never its message (it may contain data).
    log(
      `[agent] ${requestId} INTERNAL_ERROR ${error instanceof Error ? error.name : typeof error}`,
    );
    sendError(res, 'INTERNAL_ERROR');
  };
}
