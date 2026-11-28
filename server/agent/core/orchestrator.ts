/**
 * Core AI Engine — the single Gemini orchestrator (bounded function-calling loop).
 *
 *  1. Receive the (already zod-validated) user request.
 *  2. Re-check the trusted context (identity + patient scope come from AuthContext only).
 *  3. Load the conversation, if continuing one (owner + patient must match).
 *  4. Preflight through the adapter: confirms access and gives the model minimal context.
 *  5. Send conversation + allowlisted function declarations to Gemini.
 *  6-9. For each returned function call: validate name and args, execute via the registry,
 *       return the result to Gemini as data. Several calls per round are supported.
 *  10. Repeat within limits (rounds, total calls, one proposal, one malformed-reply retry). One overall
 *      deadline bounds Gemini calls AND adapter calls (preflight and tools).
 *  11. Guard the final text, build the response from SERVER state, validate it with zod.
 *  12. Return it to the controller. On any failure, drafts created during the turn are discarded.
 */
import { randomUUID } from 'node:crypto';

import type { AgentContextService } from '../adapters/agentContextService';
import type { ConversationStore } from '../persistence/conversationStore';
import { localDateKey } from '../domain/time';
import type { AgentChatResponse, AgentRequestContext, ConversationRecord } from './agent.types';
import { type AgentActionService, toPublicAction } from './agentActionService';
import { raceAbort } from './async';
import { AgentError } from './errors';
import type { LlmClient, LlmMessage, LlmToolResult } from './geminiClient';
import { AgentChatResponseSchema } from './responseSchema';
import { SAFETY_WARNINGS, guardFinalText, warningsForUserMessage } from './safetyGuards';
import { buildSystemPrompt, wrapUserMessage } from './systemPrompt';
import { TOOL_DECLARATIONS } from './toolDefinitions';
import {
  type ToolRunState,
  assertTrustedContext,
  createToolRunState,
  executeToolCall,
} from './toolExecutor';

export interface OrchestratorLimits {
  maxModelTurns: number;
  maxToolCalls: number;
  maxProposals: number;
  maxMalformedRetries: number;
  overallTimeoutMs: number;
  conversationTtlMs: number;
  maxConversationTurns: number;
}

export const DEFAULT_LIMITS: OrchestratorLimits = {
  maxModelTurns: 4,
  maxToolCalls: 6,
  maxProposals: 1,
  maxMalformedRetries: 1,
  overallTimeoutMs: 45_000,
  conversationTtlMs: 30 * 60 * 1000,
  maxConversationTurns: 12, // 6 user/assistant exchanges
};

export interface OrchestratorDeps {
  llm: LlmClient;
  contextService: AgentContextService;
  actionService: AgentActionService;
  conversationStore: ConversationStore;
  limits?: Partial<OrchestratorLimits>;
}

export interface RunOptions {
  conversationId?: string;
}

const PROPOSAL_REASON =
  'Reminder times are copied exactly from the saved prescription. Nothing changes until it is approved.';

const MALFORMED_NOTICE =
  '[server notice] Your previous reply could not be processed. Call only the declared functions with a JSON object ' +
  'of arguments, or answer the user in plain text.';

export class AgentOrchestrator {
  private readonly deps: OrchestratorDeps;
  private readonly limits: OrchestratorLimits;

  constructor(deps: OrchestratorDeps) {
    this.deps = deps;
    this.limits = { ...DEFAULT_LIMITS, ...deps.limits };
  }

  async run(
    ctx: AgentRequestContext,
    userMessage: string,
    options: RunOptions = {},
  ): Promise<AgentChatResponse> {
    assertTrustedContext(ctx);
    const conversation = await this.loadConversation(ctx, options.conversationId);

    const state = createToolRunState();
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(new AgentError('LLM_TIMEOUT', 'overall chat timeout')),
      this.limits.overallTimeoutMs,
    );

