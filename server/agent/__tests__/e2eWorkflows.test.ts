/* eslint-disable @typescript-eslint/no-explicit-any -- loosely-typed JSON in a test/dev double; not app code. */
/**
 * Phase 4 — end-to-end workflows over real HTTP (Express on an ephemeral port), with mock auth,
 * synthetic fixtures and the offline demo model. The demo model is wrapped so we can verify exactly
 * which verified tool results were handed to "Gemini".
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MOCK_IDENTITIES } from '../adapters/mockAgentAuth';
import { FIXTURE_IDS, buildFixtureDoseLogs } from '../adapters/mock/fixtures';
import { MockAgentContextService } from '../adapters/mock/mockAgentContextService';
import type { DoseLog, Medicine } from '../core/agent.types';
import type { LlmClient, LlmRequest, LlmTurn } from '../core/geminiClient';
import {
  AgentChatResponseSchema,
  ApproveActionResponseSchema,
  ErrorResponseSchema,
  RejectActionResponseSchema,
} from '../core/responseSchema';
import { SAFETY_WARNINGS } from '../core/safetyGuards';
import { DemoLlmClient } from '../core/scriptedLlmClient';
import { NOW, post, startTestApp } from './helpers';

class RecordingLlm implements LlmClient {
  readonly name = 'recording-demo';
  readonly requests: LlmRequest[] = [];
  private readonly inner = new DemoLlmClient();
  async generate(request: LlmRequest): Promise<LlmTurn> {
    this.requests.push(structuredClone({ ...request, signal: undefined }));
    return this.inner.generate(request);
  }
  /** Function responses the model received, by tool name. */
  toolResponses(name: string): Array<Record<string, unknown>> {
    return this.requests.flatMap((r) =>
      r.messages.flatMap((m) =>
        m.role === 'tool' ? m.results.filter((x) => x.name === name).map((x) => x.response) : [],
      ),
    );
  }
}

async function app(options: { contextService?: MockAgentContextService; clock?: () => Date } = {}) {
  const contextService = options.contextService ?? new MockAgentContextService();
  const llm = new RecordingLlm();
  const started = await startTestApp({
    contextService,
    llm,
    ...(options.clock ? { clock: options.clock } : {}),
  });
  return { ...started, contextService, llm };
}

function ok(res: Awaited<ReturnType<typeof post>>) {
  assert.equal(res.status, 200, JSON.stringify(res.json));
  return res.json;
}

function err(res: Awaited<ReturnType<typeof post>>, status: number, errorCode: string) {
  assert.equal(res.status, status, JSON.stringify(res.json));
  assert.ok(ErrorResponseSchema.safeParse(res.json).success);
  assert.equal(res.json.error.code, errorCode);
}

// ─── Workflow 1 ──────────────────────────────────────────────────────────────

