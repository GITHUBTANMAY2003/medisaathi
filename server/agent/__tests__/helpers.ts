/* eslint-disable @typescript-eslint/no-explicit-any -- loosely-typed JSON in a test/dev double; not app code. */
/** Shared test helpers. Synthetic data only; no network except a local ephemeral HTTP port. */
import type { AddressInfo } from 'node:net';

import express from 'express';

import { buildMockAuthContext, MOCK_USER_HEADER } from '../adapters/mockAgentAuth';
import { type AgentEnv, loadAgentEnv } from '../config/env';
import type { AgentRequestContext } from '../core/agent.types';
import { type AgentModule, type AgentModuleOptions, createAgentModule } from '../index';

/** 2026-11-28 14:00 in Asia/Kolkata. */
export const NOW = new Date('2026-11-28T08:30:00.000Z');
export const TZ = 'Asia/Kolkata';
export const clock = () => new Date(NOW);

export function testEnv(overrides: Record<string, string> = {}): AgentEnv {
  return loadAgentEnv({
    NODE_ENV: 'test',
    AGENT_AUTH_MODE: 'mock',
    AGENT_LLM_MODE: 'scripted',
    // Suites send many requests per minute; the limiter itself is tested separately.
    AGENT_CHAT_RATE_LIMIT_PER_MIN: '0',
    AGENT_ACTION_RATE_LIMIT_PER_MIN: '0',
    ...overrides,
  });
}

export function ctxFor(userId: string, patientId?: string, now: Date = NOW): AgentRequestContext {
  const auth = buildMockAuthContext(userId);
  if (!auth) {
    throw new Error(`not a fixture identity: ${userId}`);
  }
  return { auth, patientId: patientId ?? userId, timeZone: TZ, now, requestId: 'test-request' };
}

export interface TestApp {
  baseUrl: string;
  agent: AgentModule;
  logs: string[];
  close(): Promise<void>;
}

export async function startTestApp(options: AgentModuleOptions = {}): Promise<TestApp> {
  const logs: string[] = [];
  const agent = createAgentModule({ env: testEnv(), clock, log: (l) => logs.push(l), ...options });
  const app = express();
  app.use('/api/agent', agent.router);
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}/api/agent`,
    agent,
    logs,
    close: () =>
      new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))),
  };
}

export interface PostOptions {
  user?: string;
  body?: unknown;
  rawBody?: string;
  headers?: Record<string, string>;
}

export async function post(baseUrl: string, path: string, options: PostOptions = {}) {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...options.headers,
  };
  if (options.user) {
    headers[MOCK_USER_HEADER] = options.user;
  }
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers,
    body:
      options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
  });
  const text = await response.text();
  return {
    status: response.status,
    headers: response.headers,
    json: text ? (JSON.parse(text) as any) : undefined,
  };
}
