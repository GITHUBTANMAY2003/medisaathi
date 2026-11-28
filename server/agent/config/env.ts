/**
 * Validated environment for the agent module.
 *
 * Values are read once and validated with zod. Errors name the variable but never echo its value,
 * so a mistyped API key never ends up in a log.
 */
import { z } from 'zod';

import { isValidTimeZone } from '../domain/time';
import { AgentConfigError } from '../core/errors';

/** Treat empty strings (e.g. `GEMINI_API_KEY=` in .env) as "not set". */
const optionalText = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.string().trim().min(1).optional(),
);

const withDefault = <T extends z.ZodTypeAny>(schema: T, fallback: z.input<T>) =>
  z.preprocess(
    (v) => (v === undefined || (typeof v === 'string' && v.trim() === '') ? fallback : v),
    schema,
  );

const EnvSchema = z.object({
  /** No default on purpose: unset is NOT treated as development (mock auth then refuses to run). */
  NODE_ENV: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.enum(['development', 'test', 'production']).optional(),
  ),
  PORT: withDefault(z.coerce.number().int().min(1).max(65535), 5000),
  AGENT_AUTH_MODE: withDefault(z.enum(['mock', 'disabled']), 'disabled'),
  AGENT_LLM_MODE: withDefault(z.enum(['gemini', 'scripted']), 'gemini'),
  GEMINI_API_KEY: optionalText,
  GEMINI_MODEL: optionalText,
  GEMINI_TIMEOUT_MS: withDefault(z.coerce.number().int().min(1000).max(120000), 20000),
  AGENT_DEFAULT_TIMEZONE: withDefault(
    z.string().refine(isValidTimeZone, 'must be an IANA time zone such as Asia/Kolkata'),
    'Asia/Kolkata',
  ),
  /** Per-user requests per minute (0 disables). */
  AGENT_CHAT_RATE_LIMIT_PER_MIN: withDefault(z.coerce.number().int().min(0).max(10_000), 20),
  AGENT_ACTION_RATE_LIMIT_PER_MIN: withDefault(z.coerce.number().int().min(0).max(10_000), 30),
  AGENT_ACTION_TTL_MS: withDefault(z.coerce.number().int().min(10_000).max(3_600_000), 600_000),
});

export type AgentEnv = z.infer<typeof EnvSchema>;

export function loadAgentEnv(
  source: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): AgentEnv {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new AgentConfigError(`Invalid agent environment: ${problems}`);
  }
  return result.data;
}

/** True when Gemini can actually be called (key and model are both present). */
export function isGeminiConfigured(env: AgentEnv): boolean {
  return env.GEMINI_API_KEY !== undefined && env.GEMINI_MODEL !== undefined;
}