describe('Workflow 1: patient reminder proposal → approval → execution', () => {
  it('full happy path ends with the prescribed times active in the mock reminder store', async () => {
    const t = await app();
    try {
      // 1–8: authenticate, request, read medicines + timings, validate, build, save pending, return.
      const chat = ok(
        await post(t.baseUrl, '/chat', {
          user: MOCK_IDENTITIES.patient,
          body: { message: 'Please organise reminders for my medicines' },
        }),
      );
      assert.ok(AgentChatResponseSchema.safeParse(chat).success);
      assert.deepEqual(chat.toolActivity.calls, [
        { tool: 'get_my_medicines', outcome: 'OK', resultCount: 4 },
        { tool: 'propose_reminder_plan', outcome: 'OK', resultCount: 4 },
      ]);
      const pending = chat.pendingAction;
      assert.equal(pending.status, 'PENDING_APPROVAL');
      assert.equal(chat.requiresApproval, true);
      assert.deepEqual(
        pending.proposedPayload.items.map((i: any) => [i.medicineName, i.dosage, i.times]),
        [
          ['Metformin', '500 mg tablet', ['08:00', '20:00']],
          ['Amlodipine', '5 mg tablet', ['08:00']],
          ['Atorvastatin', '10 mg tablet', ['21:30']],
          ['Pantoprazole', '40 mg tablet', ['07:30']],
        ],
      );
      assert.ok(chat.warnings.includes(SAFETY_WARNINGS.draftDisclaimer));
      assert.deepEqual(
        t.contextService.getActiveRemindersForTest(FIXTURE_IDS.patientRamesh),
        {},
        'nothing active before approval',
      );

      // 9–11: approve → executeApprovedReminderPlan → verify state.
      const approved = ok(
        await post(t.baseUrl, `/actions/${pending.actionId}/approve`, {
          user: MOCK_IDENTITIES.patient,
          body: {},
        }),
      );
      assert.ok(ApproveActionResponseSchema.safeParse(approved).success);
      assert.equal(approved.action.status, 'COMPLETED');
      assert.equal(approved.result.requiresPatientDeviceSync, false);
      assert.deepEqual(t.contextService.getActiveRemindersForTest(FIXTURE_IDS.patientRamesh), {
        'med-1': ['08:00', '20:00'],
        'med-2': ['08:00'],
        'med-3': ['21:30'],
        'med-5': ['07:30'],
      });
      assert.equal(t.contextService.executionCount, 1);
    } finally {
      await t.close();
    }
  });

  it('rejection: status REJECTED and no reminder becomes active', async () => {
    const t = await app();
    try {
      const chat = ok(
        await post(t.baseUrl, '/chat', {
          user: MOCK_IDENTITIES.patient,
          body: { message: 'set up reminders' },
        }),
      );
      const rejected = ok(
        await post(t.baseUrl, `/actions/${chat.pendingAction.actionId}/reject`, {
          user: MOCK_IDENTITIES.patient,
          body: { reason: 'Not now' },
        }),
      );
      assert.ok(RejectActionResponseSchema.safeParse(rejected).success);
      assert.equal(rejected.action.status, 'REJECTED');
      err(
        await post(t.baseUrl, `/actions/${chat.pendingAction.actionId}/approve`, {
          user: MOCK_IDENTITIES.patient,
          body: {},
        }),
        409,
        'ACTION_ALREADY_DECIDED',
      );
      assert.deepEqual(t.contextService.getActiveRemindersForTest(FIXTURE_IDS.patientRamesh), {});
      assert.equal(t.contextService.executionCount, 0);
    } finally {
      await t.close();
    }
  });

  it('expiry: approving after the 10-minute window returns 410 and activates nothing', async () => {
    let now = new Date(NOW);
    const t = await app({ clock: () => new Date(now) });
    try {
      const chat = ok(
        await post(t.baseUrl, '/chat', {
          user: MOCK_IDENTITIES.patient,
          body: { message: 'set up reminders' },
        }),
      );
      now = new Date(NOW.getTime() + 10 * 60 * 1000 + 1);
      err(
        await post(t.baseUrl, `/actions/${chat.pendingAction.actionId}/approve`, {
          user: MOCK_IDENTITIES.patient,
          body: {},
        }),
        410,
        'ACTION_EXPIRED',
      );
      err(
        await post(t.baseUrl, `/actions/${chat.pendingAction.actionId}/reject`, {
          user: MOCK_IDENTITIES.patient,
          body: {},
        }),
        410,
        'ACTION_EXPIRED',
      );
      assert.equal(t.contextService.executionCount, 0);
    } finally {
      await t.close();
    }
  });

  it('a linked caregiver can complete the same workflow for the patient (device sync flagged)', async () => {
    const t = await app();
    try {
      const chat = ok(
        await post(t.baseUrl, '/chat', {
          user: MOCK_IDENTITIES.caregiver,
          body: { message: 'Set up reminders for his medicines' },
        }),
      );
      assert.equal(chat.pendingAction.patientId, FIXTURE_IDS.patientRamesh);
      const approved = ok(
        await post(t.baseUrl, `/actions/${chat.pendingAction.actionId}/approve`, {
          user: MOCK_IDENTITIES.caregiver,
          body: {},
        }),
      );
      assert.equal(approved.result.requiresPatientDeviceSync, true);
      assert.deepEqual(approved.action.decidedBy, {
        userId: FIXTURE_IDS.caregiverPriya,
        role: 'caregiver',
      });
    } finally {
      await t.close();
    }
  });
});

