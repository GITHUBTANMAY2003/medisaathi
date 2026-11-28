/**
 * Core AI Engine — LLM client boundary + Gemini implementation (@google/genai 3.6.1).
 *
 * The orchestrator talks to the provider-neutral LlmClient interface, so tests use a scripted
 * fake and never need the network or an API key. The API key lives only in the backend env.
 *
 * Failure mapping (internal SDK messages are never passed to clients):
 *   missing key/model → LLM_NOT_CONFIGURED (503)   timeout/abort → LLM_TIMEOUT (504)
 *   429 / 5xx         → LLM_UNAVAILABLE (503)      anything else → LLM_FAILED (502)
 */
import { ApiError, FunctionCallingConfigMode, GoogleGenAI, type Content, type Part } from '@google/genai';

import type { AgentEnv } from '../config/env';
import { isGeminiConfigured } from '../config/env';
import { AgentError, isAgentError } from './errors';

// ─── Provider-neutral types ──────────────────────────────────────────────────

export interface LlmToolCall {
  id?: string;
  name: string;
  /** Raw model output — untrusted until validated by the tool's schema. */
  args: unknown;
}

export interface LlmToolResult {
  id?: string;
  name: string;
  response: Record<string, unknown>;
}

export type LlmMessage =
  | { role: 'user'; text: string }
  /** `providerContent` keeps the raw model turn (e.g. Gemini thought signatures) for replay. */
  | { role: 'model'; text: string; toolCalls: LlmToolCall[]; providerContent?: unknown }
  | { role: 'tool'; results: LlmToolResult[] };

export interface LlmToolDeclaration {
  name: string;
  description: string;
  parametersJsonSchema: Record<string, unknown>;
}

export interface LlmRequest {
  systemInstruction: string;
  messages: LlmMessage[];
  tools: LlmToolDeclaration[];
  signal?: AbortSignal;
}

export interface LlmTurn {
  text: string;
  toolCalls: LlmToolCall[];
  /** True when the provider blocked the prompt or the answer for safety reasons. */
  blocked: boolean;
  /** True when the reply was unusable: no candidate/content, a nameless or malformed function call. */
  malformed?: boolean;
  providerContent?: unknown;
}

export interface LlmClient {
  readonly name: string;
  generate(request: LlmRequest): Promise<LlmTurn>;
}

// ─── Gemini implementation ───────────────────────────────────────────────────

/** The subset of the SDK we call; injectable so unit tests never hit the network. */
export interface GeminiModelsApi {
  generateContent(params: Parameters<GoogleGenAI['models']['generateContent']>[0]): Promise<{
    candidates?: Array<{ content?: Content; finishReason?: string }>;
    promptFeedback?: { blockReason?: string };
  }>;
}

export interface GeminiLlmClientOptions {
  apiKey: string;
  model: string;
  timeoutMs: number;
  /** Test seam. Defaults to `new GoogleGenAI({ apiKey }).models`. */
  models?: GeminiModelsApi;
}

