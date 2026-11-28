/**
 * The real (Firestore-backed) adapter must pass the same contract as the mock adapter, and must
 * produce identical numbers from identical data. Runs offline: the four firestoreService functions
 * are replaced by an in-memory source seeded with the agent's fixtures.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MockAgentContextService } from '../../../agent/adapters/mock/mockAgentContextService';
import { FIXTURE_IDS } from '../../../agent/adapters/mock/fixtures';
import { runAgentContextServiceContract } from '../../../agent/__tests__/contract/agentContextService.contract';
import { NOW, ctxFor } from '../../../agent/__tests__/helpers';
import { AgentError } from '../../../agent/core/errors';
import {
  FirestoreAgentContextService,
  toAgentDoseLog,
  toAgentMedicine,
} from '../firestoreAgentContextService';
import type { DoseStatus } from '../../shared/types';
import { createFakeDataSource } from './fakeDataSource';

const quiet = () => {};
const make = () => {
  const data = createFakeDataSource(() => NOW);
  return { data, service: new FirestoreAgentContextService({ dataSource: data, log: quiet }) };
};

runAgentContextServiceContract(
  'FirestoreAgentContextService (in-memory data source)',
  () => make().service,
);

describe('FirestoreAgentContextService parity with the mock adapter', () => {
  for (const who of [
    FIXTURE_IDS.patientRamesh,
    FIXTURE_IDS.patientLakshmi,
    FIXTURE_IDS.patientGopal,
  ]) {
    it(`same medicines, schedule, adherence and refill numbers for ${who}`, async () => {
      const real = make().service;
      const mock = new MockAgentContextService();
      const ctx = ctxFor(who);
      const byId = <T extends { id: string }>(list: T[]) =>
        [...list].sort((a, b) => a.id.localeCompare(b.id));
      assert.deepEqual(byId(await real.getMyMedicines(ctx)), byId(await mock.getMyMedicines(ctx)));
      assert.deepEqual(await real.getTodaySchedule(ctx), await mock.getTodaySchedule(ctx));
      assert.deepEqual(
        await real.getAdherenceSummary(ctx, 'today'),
        await mock.getAdherenceSummary(ctx, 'today'),
      );
      assert.deepEqual(
        await real.getAdherenceSummary(ctx, 'last_7_days'),
        await mock.getAdherenceSummary(ctx, 'last_7_days'),
      );
      assert.deepEqual(await real.getRefillStatus(ctx), await mock.getRefillStatus(ctx));
    });
  }

  it('a caregiver reads only an APPROVED patient', async () => {
    const { service } = make();
    const meds = await service.getMyMedicines(
      ctxFor(FIXTURE_IDS.caregiverPriya, FIXTURE_IDS.patientRamesh),
    );
    assert.ok(meds.length > 0);
    await assert.rejects(
      service.getMyMedicines(ctxFor(FIXTURE_IDS.caregiverPriya, FIXTURE_IDS.patientLakshmi)), // link is PENDING
      (e: unknown) => e instanceof AgentError && e.code === 'PATIENT_NOT_LINKED',
    );
  });
});

describe('FirestoreAgentContextService mapping and writes', () => {
  it('stored medicines without a refill threshold report THRESHOLD_NOT_SET (no invented default)', () => {
    const med = toAgentMedicine({
      id: 'm1',
      userId: 'p1',
      name: 'Metformin',
      dosage: '500 mg',
      frequency: 'Twice daily',
      prescribedTimes: ['08:00', '20:00'],
      stock: 10,
    });
    assert.equal(med.active, true);
    assert.equal(med.refillThreshold, undefined);
    assert.equal(med.stock, 10);
  });

  it('unknown or legacy statuses (old SNOOZED logs) count as PENDING, never as taken or missed', () => {
    const log = toAgentDoseLog({
      id: 'l1',
      userId: 'p1',
      medicineId: 'm1',
      scheduledTime: '2026-11-28T02:30:00.000Z',
      // Written before SNOOZED was removed from DOSE_STATUSES; the type no longer allows it.
      status: 'SNOOZED' as unknown as DoseStatus,
    });
    assert.equal(log.status, 'PENDING');
  });

  it('writes exactly one carePlans document per draft, keyed by the idempotency key', async () => {
    const { data, service } = make();
    const ctx = ctxFor(FIXTURE_IDS.caregiverPriya, FIXTURE_IDS.patientRamesh);
    const plan = {
      actionId: '00000000-0000-4000-8000-0000000000aa',
      idempotencyKey: 'reminder-plan:integration-1',
      patientId: FIXTURE_IDS.patientRamesh,
      timeZone: 'Asia/Kolkata',
      approvedByUserId: FIXTURE_IDS.caregiverPriya,
      approvedByRole: 'caregiver' as const,
      items: [{ medicineId: 'med-1', times: ['20:00', '08:00'] }],
    };
    const [a, b] = await Promise.all([
      service.executeApprovedReminderPlan(ctx, plan),
      service.executeApprovedReminderPlan(ctx, plan),
    ]);
    assert.equal(data.writes, 1);
    assert.equal(a.planId, b.planId);
    assert.equal(a.planId, 'reminder-plan:integration-1');
    assert.equal([a.alreadyExecuted, b.alreadyExecuted].filter(Boolean).length, 1);
    assert.equal(a.requiresPatientDeviceSync, true); // a caregiver approved
    const stored = data.carePlans.get('reminder-plan:integration-1')!;
    assert.equal(stored.userId, FIXTURE_IDS.patientRamesh);
    assert.equal(stored.source, 'AI_AGENT_APPROVED');
  });

  it('a Firestore outage becomes DATA_SOURCE_UNAVAILABLE and leaks nothing', async () => {
    const data = createFakeDataSource(() => NOW);
    data.listMedicines = async () => {
      throw new Error('PERMISSION_DENIED patient Ramesh secret detail');
    };
    const lines: string[] = [];
    const service = new FirestoreAgentContextService({
      dataSource: data,
      log: (l) => lines.push(l),
    });
    await assert.rejects(
      service.getRefillStatus(ctxFor(FIXTURE_IDS.patientRamesh)),
      (e: unknown) =>
        e instanceof AgentError &&
        e.code === 'DATA_SOURCE_UNAVAILABLE' &&
        !e.message.includes('Ramesh'),
    );
    assert.ok(lines.every((l) => !l.includes('Ramesh') && !l.includes('secret')));
  });
});
