import { z } from 'zod';

import { DOSE_STATUSES, USER_ROLES } from '../../src/types/medisaathi';
import { validation } from './errors';

/** Parse untrusted input or throw a 422 VALIDATION_ERROR. */
export function parse<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw validation(
      result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    );
  }
  return result.data;
}

const name = (max: number) => z.string().trim().min(1).max(max);

/** 24-hour local time of day, "HH:mm". */
const timeOfDay = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:mm, for example 08:30');

/** ISO 8601 date-time that includes a time zone ("Z" or an offset), so it means one exact moment. */
const isoInstant = z
  .string()
  .refine(
    (value) =>
      /^\d{4}-\d{2}-\d{2}T/.test(value) &&
      /(Z|[+-]\d{2}:?\d{2})$/i.test(value) &&
      !Number.isNaN(Date.parse(value)),
    {
      message: 'Use an ISO 8601 date-time with a time zone, for example 2026-11-28T08:00:00Z',
    },
  )
  .transform((value) => new Date(value).toISOString());

// Unknown keys are rejected on purpose: the client may never send userId, role changes, etc.

export const registerSchema = z.strictObject({
  name: name(80),
  role: z.enum(USER_ROLES),
  language: z.string().trim().min(2).max(10).optional(),
});

export const profilePatchSchema = z
  .strictObject({
    name: name(80).optional(),
    language: z.string().trim().min(2).max(10).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Send at least one field to change.',
  });

export const medicineCreateSchema = z.strictObject({
  name: name(120),
  dosage: name(60),
  frequency: name(60),
  prescribedTimes: z.array(timeOfDay).min(1).max(12),
  stock: z.number().int().min(0).max(100000),
  refillThreshold: z.number().int().min(0).max(100000).optional(),
  instructions: z.string().trim().max(500).optional(),
});

export const medicinePatchSchema = z
  .strictObject({
    name: name(120).optional(),
    dosage: name(60).optional(),
    frequency: name(60).optional(),
    prescribedTimes: z.array(timeOfDay).min(1).max(12).optional(),
    stock: z.number().int().min(0).max(100000).optional(),
    refillThreshold: z.number().int().min(0).max(100000).optional(),
    instructions: z.string().trim().max(500).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Send at least one field to change.',
  });

export const doseLogSchema = z
  .strictObject({
    medicineId: z.string().min(1).max(128),
    scheduledTime: isoInstant,
    status: z.enum(DOSE_STATUSES),
    takenAt: isoInstant.optional(),
  })
  .refine((value) => value.takenAt === undefined || value.status === 'TAKEN', {
    message: 'takenAt is only allowed when status is TAKEN.',
    path: ['takenAt'],
  });

export const doseLogQuerySchema = z.object({
  from: isoInstant.optional(),
  to: isoInstant.optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});

export const redeemSchema = z.strictObject({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'The code is 6 digits.'),
});

export const idParam = z.string().min(1).max(200);
