import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MOCK_IDENTITIES } from '../adapters/mockAgentAuth';
import { FIXTURE_IDS } from '../adapters/mock/fixtures';
import { MockAgentContextService } from '../adapters/mock/mockAgentContextService';
import { AgentActionService } from '../core/agentActionService';
import { AgentError } from '../core/errors';
import { InMemoryPendingActionStore } from '../persistence/inMemoryPendingActionStore';
import { NOW, ctxFor } from './helpers';

const TTL = 10 * 60 * 1000;

function setup() {
  const contextService = new MockAgentContextService();
  const store = new InMemoryPendingActionStore();
  const service = new AgentActionService({ store, contextService, ttlMs: TTL });
  return { contextService, store, service };
}

const code = (c: string) => (e: unknown) => e instanceof AgentError && e.code === c;
const decision = (userId: string, now = NOW) => {
  const { patientId: _ignored, ...rest } = ctxFor(userId, undefined, now);
  return rest;
};

describe('propose_reminder_plan backend', () => {
  it('builds times from the prescription and stores PENDING_APPROVAL only', async () => {
    const { service, contextService } = setup();
    const outcome = await service.proposeReminderPlan(ctxFor(MOCK_IDENTITIES.patient), ['med-1', 'med-2', 'med-404']);
    assert.ok(outcome.ok);
    assert.equal(outcome.action.status, 'PENDING_APPROVAL');
    assert.deepEqual(outcome.action.plan.items.map((i) => [i.medicineId, i.times]), [['med-1', ['08:00', '20:00']], ['med-2', ['08:00']]]);
    assert.deepEqual(outcome.excluded, [{ medicineId: 'med-404', reason: 'NOT_FOUND_OR_INACTIVE' }]);
    assert.equal(contextService.getExecutedPlans().length, 0, 'nothing executed by a proposal');
  });

  it('records actor and patient when a linked caregiver proposes', async () => {
    const { service } = setup();
    const outcome = await service.proposeReminderPlan(ctxFor(MOCK_IDENTITIES.caregiver, FIXTURE_IDS.patientRamesh), ['med-3']);
    assert.ok(outcome.ok);
    assert.equal(outcome.action.actorUserId, FIXTURE_IDS.caregiverPriya);
    assert.equal(outcome.action.actorRole, 'caregiver');
    assert.equal(outcome.action.patientId, FIXTURE_IDS.patientRamesh);
  });

  it('unlinked caregiver cannot propose', async () => {
    const { service } = setup();
    await assert.rejects(
      service.proposeReminderPlan(ctxFor(MOCK_IDENTITIES.unlinkedCaregiver, FIXTURE_IDS.patientRamesh), ['med-1']),
      code('PATIENT_NOT_LINKED'),
    );
  });
});

describe('approve / reject lifecycle', () => {
  async function proposed() {
    const s = setup();
    const outcome = await s.service.proposeReminderPlan(ctxFor(MOCK_IDENTITIES.patient), ['med-1']);
    assert.ok(outcome.ok);
    return { ...s, actionId: outcome.action.actionId };
  }

  it('linked caregiver approves a patient proposal; both actors recorded; device sync flagged', async () => {
    const { service, contextService, actionId } = await proposed();
    const { action, result } = await service.approve(decision(MOCK_IDENTITIES.caregiver), actionId);
    assert.equal(action.status, 'APPROVED');
    assert.equal(action.actorUserId, FIXTURE_IDS.patientRamesh);
    assert.equal(action.decidedByUserId, FIXTURE_IDS.caregiverPriya);
    assert.equal(result.requiresPatientDeviceSync, true);
    assert.equal(contextService.getExecutedPlans().length, 1);
  });

  it('approving twice replays the stored result without executing again', async () => {
    const { service, contextService, actionId } = await proposed();
    await service.approve(decision(MOCK_IDENTITIES.patient), actionId);
    const replay = await service.approve(decision(MOCK_IDENTITIES.patient), actionId);
    assert.equal(replay.result.alreadyExecuted, true);
    assert.equal(contextService.getExecutedPlans().length, 1);
  });

  it('concurrent approvals execute exactly once', async () => {
    const { service, contextService, actionId } = await proposed();
    const results = await Promise.allSettled([
      service.approve(decision(MOCK_IDENTITIES.patient), actionId),
      service.approve(decision(MOCK_IDENTITIES.patient), actionId),
    ]);
    assert.ok(results.some((r) => r.status === 'fulfilled'));
    assert.equal(contextService.getExecutedPlans().length, 1);
  });

  it('unlinked or revoked caregivers get PATIENT_NOT_LINKED', async () => {
    const { service, actionId } = await proposed();
    await assert.rejects(service.approve(decision(MOCK_IDENTITIES.unlinkedCaregiver), actionId), code('PATIENT_NOT_LINKED'));
    await assert.rejects(service.reject(decision(FIXTURE_IDS.caregiverArjun), actionId), code('PATIENT_NOT_LINKED'));
  });

  it('expired drafts cannot be approved', async () => {
    const { service, store, actionId } = await proposed();
    const later = new Date(NOW.getTime() + TTL + 1);
    await assert.rejects(service.approve(decision(MOCK_IDENTITIES.patient, later), actionId), code('ACTION_EXPIRED'));
    assert.equal((await store.get(actionId))?.status, 'EXPIRED');
  });

  it('a medicine edited after proposal makes the plan stale', async () => {
    const { service, contextService, actionId } = await proposed();
    contextService.updateMedicineForTest('med-1', { prescribedTimes: ['09:00', '21:00'] });
    await assert.rejects(service.approve(decision(MOCK_IDENTITIES.patient), actionId), code('PLAN_STALE'));
    assert.equal(contextService.getExecutedPlans().length, 0);
  });

  it('reject is idempotent, and a rejected action cannot be approved', async () => {
    const { service, actionId } = await proposed();
    const first = await service.reject(decision(MOCK_IDENTITIES.patient), actionId, 'Not now');
    const again = await service.reject(decision(MOCK_IDENTITIES.patient), actionId);
    assert.equal(first.status, 'REJECTED');
    assert.equal(again.status, 'REJECTED');
    await assert.rejects(service.approve(decision(MOCK_IDENTITIES.patient), actionId), code('ACTION_ALREADY_DECIDED'));
  });

  it('execution failure is recorded and can be retried', async () => {
    const { service, contextService, store, actionId } = await proposed();
    contextService.failNext('executeApprovedReminderPlan');
    await assert.rejects(service.approve(decision(MOCK_IDENTITIES.patient), actionId), code('DATA_SOURCE_UNAVAILABLE'));
    assert.equal((await store.get(actionId))?.status, 'EXECUTION_FAILED');
    const retry = await service.approve(decision(MOCK_IDENTITIES.patient), actionId);
    assert.equal(retry.action.status, 'APPROVED');
  });

  it('unknown action → ACTION_NOT_FOUND', async () => {
    const { service } = setup();
    await assert.rejects(
      service.approve(decision(MOCK_IDENTITIES.patient), '00000000-0000-4000-8000-00000000dead'),
      code('ACTION_NOT_FOUND'),
    );
  });
});
