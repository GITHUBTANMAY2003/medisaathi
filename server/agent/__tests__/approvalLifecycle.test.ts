/** Approval-gated execution: lifecycle, the single execution boundary, and the Phase 3 security tests. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MOCK_IDENTITIES } from '../adapters/mockAgentAuth';
import { FIXTURE_IDS, fixtureMedicines } from '../adapters/mock/fixtures';
import { MockAgentContextService } from '../adapters/mock/mockAgentContextService';
import type { AgentActionRecord, AgentActionStatus, Medicine } from '../core/agent.types';
import { AgentActionService, EXECUTION_LOCK_MS } from '../core/agentActionService';
import { AgentError } from '../core/errors';
import { ApproveActionResponseSchema, PublicAgentActionSchema } from '../core/responseSchema';
import { toPublicAction } from '../core/agentActionService';
import { ScriptedLlmClient } from '../core/scriptedLlmClient';
import { InMemoryAgentActionRepository } from '../persistence/inMemoryAgentActionRepository';
import { NOW, ctxFor, post, startTestApp } from './helpers';

const TTL = 10 * 60 * 1000;
const at = (ms: number) => new Date(NOW.getTime() + ms);
const code = (c: string) => (e: unknown) => e instanceof AgentError && e.code === c;

/** Repository whose next create / transition-to-<status> throws, to simulate storage outages. */
class FaultyRepository extends InMemoryAgentActionRepository {
  failCreate = false;
  failTransitionTo: AgentActionStatus | null = null;

  override async create(action: AgentActionRecord): Promise<void> {
    if (this.failCreate) {
      this.failCreate = false;
      throw new Error('disk full');
    }
    return super.create(action);
  }

  override async transition(
    id: string,
    from: readonly AgentActionStatus[],
    patch: (c: AgentActionRecord) => Partial<AgentActionRecord>,
  ): Promise<AgentActionRecord | null> {
    const current = await this.getById(id);
    if (current && this.failTransitionTo && patch(current).status === this.failTransitionTo) {
      this.failTransitionTo = null;
      throw new Error('connection reset');
    }
    return super.transition(id, from, patch);
  }
}

function setup(options: { medicines?: Medicine[] } = {}) {
  const contextService = new MockAgentContextService(
    options.medicines ? { medicines: options.medicines } : {},
  );
  const repository = new FaultyRepository();
  const service = new AgentActionService({ repository, contextService, ttlMs: TTL });
  return { contextService, repository, service };
}

const decision = (userId: string, now = NOW) => {
  const { patientId: _p, ...rest } = ctxFor(userId, undefined, now);
  return rest;
};

async function proposed(
  s = setup(),
  actor: string = MOCK_IDENTITIES.patient,
  ids = ['med-1', 'med-3'],
) {
  const outcome = await s.service.proposeReminderPlan(
    ctxFor(actor, FIXTURE_IDS.patientRamesh),
    ids,
  );
  assert.ok(outcome.ok);
  return { ...s, actionId: outcome.action.actionId, action: outcome.action };
}

