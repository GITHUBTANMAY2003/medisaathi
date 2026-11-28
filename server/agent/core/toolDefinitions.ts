/**
 * Core AI Engine — tool declarations shown to Gemini, plus the zod schemas that validate the
 * arguments Gemini sends back. No tool takes a patient id: the server injects the patient.
 */
import { z } from 'zod';

import type { LlmToolDeclaration } from './geminiClient';
import { MAX_MEDICINES_PER_PLAN } from './agentActionService';

export const TOOL_NAMES = [
  'get_my_medicines',
  'get_today_schedule',
  'get_adherence_summary',
  'get_refill_status',
  'propose_reminder_plan',
] as const;

export type ToolName = (typeof TOOL_NAMES)[number];

const NoArgs = z.strictObject({});

export const TOOL_ARG_SCHEMAS = {
  get_my_medicines: NoArgs,
  get_today_schedule: NoArgs,
  get_adherence_summary: z.strictObject({ period: z.enum(['today', 'last_7_days']) }),
  get_refill_status: NoArgs,
  propose_reminder_plan: z.strictObject({
    medicineIds: z.array(z.string().trim().min(1).max(128)).min(1).max(MAX_MEDICINES_PER_PLAN),
  }),
} as const satisfies Record<ToolName, z.ZodType>;

const EMPTY_PARAMS = { type: 'object', properties: {} } as const;

export const TOOL_DECLARATIONS: readonly LlmToolDeclaration[] = [
  {
    name: 'get_my_medicines',
    description:
      "Read the patient's active medicines exactly as saved: name, dosage, frequency, prescribed times and instructions.",
    parametersJsonSchema: { ...EMPTY_PARAMS },
  },
  {
    name: 'get_today_schedule',
    description:
      "Read today's doses with status TAKEN, SKIPPED, RECORDED_MISSED, UNCONFIRMED (time passed, not confirmed — not the same as missed) or UPCOMING.",
    parametersJsonSchema: { ...EMPTY_PARAMS },
  },
  {
    name: 'get_adherence_summary',
    description:
      'Read dose adherence counts for today or the last 7 days. Unconfirmed doses are counted separately from recorded missed doses.',
    parametersJsonSchema: {
      type: 'object',
      properties: {
        period: { type: 'string', enum: ['today', 'last_7_days'], description: 'Time window to summarize.' },
      },
      required: ['period'],
    },
  },
  {
    name: 'get_refill_status',
    description: 'Read stock level and refill state (OK, LOW, OUT, UNKNOWN) for each active medicine.',
    parametersJsonSchema: { ...EMPTY_PARAMS },
  },
  {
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
];
