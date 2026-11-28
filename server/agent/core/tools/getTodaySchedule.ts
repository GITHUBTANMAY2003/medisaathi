/** Tool: get_today_schedule — today's doses (patient's time zone) with their actual statuses. */
import { z } from 'zod';

import type { ScheduleEntryStatus } from '../agent.types';
import { SAFETY_WARNINGS } from '../safetyGuards';
import { TEXT_LIMITS, forModel } from '../untrustedText';
import { NO_PARAMETERS, defineTool } from './toolTypes';

export const getTodayScheduleTool = defineTool({
  kind: 'read',
  argsSchema: z.strictObject({}),
  declaration: {
    name: 'get_today_schedule',
    description:
      "Read today's doses in the patient's time zone with status TAKEN, SKIPPED, RECORDED_MISSED, " +
      'UNCONFIRMED (time passed but not confirmed — NOT the same as missed) or UPCOMING.',
    parametersJsonSchema: { ...NO_PARAMETERS },
  },
  async run(_args, ctx, deps) {
    const schedule = await deps.contextService.getTodaySchedule(ctx);
    const totals: Record<ScheduleEntryStatus, number> = {
      TAKEN: 0,
      SKIPPED: 0,
      RECORDED_MISSED: 0,
      UNCONFIRMED: 0,
      UPCOMING: 0,
    };
    for (const entry of schedule.entries) {
      totals[entry.status] += 1;
    }
    return {
      response: {
        date: schedule.date,
        timeZone: schedule.timeZone,
        totals,
        doses: schedule.entries.map((e) => ({
          medicineId: e.medicineId,
          medicineName: forModel(e.medicineName, TEXT_LIMITS.name),
          dosage: forModel(e.dosage, TEXT_LIMITS.dosage),
          time: e.localTime,
          status: e.status,
          ...(e.instructions
            ? { instructions: forModel(e.instructions, TEXT_LIMITS.instructions) }
            : {}),
        })),
      },
      warnings: totals.UNCONFIRMED > 0 ? [SAFETY_WARNINGS.unconfirmed(totals.UNCONFIRMED)] : [],
      summary: { today: { date: schedule.date, timeZone: schedule.timeZone, totals } },
      resultCount: schedule.entries.length,
    };
  },
});
