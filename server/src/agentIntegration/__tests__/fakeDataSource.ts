/**
 * In-memory stand-in for the four firestoreService functions the agent adapter uses, seeded with the
 * agent's own synthetic fixtures (fictional people). Lets the adapter run its contract suite and the
 * HTTP tests without the Firebase emulator. The real functions are covered by tests/api.test.ts.
 */
import { buildFixtureDoseLogs, fixtureMedicines } from '../../../agent/adapters/mock/fixtures';
import type { CarePlan, DoseLog, Medicine, WithId } from '../../../../src/types/medisaathi';
import type { AgentDataSource } from '../firestoreAgentContextService';

export interface FakeDataSource extends AgentDataSource {
  carePlans: Map<string, CarePlan>;
  medicines: WithId<Medicine>[];
  writes: number;
}

/** Stored (backend) shape of the fixtures: no `active` field; inactive fixtures are left out, like a deleted medicine. */
export function fixtureStoredMedicines(): WithId<Medicine>[] {
  return fixtureMedicines
    .filter((m) => m.active)
    .map(({ active: _active, ...stored }) => structuredClone(stored) as WithId<Medicine>);
}

export function createFakeDataSource(now: () => Date, timeZone = 'Asia/Kolkata'): FakeDataSource {
  const source: FakeDataSource = {
    carePlans: new Map(),
    medicines: fixtureStoredMedicines(),
    writes: 0,
    async listMedicines(patientId) {
      return structuredClone(source.medicines.filter((m) => m.userId === patientId));
    },
    async listDoseLogs(patientId, query) {
      return buildFixtureDoseLogs(now(), timeZone)
        .filter(
          (l) =>
            l.userId === patientId && l.scheduledTime >= query.from && l.scheduledTime <= query.to,
        )
        .sort((a, b) => b.scheduledTime.localeCompare(a.scheduledTime))
        .slice(0, query.limit)
        .map((l) => ({ ...(l as DoseLog), id: l.id ?? `${l.medicineId}_${l.scheduledTime}` }));
    },
    async getCarePlan(planId) {
      const plan = source.carePlans.get(planId);
      return plan ? { id: planId, ...structuredClone(plan) } : null;
    },
    async saveCarePlanIfAbsent(planId, plan) {
      const existing = source.carePlans.get(planId);
      if (existing) return { created: false, plan: { id: planId, ...structuredClone(existing) } };
      source.carePlans.set(planId, structuredClone(plan));
      source.writes += 1;
      return { created: true, plan: { id: planId, ...structuredClone(plan) } };
    },
  };
  return source;
}
