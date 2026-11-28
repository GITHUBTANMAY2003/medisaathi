/**
 * Core AI Engine — executes ONE model tool call safely.
 *
 *  1. Allowlist: unknown tool names are never executed.
 *  2. Arguments are validated with the tool's strict zod schema.
 *  3. Budgets: total tool calls and proposals per request are bounded.
 *  4. The patient comes from the server-built AgentRequestContext, never from the model.
 * Problems the model can fix are returned to it as `{ error }`; data-source and authorization
 * failures abort the whole request.
 */
import type { AgentRequestContext, PendingAction } from './agent.types';
import { isAgentError } from './errors';
import type { LlmToolCall } from './geminiClient';
import { getRegisteredTool, type ToolDeps } from './toolRegistry';

export interface ToolBudget {
  maxToolCalls: number;
  maxProposals: number;
}

export interface ToolRunState {
  toolCalls: number;
  proposals: PendingAction[];
  toolsUsed: string[];
  warnings: string[];
}

export const createToolRunState = (): ToolRunState => ({ toolCalls: 0, proposals: [], toolsUsed: [], warnings: [] });

const FATAL_CODES = new Set(['PATIENT_NOT_LINKED', 'DATA_SOURCE_UNAVAILABLE', 'TOO_MANY_PENDING_ACTIONS']);

export async function executeToolCall(
  call: LlmToolCall,
  ctx: AgentRequestContext,
  deps: ToolDeps,
  state: ToolRunState,
  budget: ToolBudget,
): Promise<Record<string, unknown>> {
  if (state.toolCalls >= budget.maxToolCalls) {
    return { error: 'TOOL_BUDGET_EXHAUSTED', message: 'No more tool calls are allowed. Answer with what you have.' };
  }
  state.toolCalls += 1;

  const tool = getRegisteredTool(call.name);
  if (!tool) {
    return { error: 'UNKNOWN_TOOL', message: 'That tool does not exist.' };
  }

  const parsed = tool.argsSchema.safeParse(call.args ?? {});
  if (!parsed.success) {
    return {
      error: 'INVALID_ARGUMENTS',
      issues: parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.') || '(args)'}: ${i.message}`),
    };
  }

  if (tool.kind === 'proposal' && state.proposals.length >= budget.maxProposals) {
    return { error: 'PROPOSAL_LIMIT_REACHED', message: 'A draft was already created in this conversation turn.' };
  }

  try {
    const output = await tool.run(parsed.data as never, ctx, deps);
    if (!state.toolsUsed.includes(tool.name)) {
      state.toolsUsed.push(tool.name);
    }
    state.warnings.push(...output.warnings);
    if (output.proposedAction) {
      state.proposals.push(output.proposedAction);
    }
    return output.response;
  } catch (error) {
    if (isAgentError(error) && !FATAL_CODES.has(error.code)) {
      return { error: error.code };
    }
    throw error;
  }
}
