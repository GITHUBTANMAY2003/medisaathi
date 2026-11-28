import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createAgentContextService } from '../adapters/agentContextService';
import { MOCK_IDENTITIES } from '../adapters/mockAgentAuth';
import { FIXTURE_IDS, buildFixtureDoseLogs } from '../adapters/mock/fixtures';
import { MockAgentContextService } from '../adapters/mock/mockAgentContextService';
import { AgentError } from '../core/errors';
import { NOW, TZ, ctxFor } from './helpers';
import { runAgentContextServiceContract } from './contract/agentContextService.contract';

runAgentContextServiceContract('MockAgentContextService', () => new MockAgentContextService());

describe('patient data retrieval (mock adapter)', () => {
  const service = createAgentContextService();
  const ramesh = ctxFor(MOCK_IDENTITIES.patient);

  it('returns the patient’s active medicines only', async () => {
    const meds = await service.getMyMedicines(ramesh);
    assert.deepEqual(meds.map((m) => m.id).sort(), ['med-1', 'med-2', 'med-3', 'med-5']);
    assert.ok(meds.every((m) => m.userId === FIXTURE_IDS.patientRamesh && m.active));
  });

  it('filters out inactive medicines (Lakshmi’s Vitamin B12)', async () => {
    const meds = await service.getMyMedicines(ctxFor(FIXTURE_IDS.patientLakshmi));
    assert.deepEqual(meds.map((m) => m.name).sort(), [
      'Calcium with Vitamin D3',
      'Levothyroxine',
      'Losartan',
    ]);
  });

  it("today's schedule: confirmed, unconfirmed (not missed) and upcoming", async () => {
    const schedule = await service.getTodaySchedule(ramesh);
    assert.equal(schedule.date, '2026-11-28');
    assert.deepEqual(
      schedule.entries.map((e) => `${e.localTime} ${e.medicineName} ${e.status}`),
      [
        '07:30 Pantoprazole TAKEN',
        '08:00 Amlodipine UNCONFIRMED',
        '08:00 Metformin TAKEN',
        '20:00 Metformin UPCOMING',
        '21:30 Atorvastatin UPCOMING',
      ],
    );
  });

  it('7-day adherence keeps recorded-missed and unconfirmed separate', async () => {
    const summary = await service.getAdherenceSummary(ramesh, 'last_7_days');
    assert.deepEqual(summary.counts, {
      taken: 24,
      skipped: 2,
      recordedMissed: 4,
      unconfirmed: 3,
      upcoming: 2,
    });
    assert.deepEqual(summary.statusTotals, { TAKEN: 24, PENDING: 5, MISSED: 4, SKIPPED: 2 });
    assert.equal(summary.confirmedRate, 0.73);
    assert.equal(summary.fromDate, '2026-11-22');
    assert.equal(summary.toDate, '2026-11-28');
  });

  it('refill status covers LOW, OUT, OK and UNKNOWN', async () => {
    const ramesh = await service.getRefillStatus(ctxFor(MOCK_IDENTITIES.patient));
    assert.deepEqual(
      ramesh.map((r) => `${r.medicineName}:${r.state}`),
      ['Amlodipine:LOW', 'Atorvastatin:OK', 'Metformin:OK', 'Pantoprazole:OUT'],
    );
    const lakshmi = await service.getRefillStatus(ctxFor(FIXTURE_IDS.patientLakshmi));
    assert.equal(
      lakshmi.find((r) => r.medicineName === 'Calcium with Vitamin D3')?.state,
      'UNKNOWN',
    );
    const levo = lakshmi.find((r) => r.medicineName === 'Levothyroxine');
    assert.equal(levo?.state, 'THRESHOLD_NOT_SET');
    assert.equal(levo?.refillThreshold, undefined, 'no threshold is invented');
  });

  it('refill edge cases: stock equal to threshold is LOW; zero is OUT; negative is UNKNOWN', async () => {
    const { refillStateFor } = await import('../domain/refill');
    assert.equal(refillStateFor({ stock: 7, refillThreshold: 7 }), 'LOW');
    assert.equal(refillStateFor({ stock: 8, refillThreshold: 7 }), 'OK');
    assert.equal(refillStateFor({ stock: 0 }), 'OUT');
    assert.equal(refillStateFor({ stock: -3, refillThreshold: 5 }), 'UNKNOWN');
  });

  it('today adherence for Ramesh at 14:00 IST', async () => {
    const today = await service.getAdherenceSummary(ramesh, 'today');
    assert.deepEqual(today.statusTotals, { TAKEN: 2, PENDING: 3, MISSED: 0, SKIPPED: 0 });
    assert.equal(today.confirmedRate, 0.67); // 2 taken of 3 due (08:00 Amlodipine unconfirmed)
  });

  it('fixtures are deterministic for the same anchor time', () => {
    assert.deepEqual(buildFixtureDoseLogs(NOW, TZ), buildFixtureDoseLogs(new Date(NOW), TZ));
    const statuses = new Set(buildFixtureDoseLogs(NOW, TZ).map((l) => l.status));
    assert.deepEqual([...statuses].sort(), ['MISSED', 'PENDING', 'SKIPPED', 'TAKEN']);
  });
});

describe('empty medicine list', () => {
  const service = createAgentContextService();
  const gopal = ctxFor(MOCK_IDENTITIES.patientWithoutMedicines);

  it('returns empty arrays and a null adherence rate, not errors', async () => {
    assert.deepEqual(await service.getMyMedicines(gopal), []);
    assert.deepEqual((await service.getTodaySchedule(gopal)).entries, []);
    assert.deepEqual(await service.getRefillStatus(gopal), []);
    const summary = await service.getAdherenceSummary(gopal, 'today');
    assert.equal(summary.confirmedRate, null);
  });
});

describe('caregiver relationship validation', () => {
  const service = createAgentContextService();

  it('approved caregiver can read the linked patient', async () => {
    const meds = await service.getMyMedicines(
      ctxFor(MOCK_IDENTITIES.caregiver, FIXTURE_IDS.patientRamesh),
    );
    assert.equal(meds.length, 4);
  });

  const denied: Array<[string, string, string]> = [
    ['PENDING link', MOCK_IDENTITIES.caregiver, FIXTURE_IDS.patientLakshmi],
    ['REVOKED link', FIXTURE_IDS.caregiverArjun, FIXTURE_IDS.patientRamesh],
    ['no link at all', MOCK_IDENTITIES.unlinkedCaregiver, FIXTURE_IDS.patientRamesh],
    ['patient reading another patient', MOCK_IDENTITIES.patient, FIXTURE_IDS.patientLakshmi],
  ];
  for (const [label, actor, patient] of denied) {
    it(`rejects ${label}`, async () => {
      await assert.rejects(
        service.getMyMedicines(ctxFor(actor, patient)),
        (e: unknown) => e instanceof AgentError && e.code === 'PATIENT_NOT_LINKED',
      );
    });
  }
});