    try {
      // Preflight through the adapter: enforces scope early and tells the model only a count.
      const activeMedicineCount = (
        await raceAbort(this.deps.contextService.getMyMedicines(ctx), controller.signal)
      ).length;
      if (activeMedicineCount === 0) {
        state.warnings.push(SAFETY_WARNINGS.noMedicines);
      }

      const { text, rounds } = await this.loop(
        ctx,
        userMessage,
        conversation,
        activeMedicineCount,
        state,
        controller.signal,
      );
      const guarded = guardFinalText(text);

      const warnings = [...warningsForUserMessage(userMessage), ...state.warnings];
      if (guarded.replacedBecause === 'UNSAFE') {
        warnings.push(SAFETY_WARNINGS.unsafeTextReplaced);
      }

      const pending = state.proposals[0] ? toPublicAction(state.proposals[0]) : undefined;
      const response: AgentChatResponse = {
        requestId: ctx.requestId,
        conversationId: conversation?.conversationId ?? randomUUID(),
        message: guarded.text,
        ...(Object.keys(state.summary).length > 0 ? { summary: state.summary } : {}),
        ...(pending
          ? { pendingAction: pending, pendingActionId: pending.actionId, reason: PROPOSAL_REASON }
          : {}),
        actions: pending ? [pending] : [],
        warnings: [...new Set(warnings)],
        requiresApproval: pending !== undefined,
        toolsUsed: state.toolsUsed,
        toolActivity: { modelRounds: rounds, toolCalls: state.toolCalls, calls: state.activity },
      };

      if (!AgentChatResponseSchema.safeParse(response).success) {
        throw new AgentError('RESPONSE_INVALID', 'chat response failed schema validation');
      }

      await this.saveConversation(
        ctx,
        response.conversationId,
        conversation,
        userMessage,
        response.message,
      );
      return response;
    } catch (error) {
      await this.deps.actionService.discard(state.createdActionIds);
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  // ─── Loop ──────────────────────────────────────────────────────────────────

  private async loop(
    ctx: AgentRequestContext,
    userMessage: string,
    conversation: ConversationRecord | null,
    activeMedicineCount: number,
    state: ToolRunState,
    signal: AbortSignal,
  ): Promise<{ text: string; rounds: number }> {
    const systemInstruction = buildSystemPrompt({
      role: ctx.auth.role,
      todayLocalDate: localDateKey(ctx.now, ctx.timeZone),
      timeZone: ctx.timeZone,
      activeMedicineCount,
    });
    const messages: LlmMessage[] = [
      ...historyMessages(conversation),
      { role: 'user', text: wrapUserMessage(userMessage) },
    ];
    const toolDeps = {
      contextService: this.deps.contextService,
      actionService: this.deps.actionService,
    };
    let malformedRetries = 0;

    for (let round = 1; round <= this.limits.maxModelTurns; round += 1) {
      if (signal.aborted) {
        throw new AgentError('LLM_TIMEOUT', 'overall chat timeout');
      }
      const turn = await this.deps.llm.generate({
        systemInstruction,
        messages,
        tools: [...TOOL_DECLARATIONS],
        signal,
      });

      if (turn.blocked) {
        return { text: '', rounds: round };
      }
      if (turn.malformed) {
        if (malformedRetries >= this.limits.maxMalformedRetries) {
          throw new AgentError('LLM_FAILED', 'model returned malformed replies');
        }
        malformedRetries += 1;
        messages.push({ role: 'user', text: MALFORMED_NOTICE });
        continue;
      }
      if (turn.toolCalls.length === 0) {
        return { text: turn.text, rounds: round };
      }

      messages.push({
        role: 'model',
        text: turn.text,
        toolCalls: turn.toolCalls,
        ...(turn.providerContent ? { providerContent: turn.providerContent } : {}),
      });
      const results: LlmToolResult[] = [];
      for (const call of turn.toolCalls) {
        // The overall deadline also bounds adapter calls made by tools.
        const response = await raceAbort(
          executeToolCall(call, ctx, toolDeps, state, this.limits),
          signal,
        );
        results.push({ ...(call.id ? { id: call.id } : {}), name: call.name, response });
      }
      messages.push({ role: 'tool', results });
    }

    throw new AgentError('LLM_LOOP_LIMIT', 'model did not finish within the round limit');
  }

  // ─── Conversation memory ───────────────────────────────────────────────────

  private async loadConversation(
    ctx: AgentRequestContext,
    conversationId?: string,
  ): Promise<ConversationRecord | null> {
    if (!conversationId) {
      return null;
    }
    const record = await this.deps.conversationStore.get(conversationId);
    const usable =
      record !== null &&
      record.ownerUserId === ctx.auth.userId &&
      record.patientId === ctx.patientId &&
      new Date(record.expiresAt).getTime() > ctx.now.getTime();
    if (!usable) {
      // Same answer for "missing", "expired" and "someone else's", so ids cannot be probed.
      throw new AgentError('CONVERSATION_NOT_FOUND');
    }
    return record;
  }

  private async saveConversation(
    ctx: AgentRequestContext,
    conversationId: string,
    existing: ConversationRecord | null,
    userMessage: string,
    assistantMessage: string,
  ): Promise<void> {
    const at = ctx.now.toISOString();
    const turns = [
      ...(existing?.turns ?? []),
      { role: 'user' as const, text: userMessage, at },
      { role: 'assistant' as const, text: assistantMessage, at },
    ].slice(-this.limits.maxConversationTurns);
    await this.deps.conversationStore.save({
      conversationId,
      ownerUserId: ctx.auth.userId,
      patientId: ctx.patientId,
      turns,
      updatedAt: at,
      expiresAt: new Date(ctx.now.getTime() + this.limits.conversationTtlMs).toISOString(),
    });
  }
}

function historyMessages(conversation: ConversationRecord | null): LlmMessage[] {
  return (conversation?.turns ?? []).map((turn): LlmMessage =>
    turn.role === 'user'
      ? { role: 'user', text: wrapUserMessage(turn.text) }
      : { role: 'model', text: turn.text, toolCalls: [] },
  );
}