describe('reminder proposal workflow (steps 1–7)', () => {
  it('builds the proposal from saved records only and stores PENDING_APPROVAL', async () => {
    const { action, contextService, repository } = await proposed();
    assert.equal(action.status, 'PENDING_APPROVAL');
    assert.equal(action.actionType, 'CREATE_REMINDER_PLAN');
    assert.equal(action.actorUserId, FIXTURE_IDS.patientRamesh);
    assert.equal(action.patientId, FIXTURE_IDS.patientRamesh);
    assert.equal(action.idempotencyKey, `reminder-plan:${action.actionId}`);
    assert.equal(action.expiresAt, at(TTL).toISOString());
    assert.equal(action.approvedAt, undefined);
    assert.equal(action.executedAt, undefined);
    assert.deepEqual(action.proposedPayload.items, [
      {
        medicineId: 'med-1',
        medicineName: 'Metformin',
        dosage: '500 mg tablet',
        times: ['08:00', '20:00'],
        instructions: 'After food',
      },
      {
        medicineId: 'med-3',
        medicineName: 'Atorvastatin',
        dosage: '10 mg tablet',
        times: ['21:30'],
      },
    ]);
    assert.equal(contextService.executionCount, 0, 'proposing never executes');
    assert.equal(
      (await repository.getByIdempotencyKey(action.idempotencyKey))?.actionId,
      action.actionId,
    );
  });

  it('presents the proposal clearly for review', async () => {
    const { action } = await proposed();
    const pub = toPublicAction(action);
    assert.ok(PublicAgentActionSchema.safeParse(pub).success);
    assert.deepEqual(pub.reviewLines, [
      'Metformin — 500 mg tablet — at 08:00, 20:00 — After food',
      'Atorvastatin — 10 mg tablet — at 21:30',
    ]);
    assert.match(pub.disclaimer, /not a prescription/);
  });

  it('validates completeness: never fills in a missing dosage or bad time', async () => {
    const meds: Medicine[] = [
      ...fixtureMedicines,
      {
        id: 'med-x',
        userId: FIXTURE_IDS.patientRamesh,
        name: 'Nodose',
        dosage: ' ',
        frequency: 'daily',
        prescribedTimes: ['09:00'],
        active: true,
      },
      {
        id: 'med-y',
        userId: FIXTURE_IDS.patientRamesh,
        name: 'Badtime',
        dosage: '1 tablet',
        frequency: 'daily',
        prescribedTimes: ['09:00', '25:99'],
        active: true,
      },
      {
        id: 'med-z',
        userId: FIXTURE_IDS.patientRamesh,
        name: 'Notime',
        dosage: '1 tablet',
        frequency: 'as needed',
        prescribedTimes: [],
        active: true,
      },
    ];
    const { service } = setup({ medicines: meds });
    const outcome = await service.proposeReminderPlan(ctxFor(MOCK_IDENTITIES.patient), [
      'med-x',
      'med-y',
      'med-z',
      'med-8',
      'med-2',
    ]);
    assert.ok(outcome.ok);
    assert.deepEqual(
      outcome.action.proposedPayload.items.map((i) => i.medicineId),
      ['med-2'],
    );
    assert.deepEqual(outcome.excluded, [
      { medicineId: 'med-8', reason: 'NOT_FOUND_OR_INACTIVE' }, // Lakshmi's (and inactive): not visible to Ramesh
      { medicineId: 'med-x', reason: 'MISSING_DOSAGE' },
      { medicineId: 'med-y', reason: 'INVALID_PRESCRIBED_TIME' },
      { medicineId: 'med-z', reason: 'NO_PRESCRIBED_TIMES' },
    ]);
  });

  it('asking for the same draft again reuses the open one instead of creating duplicates', async () => {
    const s = await proposed();
    const again = await s.service.proposeReminderPlan(ctxFor(MOCK_IDENTITIES.patient), [
      'med-3',
      'med-1',
      'med-1',
    ]);
    assert.ok(again.ok && again.reused);
    assert.equal(again.action.actionId, s.actionId);
    assert.equal(s.repository.size(), 1);
  });
});

describe('approval executes exactly once through the adapter (steps 8–12)', () => {
  it('PENDING_APPROVAL → COMPLETED with approvedAt, executedAt and the stored result', async () => {
    const { service, contextService, actionId } = await proposed();
    const { action, result } = await service.approve(
      decision(MOCK_IDENTITIES.caregiver, at(1000)),
      actionId,
    );
    assert.equal(action.status, 'COMPLETED');
    assert.equal(action.approvedAt, at(1000).toISOString());
    assert.equal(action.executedAt, at(1000).toISOString());
    assert.equal(action.approvedByUserId, FIXTURE_IDS.caregiverPriya);
    assert.deepEqual(action.result, result);
    assert.deepEqual(
      action.audit.map((a) => a.event),
      ['PROPOSED', 'APPROVED', 'COMPLETED'],
    );
    assert.equal(result.requiresPatientDeviceSync, true);
    assert.deepEqual(
      result.reminders.map((r) => r.times),
      [['08:00', '20:00'], ['21:30']],
    );
    assert.equal(contextService.executionCount, 1);
    assert.equal(contextService.getExecutedPlans()[0]!.idempotencyKey, action.idempotencyKey);
  });
});

