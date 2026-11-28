/**
 * Tool: propose_reminder_plan — PROPOSAL ONLY.
 * Creates a PENDING_APPROVAL record. It never activates reminders or writes patient data; execution
 * happens only via POST /api/agent/actions/:actionId/approve → executeApprovedReminderPlan().
 * The model picks medicine ids; times are copied from the saved prescription by the server.
 */
import { z } from 'zod';

import { MAX_MEDICINES_PER_PLAN } from '../agentActionService';
import { SAFETY_WARNINGS } from '../safetyGuards';
import { defineTool } from './toolTypes';

export const proposeReminderPlanTool = defineTool({
  kind: 'proposal',
  argsSchema: z.strictObject({
    medicineIds: z.array(z.string().trim().min(1).max(128)).min(1).max(MAX_MEDICINES_PER_PLAN),
  }),
  declaration: {
    name: 'propose_reminder_plan',
    description:
      'Create a DRAFT daily reminder plan for the given medicine ids, using their saved prescribed times. ' +
      'This does not activate reminders; the user must approve the draft first. You cannot choose or change times.',
    parametersJsonSchema: {
      type: 'object',
      properties: {
        medicineIds: {
          type: 'array',
          items: { type: 'string' },
          minItems: 1,
          maxItems: MAX_MEDICINES_PER_PLAN,
          description: 'Medicine ids exactly as returned by get_my_medicines.',
        },
      },
      required: ['medicineIds'],
    },
  },
  async run(args, ctx, deps) {
    const outcome = await deps.actionService.proposeReminderPlan(ctx, args.medicineIds);
    const exclusionWarnings = [
      ...(outcome.excluded.some((e) => e.reason === 'NO_PRESCRIBED_TIMES')
        ? [SAFETY_WARNINGS.missingTimes]
        : []),
      ...(outcome.excluded.some(
        (e) =>
          e.reason === 'MISSING_DOSAGE' ||
          e.reason === 'INVALID_PRESCRIBED_TIME' ||
          e.reason === 'RECORD_UNREADABLE',
      )
        ? [SAFETY_WARNINGS.incompleteRecord]
        : []),
    ];
    if (!outcome.ok) {
      return {
        response: { created: false, error: 'NO_VALID_MEDICINES', excluded: outcome.excluded },
        warnings: exclusionWarnings,
        resultCount: 0,
      };
    }
    return {
      response: {
        created: true,
        status: 'PENDING_APPROVAL',
        reusedExistingDraft: outcome.reused,
        note: 'Draft only. Nothing is active until the user approves it.',
        items: outcome.action.proposedPayload.items.map((i) => ({
          medicineName: i.medicineName,
          times: i.times,
        })),
        excluded: outcome.excluded,
      },
      warnings: [...exclusionWarnings, SAFETY_WARNINGS.draftDisclaimer],
      proposedAction: outcome.action,
      proposalReused: outcome.reused,
      resultCount: outcome.action.proposedPayload.items.length,
    };
  },
});
