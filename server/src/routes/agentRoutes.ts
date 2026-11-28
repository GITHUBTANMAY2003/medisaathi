import type { Router } from 'express';

import { type AgentModule, type AgentModuleOptions, createAgentModule } from '../../agent/index';
import { createAgentAuthMiddleware } from '../agentIntegration/agentAuth';
import { FirestoreAgentContextService } from '../agentIntegration/firestoreAgentContextService';

/**
 * Member 5's AI agent (server/agent), wired to the real backend:
 *  - auth:  Firebase ID token -> requireProfile -> AuthContext (src/agentIntegration/agentAuth.ts)
 *  - data:  firestoreService reads + the single carePlans write (src/agentIntegration/firestoreAgentContextService.ts)
 *  - LLM:   Gemini from GEMINI_API_KEY / GEMINI_MODEL in server/.env (AGENT_LLM_MODE=scripted for an offline demo)
 *
 * Routes (mounted by app.ts at /api/agent, and at /agent for older clients):
 *   POST /chat
 *   POST /actions/:actionId/approve
 *   POST /actions/:actionId/reject
 *
 * Mock auth is never used here: a real authMiddleware is always passed in.
 * Action drafts and conversations are kept in memory (one server process); see INTEGRATION.md.
 */
export function createBackendAgentModule(overrides: AgentModuleOptions = {}): AgentModule {
  return createAgentModule({
    authMiddleware: createAgentAuthMiddleware(),
    contextService: new FirestoreAgentContextService(),
    ...overrides,
  });
}

export function createAgentRouter(overrides: AgentModuleOptions = {}): Router {
  return createBackendAgentModule(overrides).router;
}
