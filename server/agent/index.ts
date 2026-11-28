/**
 * Composition root of the AI agent module.
 *
 * Host app (Member 4's Express server, or dev/devServer.ts):
 *   app.use('/api/agent', createAgentModule().router);
 *
 * Every dependency can be injected (tests, or real implementations during integration).
 */
import type { RequestHandler, Router } from 'express';

import { type AgentContextService, createAgentContextService } from './adapters/agentContextService';
import { type AgentEnv, loadAgentEnv } from './config/env';
import { createAgentController } from './controllers/agentController';
import { AgentActionService } from './core/agentActionService';
import { type LlmClient, createGeminiLlmClient } from './core/geminiClient';
import { AgentOrchestrator, type OrchestratorLimits } from './core/orchestrator';
import { DemoLlmClient } from './core/scriptedLlmClient';
import { InMemoryPendingActionStore } from './persistence/inMemoryPendingActionStore';
import type { PendingActionStore } from './persistence/pendingActionStore';
import { createAgentRouter } from './routes/agentRoutes';

export interface AgentModuleOptions {
  env?: AgentEnv;
  contextService?: AgentContextService;
  actionStore?: PendingActionStore;
  llm?: LlmClient;
  authMiddleware?: RequestHandler;
  clock?: () => Date;
  limits?: Partial<OrchestratorLimits>;
  log?: (line: string) => void;
}

export interface AgentModule {
  router: Router;
  env: AgentEnv;
  llm: LlmClient;
  contextService: AgentContextService;
  actionService: AgentActionService;
  actionStore: PendingActionStore;
}

export function createLlmClient(env: AgentEnv): LlmClient {
  return env.AGENT_LLM_MODE === 'scripted' ? new DemoLlmClient() : createGeminiLlmClient(env);
}

export function createAgentModule(options: AgentModuleOptions = {}): AgentModule {
  const env = options.env ?? loadAgentEnv();
  const contextService = options.contextService ?? createAgentContextService();
  const actionStore = options.actionStore ?? new InMemoryPendingActionStore();
  const llm = options.llm ?? createLlmClient(env);

  const actionService = new AgentActionService({ store: actionStore, contextService, ttlMs: env.AGENT_ACTION_TTL_MS });
  const orchestrator = new AgentOrchestrator({
    llm,
    contextService,
    actionService,
    ...(options.limits ? { limits: options.limits } : {}),
  });
  const controller = createAgentController({
    orchestrator,
    actionService,
    timeZone: env.AGENT_DEFAULT_TIMEZONE,
    ...(options.clock ? { clock: options.clock } : {}),
  });
  const router = createAgentRouter({
    controller,
    env,
    ...(options.authMiddleware ? { authMiddleware: options.authMiddleware } : {}),
    ...(options.log ? { log: options.log } : {}),
  });

  return { router, env, llm, contextService, actionService, actionStore };
}
