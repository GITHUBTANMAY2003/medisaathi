/**
 * HTTP layer — agent controller.
 *
 * Validates requests, takes identity ONLY from req.user (set by the auth middleware), builds the
 * request context, calls the engine and returns schema-validated responses. Errors go to the
 * central error handler. Identity in request bodies or model output is never trusted.
 */
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { z } from 'zod';

import '../http/expressAugmentation';
import type { AgentActionService } from '../core/agentActionService';
import { toPublicAction } from '../core/agentActionService';
import type { AuthContext } from '../core/agent.types';
import { resolvePatientId } from '../core/authorization';
import { AgentError } from '../core/errors';
import type { AgentOrchestrator } from '../core/orchestrator';
import {
  ActionParamsSchema,
  ApproveActionResponseSchema,
  ApproveRequestSchema,
  AuthContextSchema,
  ChatRequestSchema,
  RejectActionResponseSchema,
  RejectRequestSchema,
  toIssueDetails,
} from '../core/responseSchema';
import { requestIdOf } from '../http/httpErrors';

export interface AgentControllerDeps {
  orchestrator: AgentOrchestrator;
  actionService: AgentActionService;
  timeZone: string;
  clock?: () => Date;
}

export interface AgentController {
  chat: RequestHandler;
  approveAction: RequestHandler;
  rejectAction: RequestHandler;
}

function parseOrThrow<S extends z.ZodType>(schema: S, value: unknown): z.infer<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new AgentError(
      'VALIDATION_FAILED',
      'request validation failed',
      toIssueDetails(result.error),
    );
  }
  return result.data;
}

/** The verified identity. Re-validated so a buggy middleware can't inject a malformed identity. */
function requireAuth(req: Request): AuthContext {
  const parsed = AuthContextSchema.safeParse(req.user);
  if (!parsed.success) {
    throw new AgentError('UNAUTHENTICATED', 'req.user missing or malformed');
  }
  return parsed.data;
}

function validateResponse<S extends z.ZodType>(schema: S, body: unknown): z.infer<S> {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new AgentError('RESPONSE_INVALID', 'response failed schema validation');
  }
  return result.data;
}

const handle =
  (fn: (req: Request, res: Response) => Promise<void>): RequestHandler =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

export function createAgentController(deps: AgentControllerDeps): AgentController {
  const clock = deps.clock ?? (() => new Date());

  return {
    chat: handle(async (req, res) => {
      const auth = requireAuth(req);
      const body = parseOrThrow(ChatRequestSchema, req.body);
      const patientId = resolvePatientId(auth, body.patientId);
      const response = await deps.orchestrator.run(
        { auth, patientId, timeZone: deps.timeZone, now: clock(), requestId: requestIdOf(res) },
        body.message,
        body.conversationId ? { conversationId: body.conversationId } : {},
      );
      res.status(200).json(response); // already validated by the orchestrator
    }),

    approveAction: handle(async (req, res) => {
      const auth = requireAuth(req);
      const { actionId } = parseOrThrow(ActionParamsSchema, req.params);
      parseOrThrow(ApproveRequestSchema, req.body);
      const requestId = requestIdOf(res);
      const outcome = await deps.actionService.approve(
        { auth, timeZone: deps.timeZone, now: clock(), requestId },
        actionId,
      );
      res.status(200).json(
        validateResponse(ApproveActionResponseSchema, {
          requestId,
          action: toPublicAction(outcome.action),
          result: outcome.result,
        }),
      );
    }),

    rejectAction: handle(async (req, res) => {
      const auth = requireAuth(req);
      const { actionId } = parseOrThrow(ActionParamsSchema, req.params);
      const body = parseOrThrow(RejectRequestSchema, req.body);
      const requestId = requestIdOf(res);
      const action = await deps.actionService.reject(
        { auth, timeZone: deps.timeZone, now: clock(), requestId },
        actionId,
        body.reason,
      );
      res.status(200).json(
        validateResponse(RejectActionResponseSchema, {
          requestId,
          action: toPublicAction(action),
        }),
      );
    }),
  };
}
