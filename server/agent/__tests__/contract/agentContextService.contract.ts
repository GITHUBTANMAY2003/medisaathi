/**
 * Reusable contract suite for ANY AgentContextService implementation.
 * Member 4's real adapter must pass this same suite (seeded with equivalent synthetic data).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { AgentContextService } from '../../adapters/agentContextService';
import { FIXTURE_IDS } from '../../adapters/mock/fixtures';
import { AgentError } from '../../core/errors';
import { ctxFor } from '../helpers';

export function runAgentContextServiceContract(
  label: string,
  make: () => AgentContextService,
): void {
  describe(`AgentContextService contract: ${label}`, () => {
    const patient = () => ctxFor(FIXTURE_IDS.patientRamesh);

    it('every read rejects an unauthorized patient with PATIENT_NOT_LINKED', async () => {
      const service = make();
      const ctx = ctxFor(FIXTURE_IDS.caregiverMeera, FIXTURE_IDS.patientRamesh);
      const isDenied = (e: unknown) => e instanceof AgentError && e.code === 'PATIENT_NOT_LINKED';
      await assert.rejects(service.getMyMedicines(ctx), isDenied);
      await assert.rejects(service.getTodaySchedule(ctx), isDenied);
      await assert.rejects(service.getAdherenceSummary(ctx, 'today'), isDenied);
      await assert.rejects(service.getRefillStatus(ctx), isDenied);
    });

    it('returns copies: mutating results does not change stored data', async () => {
      const service = make();
      const first = await service.getMyMedicines(patient());
      first[0]!.prescribedTimes.push('03:00');
      const second = await service.getMyMedicines(patient());
      assert.ok(!second[0]!.prescribedTimes.includes('03:00'));
    });

    it('executeApprovedReminderPlan is idempotent on actionId', async () => {
      const service = make();
      const metformin = (await service.getMyMedicines(patient())).find((m) => m.id === 'med-1')!;
      const plan = {
        actionId: '00000000-0000-4000-8000-000000000001',
        idempotencyKey: 'reminder-plan:contract-1',
        patientId: FIXTURE_IDS.patientRamesh,
        timeZone: 'Asia/Kolkata',
        approvedByUserId: FIXTURE_IDS.patientRamesh,
        approvedByRole: 'patient' as const,
        items: [{ medicineId: metformin.id, times: [...metformin.prescribedTimes] }],
      };
      const first = await service.executeApprovedReminderPlan(patient(), plan);
      const second = await service.executeApprovedReminderPlan(patient(), plan);
      assert.equal(first.alreadyExecuted, false);
      assert.equal(second.alreadyExecuted, true);
      assert.equal(first.planId, second.planId);
      assert.equal(first.requiresPatientDeviceSync, false);
    });

    it('executeApprovedReminderPlan rejects times that differ from the prescription', async () => {
      const service = make();
      await assert.rejects(
        service.executeApprovedReminderPlan(patient(), {
          actionId: '00000000-0000-4000-8000-000000000002',
          idempotencyKey: 'reminder-plan:contract-2',
          patientId: FIXTURE_IDS.patientRamesh,
          timeZone: 'Asia/Kolkata',
          approvedByUserId: FIXTURE_IDS.patientRamesh,
          approvedByRole: 'patient',
          items: [{ medicineId: 'med-1', times: ['03:00'] }],
        }),
        (e: unknown) => e instanceof AgentError && e.code === 'PLAN_STALE',
      );
    });
  });
}
