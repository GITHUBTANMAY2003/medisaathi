import type { LlmClient, LlmRequest, LlmTurn } from '../../agent/core/geminiClient';
import { isAgentError } from '../../agent/core/errors';
import { DemoLlmClient } from '../../agent/core/scriptedLlmClient';

/** Gemini errors that should not break a live demo: switch to the offline demo model instead. */
const FALLBACK_CODES = new Set([
  'LLM_NOT_CONFIGURED',
  'LLM_UNAVAILABLE',
  'LLM_FAILED',
  'LLM_TIMEOUT',
]);

/** After a Gemini failure, use the demo model for this long before trying Gemini again. */
const COOLDOWN_MS = 60_000;

/**
 * Wraps the Gemini client. When Gemini is down, rate limited, mis-configured or too slow, the same
 * request is answered by the offline DemoLlmClient, which goes through exactly the same tools,
 * validation and approval flow (it only phrases what the tools returned). Never used in production.
 */
export class FallbackLlmClient implements LlmClient {
  readonly name = 'gemini+fallback';
  private readonly fallback = new DemoLlmClient();
  private failedAt = 0;

  constructor(
    private readonly primary: LlmClient,
    private readonly log: (line: string) => void = (line) => console.warn(line),
  ) {}

  async generate(request: LlmRequest): Promise<LlmTurn> {
    if (Date.now() - this.failedAt > COOLDOWN_MS) {
      try {
        return await this.primary.generate(request);
      } catch (error) {
        const code = isAgentError(error) ? error.code : 'LLM_FAILED';
        if (!FALLBACK_CODES.has(code) || request.signal?.aborted) throw error;
        this.failedAt = Date.now();
        this.log(
          `[agent] Gemini failed (${code}); answering with the offline demo model for 60 s.`,
        );
      }
    }
    return this.fallback.generate(currentTurnOnly(request));
  }
}

/** The demo model reads the first user message, so give it only the current turn (last user message onward). */
function currentTurnOnly(request: LlmRequest): LlmRequest {
  const messages = request.messages;
  let start = 0;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i]!.role === 'user') {
      start = i;
      break;
    }
  }
  return { ...request, messages: messages.slice(start) };
}