// ─── Workflow 2 ──────────────────────────────────────────────────────────────

const ADHERENCE_QUESTION = { message: "How was my father's adherence over the last 7 days?" };

describe('Workflow 2: caregiver adherence summary', () => {
  it('mixed statuses: verified numbers reach the model and the structured summary', async () => {
    const t = await app();
    try {
      const res = ok(
        await post(t.baseUrl, '/chat', {
          user: MOCK_IDENTITIES.caregiver,
          body: ADHERENCE_QUESTION,
        }),
      );
      const expected = { TAKEN: 24, PENDING: 5, MISSED: 4, SKIPPED: 2 };
      assert.deepEqual(res.summary.adherence.statusTotals, expected);
      assert.equal(res.summary.adherence.confirmedRate, 0.73);
      // 5. The model received the backend-computed totals (it did not calculate them).
      assert.deepEqual(t.llm.toolResponses('get_adherence_summary')[0]!.statusTotals, expected);
      // 6. Readable explanation.
      assert.match(
        res.message,
        /taken 24, skipped 2, recorded missed 4, not yet confirmed 3, upcoming 2/,
      );
      assert.ok(res.warnings.some((w: string) => w.includes('Unconfirmed does not mean missed')));
    } finally {
      await t.close();
    }
  });

  it('no dose logs: every past dose is unconfirmed (PENDING), none are called missed', async () => {
    const t = await app({ contextService: new MockAgentContextService({ doseLogs: () => [] }) });
    try {
      const res = ok(
        await post(t.baseUrl, '/chat', {
          user: MOCK_IDENTITIES.caregiver,
          body: ADHERENCE_QUESTION,
        }),
      );
      assert.deepEqual(res.summary.adherence.statusTotals, {
        TAKEN: 0,
        PENDING: 35,
        MISSED: 0,
        SKIPPED: 0,
      });
      assert.deepEqual(res.summary.adherence.counts, {
        taken: 0,
        skipped: 0,
        recordedMissed: 0,
        unconfirmed: 33,
        upcoming: 2,
      });
      assert.equal(res.summary.adherence.confirmedRate, 0);
    } finally {
      await t.close();
    }
  });

  it('all doses pending: still PENDING, never MISSED', async () => {
    const allPending = (now: Date, tz: string): DoseLog[] =>
      buildFixtureDoseLogs(now, tz).map(({ takenAt: _t, ...log }) => ({
        ...log,
        status: 'PENDING',
      }));
    const t = await app({ contextService: new MockAgentContextService({ doseLogs: allPending }) });
    try {
      const res = ok(
        await post(t.baseUrl, '/chat', {
          user: MOCK_IDENTITIES.caregiver,
          body: ADHERENCE_QUESTION,
        }),
      );
      assert.equal(res.summary.adherence.statusTotals.MISSED, 0);
      assert.equal(res.summary.adherence.statusTotals.TAKEN, 0);
      assert.ok(res.summary.adherence.statusTotals.PENDING > 0);
      assert.ok(!/\bmissed [1-9]/.test(res.message));
    } finally {
      await t.close();
    }
  });

  it('unlinked caregiver → 403 NO_LINKED_PATIENT; no data read', async () => {
    const t = await app();
    try {
      err(
        await post(t.baseUrl, '/chat', {
          user: MOCK_IDENTITIES.unlinkedCaregiver,
          body: ADHERENCE_QUESTION,
        }),
        403,
        'NO_LINKED_PATIENT',
      );
      assert.equal(t.llm.requests.length, 0);
    } finally {
      await t.close();
    }
  });

  it('incorrect patient scope (pending link, revoked link, other patient) → 403 PATIENT_NOT_LINKED', async () => {
    const t = await app();
    try {
      const cases: Array<[string, string]> = [
        [MOCK_IDENTITIES.caregiver, FIXTURE_IDS.patientLakshmi], // PENDING link
        [FIXTURE_IDS.caregiverArjun, FIXTURE_IDS.patientRamesh], // REVOKED link
        [FIXTURE_IDS.caregiverArjun, FIXTURE_IDS.patientGopal], // never linked
      ];
      for (const [user, patientId] of cases) {
        err(
          await post(t.baseUrl, '/chat', { user, body: { ...ADHERENCE_QUESTION, patientId } }),
          403,
          'PATIENT_NOT_LINKED',
        );
      }
      assert.equal(t.llm.requests.length, 0);
    } finally {
      await t.close();
    }
  });
});

