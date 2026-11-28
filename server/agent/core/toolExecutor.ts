/**
 * Core AI Engine — executes ONE model tool call safely.
 *
 * Rejects, in order:
 *  1. missing/invalid trusted context or a patient outside the caller's scope (aborts the request);
 *  2. calls beyond the per-request budget;
 *  3. tool names not in the allowlist;
 *  4. arguments that fail the tool's strict zod schema (including non-object args);
 *  5. a second proposal in the same request.
 * Problems the model can correct come back to it as `{ error }`. Data-source and authorization
 * failures abort the request. Arguments are never logged or returned to the client.
 */
import type {
  AgentRequestContext,
  ChatSummary,
  AgentActionRecord,
  ToolActivity,
  ToolCallOutcome,
} from './agent.types';
import { assertCanActForPatient } from './authorization';
import { AgentError, isAgentError } from './errors';
import type { LlmToolCall } from './geminiClient';
import { AuthContextSchema } from './responseSchema';
import { SAFETY_WARNINGS } from './safetyGuards';
import { type ToolDeps, getRegisteredTool } from './toolRegistry';
import { isValidTimeZone } from '../domain/time';

export interface ToolBudget {
  maxToolCalls: number;
  maxProposals: number;
}

export interface ToolRunState {
  toolCalls: number;
  proposals: AgentActionRecord[];
  /** Drafts newly created in this request (discarded if the request fails). */
  createdActionIds: string[];
  toolsUsed: string[];
  warnings: string[];
  summary: ChatSummary;
  activity: ToolActivity['calls'];
}

export const createToolRunState = (): ToolRunState => ({
  toolCalls: 0,
  proposals: [],
  createdActionIds: [],
  toolsUsed: [],
  warnings: [],
  summary: {},
  activity: [],
});

/** Security/limit failures abort the request; anything else is reported to the model as unavailable data. */
const FATAL_CODES = new Set(['PATIENT_NOT_LINKED', 'TOO_MANY_PENDING_ACTIONS', 'UNAUTHENTICATED']);

/** Throws unless ctx is a complete, server-built context whose patient is in the caller's scope. */
export function assertTrustedContext(
  ctx: AgentRequestContext | undefined,
): asserts ctx is AgentRequestContext {
  const valid =
    ctx !== undefined &&
    AuthContextSchema.safeParse(ctx.auth).success &&
    typeof ctx.patientId === 'string' &&
    ctx.patientId.length > 0 &&
    typeof ctx.timeZone === 'string' &&
    isValidTimeZone(ctx.timeZone) &&
    ctx.now instanceof Date &&
    !Number.isNaN(ctx.now.getTime());
  if (!valid) {
    throw new AgentError('UNAUTHENTICATED', 'tool executed without a trusted context');
  }
  assertCanActForPatient(ctx.auth, ctx.patientId);
}

function record(
  state: ToolRunState,
  tool: string,
  outcome: ToolCallOutcome,
  resultCount?: number,
): void {
  state.activity.push({ tool, outcome, ...(resultCount !== undefined ? { resultCount } : {}) });
}

export async function executeToolCall(
  call: LlmToolCall,
  ctx: AgentRequestContext | undefined,
  deps: ToolDeps,
  state: ToolRunState,
  budget: ToolBudget,
): Promise<Record<string, unknown>> {
  assertTrustedContext(ctx);

  const tool = getRegisteredTool(call.name);
  const label = tool ? tool.declaration.name : 'unknown_tool'; // never echo model-invented names

  if (state.toolCalls >= budget.maxToolCalls) {
    record(state, label, 'BUDGET_EXHAUSTED');
    return {
      error: 'TOOL_BUDGET_EXHAUSTED',
      message: 'No more tool calls are allowed. Answer with what you have.',
    };
  }
  state.toolCalls += 1;

  if (!tool) {
    record(state, label, 'UNKNOWN_TOOL');
    return {
      error: 'UNKNOWN_TOOL',
      message: 'That tool does not exist. Use only the declared tools.',
    };
  }

  const parsed = tool.argsSchema.safeParse(call.args ?? {});
  if (!parsed.success) {
    record(state, label, 'INVALID_ARGUMENTS');
    return {
      error: 'INVALID_ARGUMENTS',
      issues: parsed.error.issues
        .slice(0, 5)
        .map((i) => `${i.path.join('.') || '(args)'}: ${i.message}`),
    };
  }

  if (tool.kind === 'proposal' && state.proposals.length >= budget.maxProposals) {
    record(state, label, 'PROPOSAL_LIMIT_REACHED');
    return {
      error: 'PROPOSAL_LIMIT_REACHED',
      message: 'A draft was already created in this turn.',
    };
  }

  try {
    const output = await tool.run(parsed.data, ctx, deps);
    if (!state.toolsUsed.includes(label)) {
      state.toolsUsed.push(label);
    }
    state.warnings.push(...output.warnings);
    if (output.summary) {
      Object.assign(state.summary, output.summary);
    }
    if (output.proposedAction) {
      state.proposals.push(output.proposedAction);
      if (!output.proposalReused) {
        state.createdActionIds.push(output.proposedAction.actionId);
      }
    }
    record(state, label, 'OK', output.resultCount);
    return output.response;
  } catch (error) {
    if (isAgentError(error) && !FATAL_CODES.has(error.code)) {
      record(state, label, 'TOOL_ERROR');
      state.warnings.push(SAFETY_WARNINGS.dataUnavailable);
      return {
        error: 'TOOL_FAILED',
        message: 'This information could not be read. Tell the user it is unavailable.',
      };
    }
    throw error;
  }
}
