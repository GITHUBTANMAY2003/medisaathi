/** Tool: get_refill_status — recorded stock vs configured threshold; missing data stays missing. */
import { z } from 'zod';

import { SAFETY_WARNINGS } from '../safetyGuards';
import { TEXT_LIMITS, forModel } from '../untrustedText';
import { NO_PARAMETERS, defineTool } from './toolTypes';

export const getRefillStatusTool = defineTool({
  kind: 'read',
  argsSchema: z.strictObject({}),
  declaration: {
    name: 'get_refill_status',
    description:
      'Read recorded stock and refill threshold per active medicine. state is OK, LOW, OUT, UNKNOWN (stock not ' +
      'recorded) or THRESHOLD_NOT_SET (no threshold configured). Never guess missing numbers.',
    parametersJsonSchema: { ...NO_PARAMETERS },
  },
  async run(_args, ctx, deps) {
    const items = (await deps.contextService.getRefillStatus(ctx)).map((i) => ({
      ...i,
      medicineName: forModel(i.medicineName, TEXT_LIMITS.name),
    }));
    const warnings = items.flatMap((i) =>
      i.state === 'OUT'
        ? [SAFETY_WARNINGS.outOfStock(i.medicineName)]
        : i.state === 'LOW'
          ? [SAFETY_WARNINGS.lowStock(i.medicineName, i.stock ?? 0)]
          : [],
    );
    const needsAttention = items
      .filter((i) => i.state !== 'OK')
      .map(({ medicineName, state, stock, refillThreshold }) => ({
        medicineName,
        state,
        ...(stock !== undefined ? { stock } : {}),
        ...(refillThreshold !== undefined ? { refillThreshold } : {}),
      }));
    return {
      response: { items: items.map(({ medicineId: _id, ...rest }) => rest) },
      warnings,
      summary: { refill: { needsAttention } },
      resultCount: items.length,
    };
  },
});