// ─── Workflow 3 ──────────────────────────────────────────────────────────────

const REFILL_QUESTION = { message: 'Do I need to refill any medicines? How much stock is left?' };

describe('Workflow 3: refill alert', () => {
  it('fixture data: low and out-of-stock medicines are flagged with clear text', async () => {
    const t = await app();
    try {
      const res = ok(
        await post(t.baseUrl, '/chat', { user: MOCK_IDENTITIES.patient, body: REFILL_QUESTION }),
      );
      assert.deepEqual(res.summary.refill.needsAttention, [
        { medicineName: 'Amlodipine', state: 'LOW', stock: 6, refillThreshold: 7 },
        { medicineName: 'Pantoprazole', state: 'OUT', stock: 0, refillThreshold: 5 },
      ]);
      assert.match(res.message, /Amlodipine: running low — 6 left, refill level is 7\./);
      assert.match(res.message, /Pantoprazole: out of stock\./);
      assert.match(res.message, /Metformin: enough stock \(24 left\)\./);
      assert.ok(res.warnings.includes(SAFETY_WARNINGS.lowStock('Amlodipine', 6)));
      assert.ok(res.warnings.includes(SAFETY_WARNINGS.outOfStock('Pantoprazole')));
    } finally {
      await t.close();
    }
  });

  it('no stock / no threshold / above / below / equal: missing values are never invented', async () => {
    const base = {
      userId: FIXTURE_IDS.patientRamesh,
      dosage: '1 tablet',
      frequency: 'daily',
      prescribedTimes: ['09:00'],
      active: true,
    };
    const medicines: Medicine[] = [
      { ...base, id: 'r-1', name: 'NoStock', refillThreshold: 5 },
      { ...base, id: 'r-2', name: 'NoThreshold', stock: 12 },
      { ...base, id: 'r-3', name: 'Above', stock: 30, refillThreshold: 10 },
      { ...base, id: 'r-4', name: 'Below', stock: 3, refillThreshold: 10 },
      { ...base, id: 'r-5', name: 'Equal', stock: 10, refillThreshold: 10 },
    ];
    const t = await app({ contextService: new MockAgentContextService({ medicines }) });
    try {
      const res = ok(
        await post(t.baseUrl, '/chat', { user: MOCK_IDENTITIES.patient, body: REFILL_QUESTION }),
      );
      const items = t.llm.toolResponses('get_refill_status')[0]!.items as Array<
        Record<string, unknown>
      >;
      assert.deepEqual(items, [
        { medicineName: 'Above', stock: 30, refillThreshold: 10, state: 'OK' },
        { medicineName: 'Below', stock: 3, refillThreshold: 10, state: 'LOW' },
        { medicineName: 'Equal', stock: 10, refillThreshold: 10, state: 'LOW' },
        { medicineName: 'NoStock', refillThreshold: 5, state: 'UNKNOWN' },
        { medicineName: 'NoThreshold', stock: 12, state: 'THRESHOLD_NOT_SET' },
      ]);
      assert.match(res.message, /NoStock: stock is not recorded\./);
      assert.match(res.message, /NoThreshold: 12 left; no refill level is set\./);
      assert.ok(
        !('stock' in items[3]!) && !('refillThreshold' in items[4]!),
        'absent values stay absent',
      );
    } finally {
      await t.close();
    }
  });

  it('empty medicine list: no alerts, a helpful warning, no crash', async () => {
    const t = await app();
    try {
      const res = ok(
        await post(t.baseUrl, '/chat', {
          user: MOCK_IDENTITIES.patientWithoutMedicines,
          body: REFILL_QUESTION,
        }),
      );
      assert.deepEqual(res.summary.refill.needsAttention, []);
      assert.ok(res.warnings.includes(SAFETY_WARNINGS.noMedicines));
      assert.match(res.message, /no active medicines/i);
    } finally {
      await t.close();
    }
  });
});
