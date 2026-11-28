/**
 * Core AI Engine — strict tool allowlist.
 *
 * Only the tools listed here can ever run. Lookup is by exact own-property name (no prototype
 * keys such as "constructor" or "__proto__"). Model output is never evaluated as code.
 */
import { getAdherenceSummaryTool } from './tools/getAdherenceSummary';
import { getMyMedicinesTool } from './tools/getMyMedicines';
import { getRefillStatusTool } from './tools/getRefillStatus';
import { getTodayScheduleTool } from './tools/getTodaySchedule';
import { proposeReminderPlanTool } from './tools/proposeReminderPlan';
import type { ToolDefinition } from './tools/toolTypes';

export type { ToolDeps, ToolOutput } from './tools/toolTypes';

const ALL_TOOLS = [
  getMyMedicinesTool,
  getTodayScheduleTool,
  getAdherenceSummaryTool,
  getRefillStatusTool,
  proposeReminderPlanTool,
] as const;

export type ToolName = (typeof ALL_TOOLS)[number]['declaration']['name'];

const REGISTRY: ReadonlyMap<string, ToolDefinition> = new Map(
  ALL_TOOLS.map((tool) => [tool.declaration.name, tool as unknown as ToolDefinition]),
);

export function getRegisteredTool(name: unknown): ToolDefinition | undefined {
  return typeof name === 'string' ? REGISTRY.get(name) : undefined;
}

export function registeredTools(): ToolDefinition[] {
  return [...REGISTRY.values()];
}
