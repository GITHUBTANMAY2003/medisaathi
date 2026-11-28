/**
 * Core AI Engine — the single Gemini orchestrator (bounded function-calling loop).
 *
 * Flow per chat request:
 *   user text → model → (validated tool calls via toolExecutor)* → final text → safety guard →
 *   response built from SERVER state (actions come from the store, warnings from verified data) →
 *   validated against AgentChatResponseSchema.
 * If anything fails, proposals created during the turn are discarded.
 */
import type { AgentChatResponse, AgentRequestContext } from './agent.types';
import { type AgentActionService, toPublicAction } from './agentActionService';
import type { AgentContextService } from '../adapters/agentContextService';
import { localDateKey } from '../domain/time';
import { AgentError } from './errors';
import type { LlmClient, LlmMessage } from './geminiClient';
import { AgentChatResponseSchema } from './responseSchema';
import { SAFETY_WARNINGS, guardFinalText } from './safetyGuards';
import { buildSystemPrompt, wrapUserMessage } from './systemPrompt';
import { TOOL_DECLARATIONS } from './toolDefinitions';
import { createToolRunState, executeToolCall } from './toolExecutor';

export interface OrchestratorLimits {
  maxModelTurns: number;
  maxToolCalls: number;
  maxProposals: number;
  overallTimeoutMs: number;
}

export const DEFAULT_LIMITS: OrchestratorLimits = {
  maxModelTurns: 4,
  maxToolCalls: 6,
  maxProposals: 1,
  overallTimeoutMs: 45_000,
};

export interface OrchestratorDeps {
  llm: LlmClient;
  contextService: AgentContextService;
  actionService: AgentActionService;
  limits?: Partial<OrchestratorLimits>;
}

const PROPOSAL_REASON =
  'Reminder times are copied exactly from the saved prescription. Nothing changes until it is approved.';

export class AgentOrchestrator {
  private readonly deps: OrchestratorDeps;
  private readonly limits: OrchestratorLimits;

  constructor(deps: OrchestratorDeps) {
    this.deps = deps;
    this.limits = { ...DEFAULT_LIMITS, ...deps.limits };
  }

  async run(ctx: AgentRequestContext, userMessage: string): Promise<AgentChatResponse> {
    const state = createToolRunState();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new AgentError('LLM_TIMEOUT', 'overall chat timeout')), this.limits.overallTimeoutMs);

    try {
      const finalText = await this.loop(ctx, userMessage, state, controller.signal);
      const guarded = guardFinalText(finalText);
      const warnings = [...state.warnings];
      if (guarded.replacedBecause === 'UNSAFE') {
        warnings.push(SAFETY_WARNINGS.unsafeTextReplaced);
      }

      const actions = state.proposals.map(toPublicAction);
      const response: AgentChatResponse = {
        requestId: ctx.requestId,
        message: guarded.text,
        actions,
        warnings: [...new Set(warnings)],
        requiresApproval: actions.length > 0,
        ...(actions[0] ? { pendingActionId: actions[0].actionId, reason: PROPOSAL_REASON } : {}),
        toolsUsed: state.toolsUsed,
      };

      const validated = AgentChatResponseSchema.safeParse(response);
      if (!validated.success) {
        throw new AgentError('RESPONSE_INVALID', 'chat response failed schema validation');
      }
      return response;
    } catch (error) {
      await this.deps.actionService.discard(state.proposals.map((p) => p.actionId));
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  private async loop(
    ctx: AgentRequestContext,
    userMessage: string,
    state: ReturnType<typeof createToolRunState>,
    signal: AbortSignal,
  ): Promise<string> {
    const systemInstruction = buildSystemPrompt({
      role: ctx.auth.role,
      todayLocalDate: localDateKey(ctx.now, ctx.timeZone),
      timeZone: ctx.timeZone,
    });
    const messages: LlmMessage[] = [{ role: 'user', text: wrapUserMessage(userMessage) }];
    const toolDeps = { contextService: this.deps.contextService, actionService: this.deps.actionService };

    for (let turn = 0; turn < this.limits.maxModelTurns; turn += 1) {
      if (signal.aborted) {
        throw new AgentError('LLM_TIMEOUT', 'overall chat timeout');
      }
      const result = await this.deps.llm.generate({ systemInstruction, messages, tools: [...TOOL_DECLARATIONS], signal });

      if (result.blocked) {
        return '';
      }
      if (result.toolCalls.length === 0) {
        return result.text;
      }

      messages.push({
        role: 'model',
        text: result.text,
        toolCalls: result.toolCalls,
        ...(result.providerContent ? { providerContent: result.providerContent } : {}),
      });

      const results = [];
      for (const call of result.toolCalls) {
        const response = await executeToolCall(call, ctx, toolDeps, state, this.limits);
        results.push({ ...(call.id ? { id: call.id } : {}), name: call.name, response });
      }
      messages.push({ role: 'tool', results });
    }

    throw new AgentError('LLM_LOOP_LIMIT', 'model did not finish within the turn limit');
  }
}
