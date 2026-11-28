/**
 * Core AI Engine — shared tool contract.
 *
 * RULES FOR EVERY TOOL FILE (enforced by __tests__/architecture.test.ts):
 *  - Data comes ONLY from `deps.contextService` (adapters/agentContextService.ts).
 *  - No Firebase / Firestore imports, no mock fixture imports, no hardcoded patient ids.
 *  - Identity and patient come ONLY from the trusted AgentRequestContext, never from `args`.
 *  - Return a minimized payload for the model; free text from the database is untrusted data.
 */
import type { z } from 'zod';

import type { AgentContextService } from '../../adapters/agentContextService';
import type { AgentRequestContext, ChatSummary, AgentActionRecord } from '../agent.types';
import type { AgentActionService } from '../agentActionService';
import type { LlmToolDeclaration } from '../geminiClient';

export interface ToolDeps {
  contextService: AgentContextService;
  actionService: AgentActionService;
}

export interface ToolOutput {
  /** Sent back to the model as the function response (data, not instructions). */
  response: Record<string, unknown>;
  /** Shown to the user regardless of what the model writes. */
  warnings: string[];
  /** Server-computed numbers for the response `summary`. */
  summary?: ChatSummary;
  /** Number of records returned (for tool-activity metadata). */
  resultCount?: number;
  /** Set only by the proposal tool. */
  proposedAction?: AgentActionRecord;
  /** True when an identical open draft already existed and was returned instead of a new one. */
  proposalReused?: boolean;
}

export interface ToolDefinition<S extends z.ZodType = z.ZodType> {
  declaration: LlmToolDeclaration;
  kind: 'read' | 'proposal';
  argsSchema: S;
  run(args: z.infer<S>, ctx: AgentRequestContext, deps: ToolDeps): Promise<ToolOutput>;
}

export const defineTool = <S extends z.ZodType>(tool: ToolDefinition<S>): ToolDefinition<S> => tool;

export const NO_PARAMETERS = { type: 'object', properties: {} } as const;
