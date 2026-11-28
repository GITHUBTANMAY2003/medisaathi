/**
 * HTTP layer — INTEGRATION POINT 2 (authentication wiring).
 *
 * Routes (mounted by the host app at /api/agent):
 *   POST /chat
 *   POST /actions/:actionId/approve
 *   POST /actions/:actionId/reject
 *
 * Order: request id → auth (headers only) → JSON body (16 KB) → routes → 404 → error handler.
 * Auth runs before body parsing so unauthenticated callers always get 401.
 */
import express, { type RequestHandler, Router } from 'express';

import type { AgentEnv } from '../config/env';
import type { AgentController } from '../controllers/agentController';
import { createErrorHandler, notFoundHandler, requestIdMiddleware } from '../http/httpErrors';
// TODO(member-4-integration): Replace mockAgentAuth with Member 4's verified Firebase ID-token
// middleware followed by a mapper that sets req.user to an AuthContext (see INTEGRATION_NOTES.md).
import { createMockAgentAuth } from '../adapters/mockAgentAuth';

export interface AgentRouterDeps {
  controller: AgentController;
  env: Pick<AgentEnv, 'NODE_ENV' | 'AGENT_AUTH_MODE'>;
  /** Supply a real auth middleware here. When omitted, DEV-ONLY mock auth is used (fails closed in production). */
  authMiddleware?: RequestHandler;
  log?: (line: string) => void;
}

export function createAgentRouter(deps: AgentRouterDeps): Router {
  // TODO(member-4-integration): Replace with real service import (Member 4 auth middleware).
  const auth = deps.authMiddleware ?? createMockAgentAuth({ env: deps.env, ...(deps.log ? { warn: deps.log } : {}) });

  const router = Router();
  router.use(requestIdMiddleware);
  router.use(auth);
  router.use(express.json({ limit: '16kb', strict: true }));

  router.post('/chat', deps.controller.chat);
  router.post('/actions/:actionId/approve', deps.controller.approveAction);
  router.post('/actions/:actionId/reject', deps.controller.rejectAction);

  router.use(notFoundHandler);
  router.use(createErrorHandler(deps.log));
  return router;
}