const BLOCKED_FINISH_REASONS = new Set(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION']);
const MALFORMED_FINISH_REASONS = new Set(['MALFORMED_FUNCTION_CALL', 'UNEXPECTED_TOOL_CALL']);

export function toGeminiContents(messages: LlmMessage[]): Content[] {
  return messages.map((message): Content => {
    switch (message.role) {
      case 'user':
        return { role: 'user', parts: [{ text: message.text }] };
      case 'model': {
        if (message.providerContent) {
          return message.providerContent as Content; // exact replay keeps thought signatures intact
        }
        const parts: Part[] = [];
        if (message.text) {
          parts.push({ text: message.text });
        }
        for (const call of message.toolCalls) {
          parts.push({
            functionCall: { ...(call.id ? { id: call.id } : {}), name: call.name, args: call.args as Record<string, unknown> },
          });
        }
        return { role: 'model', parts };
      }
      case 'tool':
        return {
          role: 'user',
          parts: message.results.map((r) => ({
            functionResponse: { ...(r.id ? { id: r.id } : {}), name: r.name, response: r.response },
          })),
        };
    }
  });
}

export class GeminiLlmClient implements LlmClient {
  readonly name = 'gemini';
  private readonly models: GeminiModelsApi;
  private readonly model: string;
  private readonly timeoutMs: number;

  constructor(options: GeminiLlmClientOptions) {
    this.model = options.model;
    this.timeoutMs = options.timeoutMs;
    this.models = options.models ?? new GoogleGenAI({ apiKey: options.apiKey }).models;
  }

  async generate(request: LlmRequest): Promise<LlmTurn> {
    const timeout = AbortSignal.timeout(this.timeoutMs);
    const signal = request.signal ? AbortSignal.any([request.signal, timeout]) : timeout;

    let response: Awaited<ReturnType<GeminiModelsApi['generateContent']>>;
    try {
      response = await raceAbort(
        this.models.generateContent({
          model: this.model,
          contents: toGeminiContents(request.messages),
          config: {
            systemInstruction: request.systemInstruction,
            temperature: 0.2,
            maxOutputTokens: 1024,
            abortSignal: signal,
            tools: [
              {
                functionDeclarations: request.tools.map((t) => ({
                  name: t.name,
                  description: t.description,
                  parametersJsonSchema: t.parametersJsonSchema,
                })),
              },
            ],
            toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.AUTO } },
            // We run our own bounded, validated loop; never let the SDK call tools itself.
            automaticFunctionCalling: { disable: true },
          },
        }),
        signal,
      );
    } catch (error) {
      throw mapGeminiError(error, signal);
    }

    const candidate = response.candidates?.[0];
    if (response.promptFeedback?.blockReason || (candidate?.finishReason && BLOCKED_FINISH_REASONS.has(candidate.finishReason))) {
      return { text: '', toolCalls: [], blocked: true };
    }

    if (!candidate || MALFORMED_FINISH_REASONS.has(candidate.finishReason ?? '')) {
      return { text: '', toolCalls: [], blocked: false, malformed: true };
    }

    const parts = Array.isArray(candidate.content?.parts) ? candidate.content!.parts : [];
    const text = parts
      .filter((p) => typeof p.text === 'string' && !p.thought)
      .map((p) => p.text)
      .join('')
      .trim();
    const callParts = parts.filter((p) => p.functionCall);
    const toolCalls: LlmToolCall[] = callParts
      .filter((p) => typeof p.functionCall!.name === 'string' && p.functionCall!.name.length > 0)
      .map((p) => ({
        ...(p.functionCall!.id ? { id: p.functionCall!.id } : {}),
        name: p.functionCall!.name!,
        args: p.functionCall!.args ?? {},
      }));

    // Nothing usable, or some calls had no name (we cannot answer a nameless call): ask the model to retry.
    if ((text === '' && toolCalls.length === 0) || toolCalls.length !== callParts.length) {
      return { text: '', toolCalls: [], blocked: false, malformed: true };
    }

    return { text, toolCalls, blocked: false, providerContent: candidate.content };
  }
}

/** Rejects as soon as `signal` aborts, even if the underlying promise ignores the signal. */
function raceAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    return Promise.reject(signal.reason);
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

export function mapGeminiError(error: unknown, signal?: AbortSignal): AgentError {
  if (isAgentError(error)) {
    return error;
  }
  const name = error instanceof Error ? error.name : '';
  if (signal?.aborted || name === 'AbortError' || name === 'TimeoutError') {
    return new AgentError('LLM_TIMEOUT', 'Gemini request timed out or was aborted');
  }
  if (error instanceof ApiError) {
    if (error.status === 429 || error.status >= 500) {
      return new AgentError('LLM_UNAVAILABLE', `Gemini unavailable (HTTP ${error.status})`);
    }
    return new AgentError('LLM_FAILED', `Gemini rejected the request (HTTP ${error.status})`);
  }
  return new AgentError('LLM_FAILED', `Gemini call failed (${name || 'unknown error'})`);
}

/** Used when gemini mode is selected but the key or model is missing: fails every call with 503. */
export class UnconfiguredLlmClient implements LlmClient {
  readonly name = 'unconfigured';
  async generate(): Promise<LlmTurn> {
    throw new AgentError('LLM_NOT_CONFIGURED', 'GEMINI_API_KEY and GEMINI_MODEL must be set');
  }
}

/** Builds the Gemini client from validated env. Never throws for a missing key: chat returns 503 instead. */
export function createGeminiLlmClient(env: AgentEnv): LlmClient {
  if (!isGeminiConfigured(env)) {
    return new UnconfiguredLlmClient();
  }
  return new GeminiLlmClient({ apiKey: env.GEMINI_API_KEY!, model: env.GEMINI_MODEL!, timeoutMs: env.GEMINI_TIMEOUT_MS });
}
