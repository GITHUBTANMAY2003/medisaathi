import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { NextFunction, Request, Response } from 'express';

import {
  MOCK_IDENTITIES,
  assertMockAuthAllowed,
  buildMockAuthContext,
  createMockAgentAuth,
} from '../adapters/mockAgentAuth';
import { FIXTURE_IDS } from '../adapters/mock/fixtures';
import { AgentConfigError, AgentError } from '../core/errors';

const devEnv = { NODE_ENV: 'test', AGENT_AUTH_MODE: 'mock' };
const quiet = () => {};

function runMiddleware(headers: Record<string, string>, body: unknown = {}, env = devEnv) {
  const middleware = createMockAgentAuth({ env, warn: quiet });
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  const req = { body, get: (name: string) => lower[name.toLowerCase()] } as unknown as Request;
  const resHeaders: Record<string, string> = {};
  const res = { setHeader: (k: string, v: string) => (resHeaders[k] = v) } as unknown as Response;
  let nextArg: unknown = 'not-called';
  middleware(req, res, ((arg?: unknown) => (nextArg = arg)) as NextFunction);
  return { req, nextArg, resHeaders };
}

describe('mock patient authentication', () => {
  it('injects a typed patient identity into req.user', () => {
    const { req, nextArg, resHeaders } = runMiddleware({
      'X-Mock-User-Id': MOCK_IDENTITIES.patient,
    });
    assert.equal(nextArg, undefined);
    assert.deepEqual(req.user, {
      userId: FIXTURE_IDS.patientRamesh,
      role: 'patient',
      linkedPatientIds: [],
      authSource: 'mock',
    });
    assert.equal(resHeaders['X-Agent-Auth-Mode'], 'mock');
  });

  it('identity is frozen and cannot be modified downstream', () => {
    const auth = buildMockAuthContext(MOCK_IDENTITIES.patient)!;
    assert.ok(Object.isFrozen(auth));
    assert.ok(Object.isFrozen(auth.linkedPatientIds));
  });
});

describe('mock caregiver authentication', () => {
  it('caregiver gets only APPROVED links (Priya → Ramesh, not the PENDING Lakshmi link)', () => {
    const { req } = runMiddleware({ 'X-Mock-User-Id': MOCK_IDENTITIES.caregiver });
    assert.equal(req.user?.role, 'caregiver');
    assert.deepEqual(req.user?.linkedPatientIds, [FIXTURE_IDS.patientRamesh]);
  });

  it('REVOKED links are excluded (Arjun → Lakshmi only)', () => {
    assert.deepEqual(buildMockAuthContext(FIXTURE_IDS.caregiverArjun)?.linkedPatientIds, [
      FIXTURE_IDS.patientLakshmi,
    ]);
  });

  it('unlinked caregiver has an empty scope', () => {
    assert.deepEqual(buildMockAuthContext(MOCK_IDENTITIES.unlinkedCaregiver)?.linkedPatientIds, []);
  });
});

describe('unauthorized requests', () => {
  it('missing header → UNAUTHENTICATED', () => {
    const { req, nextArg } = runMiddleware({});
    assert.ok(nextArg instanceof AgentError && nextArg.code === 'UNAUTHENTICATED');
    assert.equal(req.user, undefined);
  });

  it('unknown or malformed id → UNAUTHENTICATED', () => {
    for (const id of ['mock-patient-nobody', 'ADMIN', '../etc', 'x'.repeat(65)]) {
      const { nextArg } = runMiddleware({ 'X-Mock-User-Id': id });
      assert.ok(nextArg instanceof AgentError && nextArg.code === 'UNAUTHENTICATED', id);
    }
  });

  it('never takes identity from the request body', () => {
    const { req, nextArg } = runMiddleware(
      {},
      { userId: FIXTURE_IDS.patientRamesh, role: 'patient' },
    );
    assert.ok(nextArg instanceof AgentError && nextArg.code === 'UNAUTHENTICATED');
    assert.equal(req.user, undefined);
  });
});

describe('fail closed outside development/test', () => {
  it('refuses to construct in production', () => {
    assert.throws(
      () =>
        createMockAgentAuth({
          env: { NODE_ENV: 'production', AGENT_AUTH_MODE: 'mock' },
          warn: quiet,
        }),
      AgentConfigError,
    );
  });

  it('refuses unless AGENT_AUTH_MODE is exactly "mock"', () => {
    assert.throws(
      () => assertMockAuthAllowed({ NODE_ENV: 'development', AGENT_AUTH_MODE: 'disabled' }),
      AgentConfigError,
    );
    assert.throws(
      () => assertMockAuthAllowed({ NODE_ENV: 'development', AGENT_AUTH_MODE: '' }),
      AgentConfigError,
    );
  });

  it('rejects requests if the environment flips to production at runtime', () => {
    const env = { ...devEnv };
    const middleware = createMockAgentAuth({ env, warn: quiet });
    env.NODE_ENV = 'production';
    let nextArg: unknown;
    const req = { get: () => MOCK_IDENTITIES.patient } as unknown as Request;
    middleware(
      req,
      { setHeader() {} } as unknown as Response,
      ((a?: unknown) => (nextArg = a)) as NextFunction,
    );
    assert.ok(nextArg instanceof AgentError && nextArg.code === 'MOCK_AUTH_DISABLED');
    assert.equal(req.user, undefined);
  });
});
