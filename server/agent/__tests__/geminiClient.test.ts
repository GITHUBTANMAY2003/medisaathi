/* eslint-disable @typescript-eslint/no-explicit-any -- loosely-typed JSON in a test/dev double; not app code. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ApiError } from '@google/genai';

import { isGeminiConfigured, loadAgentEnv } from '../config/env';
import { AgentConfigError, AgentError } from '../core/errors';
import {
  GeminiLlmClient,
  type GeminiModelsApi,
  UnconfiguredLlmClient,
  createGeminiLlmClient,
  toGeminiContents,
} from '../core/geminiClient';
import { DemoLlmClient } from '../core/scriptedLlmClient';
import { createLlmClient } from '../index';

const code = (c: string) => (e: unknown) => e instanceof AgentError && e.code === c;
const request = {
  systemInstruction: 'sys',
  messages: [{ role: 'user' as const, text: 'hi' }],
  tools: [],
};

function clientWith(impl: GeminiModelsApi['generateContent'], timeoutMs = 1000) {
  return new GeminiLlmClient({
    apiKey: 'test-key',
    model: 'test-model',
    timeoutMs,
    models: { generateContent: impl },
  });
}

describe('environment validation', () => {
  it('missing Gemini key or model → not configured → UnconfiguredLlmClient (503 at chat time)', () => {
    const env = loadAgentEnv({
      AGENT_LLM_MODE: 'gemini',
      GEMINI_API_KEY: '',
      GEMINI_MODEL: 'some-model',
    });
    assert.equal(isGeminiConfigured(env), false);
    assert.ok(createGeminiLlmClient(env) instanceof UnconfiguredLlmClient);
    assert.ok(createLlmClient(env) instanceof UnconfiguredLlmClient);
  });

  it('scripted mode needs no key', () => {
    assert.ok(
      createLlmClient(loadAgentEnv({ AGENT_LLM_MODE: 'scripted' })) instanceof DemoLlmClient,
    );
  });

  it('defaults: Asia/Kolkata, mock auth disabled, gemini mode', () => {
    const env = loadAgentEnv({});
    assert.equal(env.AGENT_DEFAULT_TIMEZONE, 'Asia/Kolkata');
    assert.equal(env.AGENT_AUTH_MODE, 'disabled');
    assert.equal(env.AGENT_LLM_MODE, 'gemini');
  });

  it('invalid values are rejected without echoing secrets', () => {
    assert.throws(
      () =>
        loadAgentEnv({
          PORT: 'abc',
          AGENT_DEFAULT_TIMEZONE: 'Mars/Olympus',
          GEMINI_API_KEY: 'super-secret-value',
        }),
      (e: unknown) => e instanceof AgentConfigError && !e.message.includes('super-secret-value'),
    );
  });
});

describe('GeminiLlmClient (SDK mocked)', () => {
  it('sends config with tools, AUTO mode and disabled automatic calling; parses tool calls and text', async () => {
    let seen: any;
    const client = clientWith(async (params) => {
      seen = params;
      return {
        candidates: [
          {
            content: {
              role: 'model',
              parts: [
                { text: 'thinking', thought: true },
                { text: 'Let me check.' },
                {
                  functionCall: { id: 'c1', name: 'get_my_medicines', args: {} },
                  thoughtSignature: 'sig',
                },
              ],
            },
          },
        ],
      };
    });
    const turn = await client.generate({
      ...request,
      tools: [
        {
          name: 'get_my_medicines',
          description: 'd',
          parametersJsonSchema: { type: 'object', properties: {} },
        },
      ],
    });
    assert.equal(seen.model, 'test-model');
    assert.equal(seen.config.toolConfig.functionCallingConfig.mode, 'AUTO');
    assert.equal(seen.config.automaticFunctionCalling.disable, true);
    assert.equal(seen.config.tools[0].functionDeclarations[0].name, 'get_my_medicines');
    assert.equal(turn.text, 'Let me check.');
    assert.deepEqual(turn.toolCalls, [{ id: 'c1', name: 'get_my_medicines', args: {} }]);
    assert.ok(turn.providerContent, 'raw content kept for thought-signature replay');
  });

  it('replays providerContent verbatim and maps tool results to functionResponse parts', () => {
    const raw = {
      role: 'model',
      parts: [{ functionCall: { name: 'x', args: {} }, thoughtSignature: 'sig' }],
    };
    const contents = toGeminiContents([
      { role: 'user', text: 'hi' },
      { role: 'model', text: '', toolCalls: [{ name: 'x', args: {} }], providerContent: raw },
      { role: 'tool', results: [{ id: 'c1', name: 'x', response: { ok: true } }] },
    ]);
    assert.equal(contents[1], raw);
    assert.deepEqual(contents[2], {
      role: 'user',
      parts: [{ functionResponse: { id: 'c1', name: 'x', response: { ok: true } } }],
    });
  });

  it('timeouts → LLM_TIMEOUT even if the SDK ignores the abort signal', async () => {
    const client = clientWith(() => new Promise(() => {}), 1000);
    await assert.rejects(client.generate(request), code('LLM_TIMEOUT'));
  });

  it('429/5xx → LLM_UNAVAILABLE; other API errors → LLM_FAILED; internal messages not exposed', async () => {
    await assert.rejects(
      clientWith(async () => {
        throw new ApiError({ message: 'quota exhausted for key AIza-secret', status: 429 });
      }).generate(request),
      (e: unknown) => code('LLM_UNAVAILABLE')(e) && !(e as Error).message.includes('AIza'),
    );
    await assert.rejects(
      clientWith(async () => {
        throw new ApiError({ message: 'bad request', status: 400 });
      }).generate(request),
      code('LLM_FAILED'),
    );
    await assert.rejects(
      clientWith(async () => {
        throw new TypeError('fetch failed');
      }).generate(request),
      code('LLM_FAILED'),
    );
  });

  it('malformed Gemini replies are flagged, not guessed', async () => {
    const cases = [
      {}, // no candidates
      { candidates: [{ finishReason: 'MALFORMED_FUNCTION_CALL' }] },
      { candidates: [{ content: { role: 'model', parts: [] } }] }, // empty content
      { candidates: [{ content: { role: 'model', parts: [{ functionCall: { args: {} } }] } }] }, // nameless call
      { candidates: [{ content: { role: 'model', parts: [{ text: 'hmm', thought: true }] } }] }, // only thoughts
    ];
    for (const reply of cases) {
      const turn = await clientWith(async () => reply as never).generate(request);
      assert.equal(turn.malformed, true, JSON.stringify(reply));
      assert.deepEqual(turn.toolCalls, []);
    }
  });

  it('non-object function args are passed through raw for schema validation', async () => {
    const turn = await clientWith(async () => ({
      candidates: [
        {
          content: {
            role: 'model',
            parts: [{ functionCall: { name: 'get_my_medicines', args: 'oops' as never } }],
          },
        },
      ],
    })).generate(request);
    assert.equal(turn.toolCalls[0]!.args, 'oops');
  });

  it('safety-blocked responses are reported as blocked', async () => {
    const turn = await clientWith(async () => ({
      promptFeedback: { blockReason: 'SAFETY' },
    })).generate(request);
    assert.equal(turn.blocked, true);
  });
});
