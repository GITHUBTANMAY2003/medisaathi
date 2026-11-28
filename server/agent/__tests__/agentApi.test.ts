/** HTTP tests: real Express router on an ephemeral port, mock auth, scripted Gemini. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { MOCK_IDENTITIES } from '../adapters/mockAgentAuth';
import { FIXTURE_IDS } from '../adapters/mock/fixtures';
import { UnconfiguredLlmClient } from '../core/geminiClient';
import {
  AgentChatResponseSchema,
  ApproveActionResponseSchema,
  ErrorResponseSchema,
  RejectActionResponseSchema,
} from '../core/responseSchema';
import { DemoLlmClient, ScriptedLlmClient } from '../core/scriptedLlmClient';
import { type TestApp, post, startTestApp } from './helpers';

function expectError(res: Awaited<ReturnType<typeof post>>, status: number, errorCode: string) {
  assert.equal(res.status, status, JSON.stringify(res.json));
  assert.ok(ErrorResponseSchema.safeParse(res.json).success, 'error envelope shape');
  assert.equal(res.json.error.code, errorCode);
  assert.equal(res.json.error.requestId, res.headers.get('x-request-id'));
}

describe('agent REST API', () => {
  let app: TestApp;
  before(async () => {
    app = await startTestApp({ llm: new DemoLlmClient() });
  });
  after(() => app.close());

  it('POST /chat (patient) returns a validated response', async () => {
    const res = await post(app.baseUrl, '/chat', { user: MOCK_IDENTITIES.patient, body: { message: 'What medicines do I take?' } });
    assert.equal(res.status, 200);
    assert.ok(AgentChatResponseSchema.safeParse(res.json).success);
    assert.match(res.json.message, /Metformin/);
    assert.equal(res.headers.get('x-agent-auth-mode'), 'mock');
  });

  it('full approval flow: caregiver proposes, approves, replay is idempotent', async () => {
    const chat = await post(app.baseUrl, '/chat', {
      user: MOCK_IDENTITIES.caregiver,
      body: { message: 'Please set up reminders for his medicines' },
    });
    assert.equal(chat.status, 200);
    assert.equal(chat.json.requiresApproval, true);
    const actionId = chat.json.pendingActionId as string;
    assert.equal(chat.json.actions[0].patientId, FIXTURE_IDS.patientRamesh);

    const approve = await post(app.baseUrl, `/actions/${actionId}/approve`, { user: MOCK_IDENTITIES.caregiver, body: {} });
    assert.equal(approve.status, 200);
    assert.ok(ApproveActionResponseSchema.safeParse(approve.json).success);
    assert.equal(approve.json.action.status, 'APPROVED');
    assert.equal(approve.json.action.decidedBy.userId, FIXTURE_IDS.caregiverPriya);
    assert.equal(approve.json.result.requiresPatientDeviceSync, true);

    const replay = await post(app.baseUrl, `/actions/${actionId}/approve`, { user: MOCK_IDENTITIES.patient });
    assert.equal(replay.status, 200);
    assert.equal(replay.json.result.alreadyExecuted, true);

    expectError(await post(app.baseUrl, `/actions/${actionId}/reject`, { user: MOCK_IDENTITIES.patient, body: {} }), 409, 'ACTION_ALREADY_DECIDED');
  });

  it('reject flow', async () => {
    const chat = await post(app.baseUrl, '/chat', { user: MOCK_IDENTITIES.patient, body: { message: 'set up my reminders' } });
    const res = await post(app.baseUrl, `/actions/${chat.json.pendingActionId}/reject`, {
      user: MOCK_IDENTITIES.patient,
      body: { reason: 'I will ask my doctor first' },
    });
    assert.equal(res.status, 200);
    assert.ok(RejectActionResponseSchema.safeParse(res.json).success);
    assert.equal(res.json.action.status, 'REJECTED');
  });

  describe('invalid chat requests → 400', () => {
    const cases: Array<[string, unknown]> = [
      ['empty message', { message: '   ' }],
      ['missing message', {}],
      ['too long', { message: 'x'.repeat(1001) }],
      ['unknown field', { message: 'hi', userId: FIXTURE_IDS.patientLakshmi }],
      ['wrong type', { message: 42 }],
    ];
    for (const [label, body] of cases) {
      it(label, async () => {
        expectError(await post(app.baseUrl, '/chat', { user: MOCK_IDENTITIES.patient, body }), 400, 'VALIDATION_FAILED');
      });
    }
    it('malformed JSON', async () => {
      expectError(await post(app.baseUrl, '/chat', { user: MOCK_IDENTITIES.patient, rawBody: '{"message":' }), 400, 'VALIDATION_FAILED');
    });
    it('non-UUID action id', async () => {
      expectError(await post(app.baseUrl, '/actions/not-a-uuid/approve', { user: MOCK_IDENTITIES.patient }), 400, 'VALIDATION_FAILED');
    });
  });

  describe('unauthorized requests', () => {
    it('no identity → 401 (even with an invalid body)', async () => {
      expectError(await post(app.baseUrl, '/chat', { rawBody: 'nonsense' }), 401, 'UNAUTHENTICATED');
    });
    it('body identity is ignored → 401', async () => {
      expectError(await post(app.baseUrl, '/chat', { body: { message: 'hi', userId: FIXTURE_IDS.patientRamesh } }), 401, 'UNAUTHENTICATED');
    });
    it('patient asking about another patient → 403', async () => {
      expectError(
        await post(app.baseUrl, '/chat', { user: MOCK_IDENTITIES.patient, body: { message: 'hi', patientId: FIXTURE_IDS.patientLakshmi } }),
        403,
        'PATIENT_NOT_LINKED',
      );
    });
    it('caregiver with only a PENDING link → 403', async () => {
      expectError(
        await post(app.baseUrl, '/chat', { user: MOCK_IDENTITIES.caregiver, body: { message: 'hi', patientId: FIXTURE_IDS.patientLakshmi } }),
        403,
        'PATIENT_NOT_LINKED',
      );
    });
    it('unlinked caregiver → 403 NO_LINKED_PATIENT', async () => {
      expectError(await post(app.baseUrl, '/chat', { user: MOCK_IDENTITIES.unlinkedCaregiver, body: { message: 'hi' } }), 403, 'NO_LINKED_PATIENT');
    });
    it('unlinked caregiver cannot approve someone else’s draft → 403', async () => {
      const chat = await post(app.baseUrl, '/chat', { user: MOCK_IDENTITIES.patient, body: { message: 'set up reminders' } });
      expectError(
        await post(app.baseUrl, `/actions/${chat.json.pendingActionId}/approve`, { user: MOCK_IDENTITIES.unlinkedCaregiver }),
        403,
        'PATIENT_NOT_LINKED',
      );
    });
    it('unknown action → 404', async () => {
      expectError(
        await post(app.baseUrl, '/actions/00000000-0000-4000-8000-00000000beef/approve', { user: MOCK_IDENTITIES.patient }),
        404,
        'ACTION_NOT_FOUND',
      );
    });
    it('unknown route → 404', async () => {
      expectError(await post(app.baseUrl, '/nope', { user: MOCK_IDENTITIES.patient }), 404, 'NOT_FOUND');
    });
  });
});

describe('agent REST API — failure modes', () => {
  it('missing Gemini API key → 503 LLM_NOT_CONFIGURED', async () => {
    const app = await startTestApp({ llm: new UnconfiguredLlmClient() });
    try {
      expectError(await post(app.baseUrl, '/chat', { user: MOCK_IDENTITIES.patient, body: { message: 'hi' } }), 503, 'LLM_NOT_CONFIGURED');
    } finally {
      await app.close();
    }
  });

  it('unexpected errors → 500 with a generic message; internal text is not exposed or logged', async () => {
    const app = await startTestApp({
      llm: new ScriptedLlmClient([
        () => {
          throw new Error('SECRET internal detail about Ramesh');
        },
      ]),
    });
    try {
      const res = await post(app.baseUrl, '/chat', { user: MOCK_IDENTITIES.patient, body: { message: 'hi' } });
      expectError(res, 500, 'INTERNAL_ERROR');
      assert.ok(!JSON.stringify(res.json).includes('SECRET'));
      assert.ok(app.logs.every((l) => !l.includes('SECRET')));
    } finally {
      await app.close();
    }
  });
});
