/**
 * End-to-end through the MERGED app (createApp): real routing, real agent module, real auth mapper and
 * real Firestore adapter. Only the token check and the four firestoreService calls are in-memory, so
 * this runs offline without the Firebase emulator. The LLM is the agent's offline scripted model.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { RequestHandler } from 'express';
import request from 'supertest';

import { FIXTURE_IDS } from '../../../agent/adapters/mock/fixtures';
import { NOW, clock, testEnv } from '../../../agent/__tests__/helpers';
import { createApp } from '../../app';
import { forbidden, unauthenticated } from '../../errors';
import { createAgentAuthMiddleware } from '../agentAuth';
import { FirestoreAgentContextService } from '../firestoreAgentContextService';
import { createFakeDataSource } from './fakeDataSource';

const PROFILES: Record<string, { role: 'patient' | 'caregiver'; name: string }> = {
  [FIXTURE_IDS.patientRamesh]: { role: 'patient', name: 'Ramesh Kumar' },
  [FIXTURE_IDS.caregiverPriya]: { role: 'caregiver', name: 'Priya Kumar' },
  [FIXTURE_IDS.caregiverMeera]: { role: 'caregiver', name: 'Meera Das' },
};
const APPROVED: Record<string, string[]> = {
  [FIXTURE_IDS.caregiverPriya]: [FIXTURE_IDS.patientRamesh],
};

/** Same contract as requireProfile: "Bearer test:<uid>" proves <uid>; the role comes from stored profiles. */
const fakeRequireProfile: RequestHandler = (req, _res, next) => {
  const match = /^Bearer\s+test:(.+)$/i.exec(req.get('authorization') ?? '');
  if (!match?.[1]) return next(unauthenticated('Missing sign-in token.'));
  const profile = PROFILES[match[1]];
  if (!profile) return next(forbidden('Finish registration first: POST /auth/register.'));
  req.auth = { uid: match[1] };
  req.profile = { uid: match[1], ...profile };
  next();
};

function makeApp() {
  const data = createFakeDataSource(() => NOW);
  const app = createApp({
    agent: {
      env: testEnv({ AGENT_AUTH_MODE: 'disabled' }), // mock auth OFF: only the real mapper can authenticate
      clock,
      log: () => {},
      authMiddleware: createAgentAuthMiddleware({
        authenticateProfile: fakeRequireProfile,
        listApprovedPatientIds: async (uid) => APPROVED[uid] ?? [],
      }),
      contextService: new FirestoreAgentContextService({ dataSource: data, log: () => {} }),
    },
  });
  return { api: request(app), data };
}

const as = (uid: string) => ({ Authorization: `Bearer test:${uid}` });

