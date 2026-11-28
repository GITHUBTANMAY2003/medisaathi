/** HTTP tests: real Express router on an ephemeral port, mock auth, scripted Gemini. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { MOCK_IDENTITIES } from '../adapters/mockAgentAuth';
import { FIXTURE_IDS } from '../adapters/mock/fixtures';
import express from 'express';

import { type LlmRequest, UnconfiguredLlmClient } from '../core/geminiClient';
import { createAgentModule } from '../index';
import {
  AgentChatResponseSchema,
  ApproveActionResponseSchema,
  ErrorResponseSchema,
  RejectActionResponseSchema,
} from '../core/responseSchema';
import { DemoLlmClient, ScriptedLlmClient } from '../core/scriptedLlmClient';
import { type TestApp, clock, post, startTestApp, testEnv } from './helpers';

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
    const res = await post(app.baseUrl, '/chat', {
      user: MOCK_IDENTITIES.patient,
      body: { message: 'What medicines do I take?' },
    });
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

    const approve = await post(app.baseUrl, `/actions/${actionId}/approve`, {
      user: MOCK_IDENTITIES.caregiver,
      body: {},
    });
    assert.equal(approve.status, 200);
    assert.ok(ApproveActionResponseSchema.safeParse(approve.json).success);
    assert.equal(approve.json.action.status, 'COMPLETED');
    assert.ok(approve.json.action.approvedAt && approve.json.action.executedAt);
    assert.equal(approve.json.action.decidedBy.userId, FIXTURE_IDS.caregiverPriya);
    assert.equal(approve.json.result.requiresPatientDeviceSync, true);

    const replay = await post(app.baseUrl, `/actions/${actionId}/approve`, {
      user: MOCK_IDENTITIES.patient,
    });
    assert.equal(replay.status, 200);
    assert.equal(replay.json.result.alreadyExecuted, true);

    expectError(
      await post(app.baseUrl, `/actions/${actionId}/reject`, {
        user: MOCK_IDENTITIES.patient,
        body: {},
      }),
      409,
      'ACTION_ALREADY_DECIDED',
    );
  });

  it('reject flow', async () => {
    const chat = await post(app.baseUrl, '/chat', {
      user: MOCK_IDENTITIES.patient,
      body: { message: 'set up my reminders' },
    });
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
        expectError(
          await post(app.baseUrl, '/chat', { user: MOCK_IDENTITIES.patient, body }),
          400,
          'VALIDATION_FAILED',
        );
      });
    }
    it('malformed JSON', async () => {
      expectError(
        await post(app.baseUrl, '/chat', { user: MOCK_IDENTITIES.patient, rawBody: '{"message":' }),
        400,
        'VALIDATION_FAILED',
      );
    });
    it('non-UUID action id', async () => {
      expectError(
        await post(app.baseUrl, '/actions/not-a-uuid/approve', { user: MOCK_IDENTITIES.patient }),
        400,
        'VALIDATION_FAILED',
      );
    });
  });

  describe('unauthorized requests', () => {
    it('no identity → 401 (even with an invalid body)', async () => {
      expectError(
        await post(app.baseUrl, '/chat', { rawBody: 'nonsense' }),
        401,
        'UNAUTHENTICATED',
      );
    });
    it('body identity is ignored → 401', async () => {
      expectError(
        await post(app.baseUrl, '/chat', {
          body: { message: 'hi', userId: FIXTURE_IDS.patientRamesh },
        }),
        401,
        'UNAUTHENTICATED',
      );
    });
    it('patient asking about another patient → 403', async () => {
      expectError(
        await post(app.baseUrl, '/chat', {
          user: MOCK_IDENTITIES.patient,
          body: { message: 'hi', patientId: FIXTURE_IDS.patientLakshmi },
        }),
        403,
        'PATIENT_NOT_LINKED',
      );
    });
    it('caregiver with only a PENDING link → 403', async () => {
      expectError(
        await post(app.baseUrl, '/chat', {
          user: MOCK_IDENTITIES.caregiver,
          body: { message: 'hi', patientId: FIXTURE_IDS.patientLakshmi },
        }),
        403,
        'PATIENT_NOT_LINKED',
      );
    });
    it('unlinked caregiver → 403 NO_LINKED_PATIENT', async () => {
      expectError(
        await post(app.baseUrl, '/chat', {
          user: MOCK_IDENTITIES.unlinkedCaregiver,
          body: { message: 'hi' },
        }),
        403,
        'NO_LINKED_PATIENT',
      );
    });
    it('unlinked caregiver cannot approve someone else’s draft → 403', async () => {
      const chat = await post(app.baseUrl, '/chat', {
        user: MOCK_IDENTITIES.patient,
        body: { message: 'set up reminders' },
      });
      expectError(
        await post(app.baseUrl, `/actions/${chat.json.pendingActionId}/approve`, {
          user: MOCK_IDENTITIES.unlinkedCaregiver,
        }),
        403,
        'PATIENT_NOT_LINKED',
      );
    });
    it('unknown action → 404', async () => {
      expectError(
        await post(app.baseUrl, '/actions/00000000-0000-4000-8000-00000000beef/approve', {
          user: MOCK_IDENTITIES.patient,
        }),
        404,
        'ACTION_NOT_FOUND',
      );
    });
    it('unknown route → 404', async () => {
      expectError(
        await post(app.baseUrl, '/nope', { user: MOCK_IDENTITIES.patient }),
        404,
        'NOT_FOUND',
      );
    });
  });
});

describe('agent REST API — identity manipulation and conversations', () => {
  it('upstream req.user, spoofed headers and body fields never change identity', async () => {
    const agent = createAgentModule({
      env: testEnv(),
      clock,
      llm: new DemoLlmClient(),
      log: () => {},
    });
    const app = express();
    app.use((req, _res, next) => {
      // A buggy/hostile upstream layer tries to pre-set a caregiver identity with wide scope.
      (req as express.Request).user = {
        userId: FIXTURE_IDS.caregiverMeera,
        role: 'caregiver',
        linkedPatientIds: [FIXTURE_IDS.patientLakshmi],
        authSource: 'firebase',
      };
      next();
    });
    app.use('/api/agent', agent.router);
    const server = app.listen(0, '127.0.0.1');
    await new Promise((r) => server.once('listening', r));
    const base = `http://127.0.0.1:${(server.address() as import('node:net').AddressInfo).port}/api/agent`;
    try {
      // No mock header → the pre-set identity is discarded → 401.
      expectError(await post(base, '/chat', { body: { message: 'hi' } }), 401, 'UNAUTHENTICATED');
      // Spoofed identity headers are ignored; the verified identity is Ramesh, who cannot see Lakshmi.
      expectError(
        await post(base, '/chat', {
          user: MOCK_IDENTITIES.patient,
          headers: {
            'x-user-id': FIXTURE_IDS.caregiverArjun,
            'x-role': 'caregiver',
            authorization: 'Bearer forged',
          },
          body: { message: 'hi', patientId: FIXTURE_IDS.patientLakshmi },
        }),
        403,
        'PATIENT_NOT_LINKED',
      );
    } finally {
      await new Promise((r) => server.close(r));
    }
  });

  it('conversationId: returned, reusable by the owner, 404 for others, 400 if malformed', async () => {
    const app = await startTestApp({ llm: new DemoLlmClient() });
    try {
      const first = await post(app.baseUrl, '/chat', {
        user: MOCK_IDENTITIES.patient,
        body: { message: 'my medicines?' },
      });
      assert.equal(first.status, 200);
      const conversationId = first.json.conversationId as string;
      const again = await post(app.baseUrl, '/chat', {
        user: MOCK_IDENTITIES.patient,
        body: { message: 'and today?', conversationId },
      });
      assert.equal(again.status, 200);
      assert.equal(again.json.conversationId, conversationId);
      expectError(
        await post(app.baseUrl, '/chat', {
          user: FIXTURE_IDS.patientLakshmi,
          body: { message: 'hi', conversationId },
        }),
        404,
        'CONVERSATION_NOT_FOUND',
      );
      expectError(
        await post(app.baseUrl, '/chat', {
          user: MOCK_IDENTITIES.patient,
          body: { message: 'hi', conversationId: 'abc' },
        }),
        400,
        'VALIDATION_FAILED',
      );
    } finally {
      await app.close();
    }
  });
});

describe('agent REST API — failure modes', () => {
  it('Gemini timeout → 504 LLM_TIMEOUT', async () => {
    const hang = (request: LlmRequest) =>
      new Promise<never>((_r, reject) =>
        request.signal?.addEventListener('abort', () => reject(request.signal!.reason)),
      );
    const app = await startTestApp({
      llm: new ScriptedLlmClient([hang]),
      limits: { overallTimeoutMs: 50 },
    });
    try {
      expectError(
        await post(app.baseUrl, '/chat', {
          user: MOCK_IDENTITIES.patient,
          body: { message: 'hi' },
        }),
        504,
        'LLM_TIMEOUT',
      );
    } finally {
      await app.close();
    }
  });

  it('malformed Gemini replies → 502 LLM_FAILED', async () => {
    const app = await startTestApp({
      llm: new ScriptedLlmClient([{ malformed: true }, { malformed: true }]),
    });
    try {
      expectError(
        await post(app.baseUrl, '/chat', {
          user: MOCK_IDENTITIES.patient,
          body: { message: 'hi' },
        }),
        502,
        'LLM_FAILED',
      );
    } finally {
      await app.close();
    }
  });

  it('missing Gemini API key → 503 LLM_NOT_CONFIGURED', async () => {
    const app = await startTestApp({ llm: new UnconfiguredLlmClient() });
    try {
      expectError(
        await post(app.baseUrl, '/chat', {
          user: MOCK_IDENTITIES.patient,
          body: { message: 'hi' },
        }),
        503,
        'LLM_NOT_CONFIGURED',
      );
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
      const res = await post(app.baseUrl, '/chat', {
        user: MOCK_IDENTITIES.patient,
        body: { message: 'hi' },
      });
      expectError(res, 500, 'INTERNAL_ERROR');
      assert.ok(!JSON.stringify(res.json).includes('SECRET'));
      assert.ok(app.logs.every((l) => !l.includes('SECRET')));
    } finally {
      await app.close();
    }
  });
});
