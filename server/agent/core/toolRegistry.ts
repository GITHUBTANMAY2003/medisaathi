/**
 * Core AI Engine — tool allowlist. Only tools registered here can ever run.
 *
 * Each handler reads data ONLY through AgentContextService, returns a minimized payload for the
 * model (no user ids, no names of people), and emits server-generated warnings the model cannot
 * suppress. propose_reminder_plan is the only non-read tool and it creates a PENDING_APPROVAL
 * record only — it never activates reminders or writes patient data.
 */
import type { z } from 'zod';

import type { AgentContextService } from '../adapters/agentContextService';
import type { AgentRequestContext, PendingAction } from './agent.types';
import type { AgentActionService } from './agentActionService';
import { SAFETY_WARNINGS } from './safetyGuards';
import { TOOL_ARG_SCHEMAS, type ToolName } from './toolDefinitions';

export interface ToolDeps {
  contextService: AgentContextService;
  actionService: AgentActionService;
}

export interface ToolOutput {
  /** Sent back to the model as the function response. */
  response: Record<string, unknown>;
  /** Shown to the user regardless of what the model writes. */
  warnings: string[];
  /** Set only by propose_reminder_plan. */
  proposedAction?: PendingAction;
}

export interface RegisteredTool<N extends ToolName = ToolName> {
  name: N;
  kind: 'read' | 'proposal';
  argsSchema: (typeof TOOL_ARG_SCHEMAS)[N];
  run(args: z.infer<(typeof TOOL_ARG_SCHEMAS)[N]>, ctx: AgentRequestContext, deps: ToolDeps): Promise<ToolOutput>;
}

const tools: { [N in ToolName]: RegisteredTool<N> } = {
  get_my_medicines: {
    name: 'get_my_medicines',
    kind: 'read',
    argsSchema: TOOL_ARG_SCHEMAS.get_my_medicines,
    async run(_args, ctx, deps) {
      const medicines = await deps.contextService.getMyMedicines(ctx);
      return {
        response: {
          count: medicines.length,
          medicines: medicines.map((m) => ({
            medicineId: m.id,
            name: m.name,
            dosage: m.dosage,
            frequency: m.frequency,
            prescribedTimes: m.prescribedTimes,
            ...(m.instructions ? { instructions: m.instructions } : {}),
          })),
        },
        warnings: medicines.length === 0 ? [SAFETY_WARNINGS.noMedicines] : [],
      };
    },
  },

  get_today_schedule: {
    name: 'get_today_schedule',
    kind: 'read',
    argsSchema: TOOL_ARG_SCHEMAS.get_today_schedule,
    async run(_args, ctx, deps) {
      const schedule = await deps.contextService.getTodaySchedule(ctx);
      const unconfirmed = schedule.entries.filter((e) => e.status === 'UNCONFIRMED').length;
      return {
        response: {
          date: schedule.date,
          timeZone: schedule.timeZone,
          doses: schedule.entries.map((e) => ({
            medicineId: e.medicineId,
            medicineName: e.medicineName,
            dosage: e.dosage,
            time: e.localTime,
            status: e.status,
            ...(e.instructions ? { instructions: e.instructions } : {}),
          })),
        },
        warnings: unconfirmed > 0 ? [SAFETY_WARNINGS.unconfirmed(unconfirmed)] : [],
      };
    },
  },

  get_adherence_summary: {
    name: 'get_adherence_summary',
    kind: 'read',
    argsSchema: TOOL_ARG_SCHEMAS.get_adherence_summary,
    async run(args, ctx, deps) {
      const summary = await deps.contextService.getAdherenceSummary(ctx, args.period);
      return {
        response: { ...summary },
        warnings: summary.counts.unconfirmed > 0 ? [SAFETY_WARNINGS.unconfirmed(summary.counts.unconfirmed)] : [],
      };
    },
  },

  get_refill_status: {
    name: 'get_refill_status',
    kind: 'read',
    argsSchema: TOOL_ARG_SCHEMAS.get_refill_status,
    async run(_args, ctx, deps) {
      const items = await deps.contextService.getRefillStatus(ctx);
      const warnings = items.flatMap((i) =>
        i.state === 'OUT'
          ? [SAFETY_WARNINGS.outOfStock(i.medicineName)]
          : i.state === 'LOW'
            ? [SAFETY_WARNINGS.lowStock(i.medicineName, i.stock ?? 0)]
            : [],
      );
      return { response: { items }, warnings };
    },
  },

  propose_reminder_plan: {
    name: 'propose_reminder_plan',
    kind: 'proposal',
    argsSchema: TOOL_ARG_SCHEMAS.propose_reminder_plan,
    async run(args, ctx, deps) {
      const outcome = await deps.actionService.proposeReminderPlan(ctx, args.medicineIds);
      const exclusionWarnings = outcome.excluded
        .filter((e) => e.reason === 'NO_PRESCRIBED_TIMES')
        .map(() => SAFETY_WARNINGS.missingTimes);
      if (!outcome.ok) {
        return {
          response: { created: false, error: 'NO_VALID_MEDICINES', excluded: outcome.excluded },
          warnings: exclusionWarnings,
        };
      }
      return {
        response: {
          created: true,
          status: 'PENDING_APPROVAL',
          note: 'Draft only. Nothing is active until the user approves it.',
          items: outcome.action.plan.items.map((i) => ({ medicineName: i.medicineName, times: i.times })),
          excluded: outcome.excluded,
        },
        warnings: [...exclusionWarnings, SAFETY_WARNINGS.draftDisclaimer],
        proposedAction: outcome.action,
      };
    },
  },
};

export function getRegisteredTool(name: string): RegisteredTool | undefined {
  return Object.hasOwn(tools, name) ? (tools[name as ToolName] as unknown as RegisteredTool) : undefined;
}