describe('merged backend + agent (HTTP)', () => {
  it('leaves the CRUD backend untouched: health, JSON 404, 401 on /medicines, BAD_JSON', async () => {
    const { api } = makeApp();
    assert.deepEqual((await api.get('/health')).body, { status: 'ok' });
    assert.equal((await api.get('/nope')).body.error.code, 'ROUTE_NOT_FOUND');
    const meds = await api.get('/medicines');
    assert.equal(meds.status, 401);
    assert.equal(meds.body.error.code, 'UNAUTHENTICATED');
    const bad = await api
      .post('/auth/register')
      .set('Content-Type', 'application/json')
      .send('{ not json');
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error.code, 'BAD_JSON');
  });

  it('requires a verified sign-in on /api/agent and on the old /agent path', async () => {
    const { api } = makeApp();
    for (const path of ['/api/agent/chat', '/agent/chat']) {
      const res = await api.post(path).send({ message: 'hi' });
      assert.equal(res.status, 401, path);
      assert.equal(res.body.error.code, 'UNAUTHENTICATED');
      assert.ok(res.headers['x-request-id']);
    }
    // The dev-only mock header is ignored: mock auth is not mounted in the merged app.
    const mock = await api
      .post('/api/agent/chat')
      .set('X-Mock-User-Id', FIXTURE_IDS.patientRamesh)
      .send({ message: 'hi' });
    assert.equal(mock.status, 401);
  });

  it('a signed-in user without a profile gets the backend\'s 403 "finish registration"', async () => {
    const { api } = makeApp();
    const res = await api.post('/api/agent/chat').set(as('not-registered')).send({ message: 'hi' });
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'FORBIDDEN');
    assert.match(res.body.error.message, /register/i);
  });

  it('patient: chat drafts a reminder plan, nothing is written until approval, approval writes one carePlan', async () => {
    const { api, data } = makeApp();
    const chat = await api
      .post('/api/agent/chat')
      .set(as(FIXTURE_IDS.patientRamesh))
      .send({ message: 'Please organise reminders for my medicines' });
    assert.equal(chat.status, 200, JSON.stringify(chat.body));
    assert.equal(chat.body.requiresApproval, true);
    const actionId: string = chat.body.pendingAction.actionId;
    assert.equal(chat.body.pendingAction.patientId, FIXTURE_IDS.patientRamesh);
    assert.equal(data.writes, 0);

    const approve = await api
      .post(`/api/agent/actions/${actionId}/approve`)
      .set(as(FIXTURE_IDS.patientRamesh))
      .send({});
    assert.equal(approve.status, 200, JSON.stringify(approve.body));
    assert.equal(approve.body.action.status, 'COMPLETED');
    assert.equal(approve.body.result.alreadyExecuted, false);
    assert.equal(approve.body.result.requiresPatientDeviceSync, false);
    assert.equal(data.writes, 1);
    const [planId] = [...data.carePlans.keys()];
    assert.equal(approve.body.result.planId, planId);

    const again = await api
      .post(`/api/agent/actions/${actionId}/approve`)
      .set(as(FIXTURE_IDS.patientRamesh))
      .send({});
    assert.ok([200, 409].includes(again.status), `replay status ${again.status}`);
    assert.equal(data.writes, 1); // never twice
  });

  it('patient: rejecting a draft writes nothing', async () => {
    const { api, data } = makeApp();
    const chat = await api
      .post('/api/agent/chat')
      .set(as(FIXTURE_IDS.patientRamesh))
      .send({ message: 'Set up reminders please' });
    const reject = await api
      .post(`/api/agent/actions/${chat.body.pendingAction.actionId}/reject`)
      .set(as(FIXTURE_IDS.patientRamesh))
      .send({ reason: 'Not now' });
    assert.equal(reject.status, 200);
    assert.equal(reject.body.action.status, 'REJECTED');
    assert.equal(data.writes, 0);
  });

  it('caregiver with an APPROVED link gets an adherence summary; an unlinked caregiver is refused', async () => {
    const { api } = makeApp();
    const ok = await api
      .post('/api/agent/chat')
      .set(as(FIXTURE_IDS.caregiverPriya))
      .send({ message: "How was my father's adherence over the last 7 days?" });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.ok(ok.body.summary?.adherence, 'summary.adherence present');

    const denied = await api
      .post('/api/agent/chat')
      .set(as(FIXTURE_IDS.caregiverMeera))
      .send({ message: 'hi' });
    assert.equal(denied.status, 403);
    assert.equal(denied.body.error.code, 'NO_LINKED_PATIENT');

    const other = await api
      .post('/api/agent/chat')
      .set(as(FIXTURE_IDS.caregiverPriya))
      .send({ message: 'hi', patientId: FIXTURE_IDS.patientLakshmi }); // link only PENDING
    assert.equal(other.status, 403);
    assert.equal(other.body.error.code, 'PATIENT_NOT_LINKED');
  });

  it("the agent's own 16 KB body limit and JSON errors still apply (mounted before the global parser)", async () => {
    const { api } = makeApp();
    const big = await api
      .post('/api/agent/chat')
      .set(as(FIXTURE_IDS.patientRamesh))
      .send({ message: 'x'.repeat(20_000) });
    assert.equal(big.status, 413);
    assert.equal(big.body.error.code, 'PAYLOAD_TOO_LARGE');

    const malformed = await api
      .post('/api/agent/chat')
      .set({ ...as(FIXTURE_IDS.patientRamesh), 'Content-Type': 'application/json' })
      .send('{ nope');
    assert.equal(malformed.status, 400);
    assert.equal(malformed.body.error.code, 'VALIDATION_FAILED');

    const missing = await api.post('/api/agent/nope').set(as(FIXTURE_IDS.patientRamesh)).send({});
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, 'NOT_FOUND');
  });
});
