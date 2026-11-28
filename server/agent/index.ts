/**
 * Composition root of the AI agent module.
 *
 * Host app (Member 4's Express server, or dev/devServer.ts):
 *   app.use('/api/agent', createAgentModule().router);
 *
 * Every dependency can be injected (tests, or real implementations during integration).
 */
import type { RequestHandler, Router } from 'express';

import {
  type AgentContextService,
  createAgentContextService,
} from './adapters/agentContextService';
import { type AgentEnv, loadAgentEnv } from './config/env';
import { createAgentController } from './controllers/agentController';
import { AgentActionService } from './core/agentActionService';
import { AgentConfigError } from './core/errors';
import { type LlmClient, createGeminiLlmClient } from './core/geminiClient';
import { AgentOrchestrator, type OrchestratorLimits } from './core/orchestrator';
import { DemoLlmClient } from './core/scriptedLlmClient';
import type { ConversationStore } from './persistence/conversationStore';
import { InMemoryConversationStore } from './persistence/inMemoryConversationStore';
import type { AgentActionRepository } from './persistence/agentActionRepository';
import { InMemoryAgentActionRepository } from './persistence/inMemoryAgentActionRepository';
import { createAgentRouter } from './routes/agentRoutes';

export interface AgentModuleOptions {
  env?: AgentEnv;
  contextService?: AgentContextService;
  actionRepository?: AgentActionRepository;
  conversationStore?: ConversationStore;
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
  actionRepository: AgentActionRepository;
  conversationStore: ConversationStore;
}

export function createLlmClient(env: AgentEnv): LlmClient {
  if (env.AGENT_LLM_MODE === 'scripted') {
    if (env.NODE_ENV === 'production') {
      throw new AgentConfigError(
        'AGENT_LLM_MODE=scripted (offline demo model) is not allowed in production',
      );
    }
    return new DemoLlmClient();
  }
  return createGeminiLlmClient(env);
}

export function createAgentModule(options: AgentModuleOptions = {}): AgentModule {
  const env = options.env ?? loadAgentEnv();
  const contextService = options.contextService ?? createAgentContextService();
  const actionRepository = options.actionRepository ?? new InMemoryAgentActionRepository();
  const conversationStore = options.conversationStore ?? new InMemoryConversationStore();
  const llm = options.llm ?? createLlmClient(env);

  const actionService = new AgentActionService({
    repository: actionRepository,
    contextService,
    ttlMs: env.AGENT_ACTION_TTL_MS,
  });
  const orchestrator = new AgentOrchestrator({
    llm,
    contextService,
    actionService,
    conversationStore,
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

  return { router, env, llm, contextService, actionService, actionRepository, conversationStore };
}