describe('Phase 3 security tests', () => {
  it('1. unauthorized approval (no identity) → 401 over HTTP, nothing executed', async () => {
    const app = await startTestApp({ llm: new ScriptedLlmClient([]) });
    try {
      const outcome = await app.agent.actionService.proposeReminderPlan(
        ctxFor(MOCK_IDENTITIES.patient),
        ['med-1'],
      );
      assert.ok(outcome.ok);
      const res = await post(app.baseUrl, `/actions/${outcome.action.actionId}/approve`, {
        body: {},
      });
      assert.equal(res.status, 401);
      assert.equal(
        (await app.agent.actionRepository.getById(outcome.action.actionId))?.status,
        'PENDING_APPROVAL',
      );
    } finally {
      await app.close();
    }
  });

  it('2. unlinked, pending-link and revoked-link caregivers cannot approve or reject', async () => {
    const { service, contextService, actionId } = await proposed();
    for (const caregiver of [MOCK_IDENTITIES.unlinkedCaregiver, FIXTURE_IDS.caregiverArjun]) {
      await assert.rejects(
        service.approve(decision(caregiver), actionId),
        code('PATIENT_NOT_LINKED'),
      );
      await assert.rejects(
        service.reject(decision(caregiver), actionId),
        code('PATIENT_NOT_LINKED'),
      );
    }
    assert.equal(contextService.executionCount, 0);
  });

  it('3. expired action cannot be approved or rejected and is marked EXPIRED', async () => {
    const { service, repository, contextService, actionId } = await proposed();
    await assert.rejects(
      service.approve(decision(MOCK_IDENTITIES.patient, at(TTL)), actionId),
      code('ACTION_EXPIRED'),
    );
    assert.equal((await repository.getById(actionId))?.status, 'EXPIRED');
    await assert.rejects(
      service.approve(decision(MOCK_IDENTITIES.patient, at(TTL + 5)), actionId),
      code('ACTION_EXPIRED'),
    );
    await assert.rejects(
      service.reject(decision(MOCK_IDENTITIES.patient, at(TTL + 5)), actionId),
      code('ACTION_EXPIRED'),
    );
    assert.equal(contextService.executionCount, 0);
  });

  it('4. duplicate approval replays the stored result without executing again', async () => {
    const { service, contextService, actionId } = await proposed();
    const first = await service.approve(decision(MOCK_IDENTITIES.patient), actionId);
    const second = await service.approve(decision(MOCK_IDENTITIES.patient), actionId);
    assert.equal(first.result.alreadyExecuted, false);
    assert.equal(second.result.alreadyExecuted, true);
    assert.equal(second.result.planId, first.result.planId);
    assert.equal(contextService.executionCount, 1);
  });

  it('5. a rejected action can never be approved; rejecting never executes', async () => {
    const { service, contextService, repository, actionId } = await proposed();
    const rejected = await service.reject(
      decision(MOCK_IDENTITIES.patient),
      actionId,
      'I will ask my doctor first',
    );
    assert.equal(rejected.status, 'REJECTED');
    assert.equal(rejected.rejectionReason, 'I will ask my doctor first');
    assert.equal(
      (await service.reject(decision(MOCK_IDENTITIES.patient), actionId)).status,
      'REJECTED',
    ); // repeat is safe
    await assert.rejects(
      service.approve(decision(MOCK_IDENTITIES.patient), actionId),
      code('ACTION_ALREADY_DECIDED'),
    );
    assert.equal((await repository.getById(actionId))?.status, 'REJECTED');
    assert.equal(contextService.executionCount, 0);
  });

  it('6. a completed action cannot execute again and cannot be rejected', async () => {
    const { service, contextService, actionId } = await proposed();
    await service.approve(decision(MOCK_IDENTITIES.patient), actionId);
    for (let i = 0; i < 3; i += 1) {
      assert.equal(
        (await service.approve(decision(MOCK_IDENTITIES.patient), actionId)).result.alreadyExecuted,
        true,
      );
    }
    await assert.rejects(
      service.reject(decision(MOCK_IDENTITIES.patient), actionId),
      code('ACTION_ALREADY_DECIDED'),
    );
    assert.equal(contextService.executionCount, 1);
  });

  it('7. a modified stored payload is detected, marked FAILED and never executed', async () => {
    const { service, repository, contextService, actionId } = await proposed();
    repository.unsafeOverwriteForTest(actionId, (record) => {
      record.proposedPayload.items[0]!.times = ['03:00']; // tampered timing
    });
    await assert.rejects(
      service.approve(decision(MOCK_IDENTITIES.patient), actionId),
      code('PAYLOAD_MODIFIED'),
    );
    const stored = await repository.getById(actionId);
    assert.equal(stored?.status, 'FAILED');
    assert.equal(stored?.failureCode, 'PAYLOAD_MODIFIED');
    // A retry still fails the integrity check.
    await assert.rejects(
      service.approve(decision(MOCK_IDENTITIES.patient), actionId),
      code('PAYLOAD_MODIFIED'),
    );
    assert.equal(contextService.executionCount, 0);

    const other = await proposed(setup(), MOCK_IDENTITIES.patient, ['med-2']);
    other.repository.unsafeOverwriteForTest(other.actionId, (record) => {
      record.proposedPayload.patientId = FIXTURE_IDS.patientLakshmi; // redirect to another patient
    });
    await assert.rejects(
      other.service.approve(decision(MOCK_IDENTITIES.patient), other.actionId),
      code('PAYLOAD_MODIFIED'),
    );
  });

  it('8. invalid medicine references: unknown ids never become drafts; removed medicines block approval', async () => {
    const { service } = setup();
    const none = await service.proposeReminderPlan(ctxFor(MOCK_IDENTITIES.patient), [
      'med-404',
      'med-4',
    ]);
    assert.equal(none.ok, false); // med-4 belongs to Lakshmi

    const s = await proposed();
    s.contextService.updateMedicineForTest('med-3', { active: false });
    await assert.rejects(
      s.service.approve(decision(MOCK_IDENTITIES.patient), s.actionId),
      code('INVALID_MEDICINE_REFERENCE'),
    );

    const t = await proposed();
    t.contextService.updateMedicineForTest('med-1', { prescribedTimes: ['09:00', '21:00'] }); // prescription changed
    await assert.rejects(
      t.service.approve(decision(MOCK_IDENTITIES.patient), t.actionId),
      code('PLAN_STALE'),
    );
    assert.equal(s.contextService.executionCount + t.contextService.executionCount, 0);
  });

  it('9. a patient cannot approve or reject another patient’s action', async () => {
    const { service, contextService, actionId } = await proposed();
    await assert.rejects(
      service.approve(decision(FIXTURE_IDS.patientLakshmi), actionId),
      code('PATIENT_NOT_LINKED'),
    );
    await assert.rejects(
      service.reject(decision(FIXTURE_IDS.patientGopal), actionId),
      code('PATIENT_NOT_LINKED'),
    );
    assert.equal(contextService.executionCount, 0);
  });

  it('10. repeated execution with the same idempotencyKey is a no-op at the adapter', async () => {
    const { contextService, action } = await proposed();
    const plan = {
      actionId: action.actionId,
      idempotencyKey: action.idempotencyKey,
      patientId: action.patientId,
      timeZone: action.proposedPayload.timeZone,
      approvedByUserId: FIXTURE_IDS.patientRamesh,
      approvedByRole: 'patient' as const,
      items: action.proposedPayload.items.map((i) => ({
        medicineId: i.medicineId,
        times: i.times,
      })),
    };
    const ctx = ctxFor(MOCK_IDENTITIES.patient);
    await contextService.executeApprovedReminderPlan(ctx, plan);
    const again = await contextService.executeApprovedReminderPlan(ctx, plan);
    assert.equal(again.alreadyExecuted, true);
    assert.equal(contextService.executionCount, 1);
  });

  it('11. repository failures are safe: 503, no silent execution, interrupted execution resumes once', async () => {
    const s = setup();
    s.repository.failCreate = true;
    await assert.rejects(
      s.service.proposeReminderPlan(ctxFor(MOCK_IDENTITIES.patient), ['med-1']),
      code('ACTION_STORE_UNAVAILABLE'),
    );
    assert.equal(s.repository.size(), 0);

    const { service, repository, contextService, actionId } = await proposed(s);
    repository.failTransitionTo = 'COMPLETED'; // adapter succeeds, then storing the result fails
    await assert.rejects(
      service.approve(decision(MOCK_IDENTITIES.patient), actionId),
      code('ACTION_STORE_UNAVAILABLE'),
    );
    assert.equal((await repository.getById(actionId))?.status, 'APPROVED');
    assert.equal(contextService.executionCount, 1);

    // While the execution lock is fresh, a retry is refused (another request may still be running).
    await assert.rejects(
      service.approve(decision(MOCK_IDENTITIES.patient, at(1000)), actionId),
      code('ACTION_IN_PROGRESS'),
    );
    // After the lock goes stale, the retry resumes with the SAME idempotencyKey: completes, no second execution.
    const resumed = await service.approve(
      decision(MOCK_IDENTITIES.patient, at(EXECUTION_LOCK_MS + 1000)),
      actionId,
    );
    assert.equal(resumed.action.status, 'COMPLETED');
    assert.equal(resumed.result.alreadyExecuted, true);
    assert.equal(contextService.executionCount, 1);
  });

  it('12. adapter execution failure → FAILED (503); a later approval retries safely', async () => {
    const { service, repository, contextService, actionId } = await proposed();
    contextService.failNext('executeApprovedReminderPlan');
    await assert.rejects(
      service.approve(decision(MOCK_IDENTITIES.patient), actionId),
      code('DATA_SOURCE_UNAVAILABLE'),
    );
    const failed = await repository.getById(actionId);
    assert.equal(failed?.status, 'FAILED');
    assert.equal(failed?.failureCode, 'DATA_SOURCE_UNAVAILABLE');
    assert.equal(contextService.executionCount, 0);

    const retry = await service.approve(decision(MOCK_IDENTITIES.patient), actionId);
    assert.equal(retry.action.status, 'COMPLETED');
    assert.deepEqual(
      retry.action.audit.map((a) => a.event),
      ['PROPOSED', 'APPROVED', 'FAILED', 'APPROVED', 'COMPLETED'],
    );
    assert.equal(contextService.executionCount, 1);
  });

  it('13. concurrent approval attempts execute at most once', async () => {
    const { service, contextService, actionId } = await proposed();
    const attempts = await Promise.allSettled(
      [
        MOCK_IDENTITIES.patient,
        MOCK_IDENTITIES.caregiver,
        MOCK_IDENTITIES.patient,
        MOCK_IDENTITIES.caregiver,
        MOCK_IDENTITIES.patient,
      ].map((who) => service.approve(decision(who), actionId)),
    );
    assert.equal(contextService.executionCount, 1);
    const fulfilled = attempts.filter((a) => a.status === 'fulfilled');
    assert.ok(fulfilled.length >= 1);
    for (const a of attempts) {
      if (a.status === 'rejected') {
        assert.ok(code('ACTION_IN_PROGRESS')(a.reason), String(a.reason));
      }
    }
  });

  it('concurrent approve + reject: exactly one wins, and a reject never executes', async () => {
    const { service, contextService, repository, actionId } = await proposed();
    await Promise.allSettled([
      service.approve(decision(MOCK_IDENTITIES.patient), actionId),
      service.reject(decision(MOCK_IDENTITIES.caregiver), actionId),
    ]);
    const final = (await repository.getById(actionId))!.status;
    assert.ok(final === 'COMPLETED' || final === 'REJECTED', final);
    assert.equal(contextService.executionCount, final === 'COMPLETED' ? 1 : 0);
  });
});

describe('approval over HTTP', () => {
  it('approve response is schema-valid and shows COMPLETED', async () => {
    const app = await startTestApp({
      llm: new ScriptedLlmClient([
        { toolCalls: [{ name: 'propose_reminder_plan', args: { medicineIds: ['med-1'] } }] },
        { text: 'Draft ready for your review.' },
      ]),
    });
    try {
      const chat = await post(app.baseUrl, '/chat', {
        user: MOCK_IDENTITIES.patient,
        body: { message: 'reminders please' },
      });
      assert.equal(chat.json.pendingAction.status, 'PENDING_APPROVAL');
      const res = await post(app.baseUrl, `/actions/${chat.json.pendingAction.actionId}/approve`, {
        user: MOCK_IDENTITIES.patient,
        body: {},
      });
      assert.equal(res.status, 200);
      assert.ok(ApproveActionResponseSchema.safeParse(res.json).success);
      assert.equal(res.json.action.status, 'COMPLETED');
    } finally {
      await app.close();
    }
  });
});
