/** Tool: get_adherence_summary — deterministic counts computed in TypeScript, never by the model. */
import { z } from 'zod';

import { SAFETY_WARNINGS } from '../safetyGuards';
import { TEXT_LIMITS, forModel } from '../untrustedText';
import { defineTool } from './toolTypes';

export const getAdherenceSummaryTool = defineTool({
  kind: 'read',
  argsSchema: z.strictObject({ period: z.enum(['today', 'last_7_days']) }),
  declaration: {
    name: 'get_adherence_summary',
    description:
      'Read dose adherence for today or the last 7 days. statusTotals uses the recorded statuses TAKEN, PENDING, ' +
      'MISSED, SKIPPED. PENDING means not confirmed either way and must not be described as missed.',
    parametersJsonSchema: {
      type: 'object',
      properties: {
        period: {
          type: 'string',
          enum: ['today', 'last_7_days'],
          description: 'Time window to summarize.',
        },
      },
      required: ['period'],
    },
  },
  async run(args, ctx, deps) {
    const s = await deps.contextService.getAdherenceSummary(ctx, args.period);
    return {
      response: {
        period: s.period,
        fromDate: s.fromDate,
        toDate: s.toDate,
        timeZone: s.timeZone,
        statusTotals: s.statusTotals,
        detail: s.counts,
        confirmedRate: s.confirmedRate,
        perMedicine: s.perMedicine.map((m) => ({
          medicineName: forModel(m.medicineName, TEXT_LIMITS.name),
          counts: m.counts,
        })),
      },
      warnings: s.counts.unconfirmed > 0 ? [SAFETY_WARNINGS.unconfirmed(s.counts.unconfirmed)] : [],
      summary: {
        adherence: {
          period: s.period,
          fromDate: s.fromDate,
          toDate: s.toDate,
          counts: s.counts,
          statusTotals: s.statusTotals,
          confirmedRate: s.confirmedRate,
        },
      },
      resultCount: s.perMedicine.length,
    };
  },
});
