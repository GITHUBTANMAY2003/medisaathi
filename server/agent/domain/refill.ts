/**
 * Domain — refill status (pure).
 *
 * Compares the recorded stock with the configured refill threshold. Missing data is reported as
 * missing (UNKNOWN / THRESHOLD_NOT_SET), never filled in. No "days left" estimate is produced:
 * the shared data does not record how many units are taken per dose.
 */
import type { Medicine, RefillState, RefillStatus } from '../core/agent.types';

const isCount = (n: number | undefined): n is number =>
  n !== undefined && Number.isFinite(n) && n >= 0;

export function refillStateFor(medicine: Pick<Medicine, 'stock' | 'refillThreshold'>): RefillState {
  if (!isCount(medicine.stock)) {
    return 'UNKNOWN';
  }
  if (medicine.stock === 0) {
    return 'OUT';
  }
  if (!isCount(medicine.refillThreshold)) {
    return 'THRESHOLD_NOT_SET';
  }
  return medicine.stock <= medicine.refillThreshold ? 'LOW' : 'OK';
}

export function computeRefillStatus(medicines: Medicine[]): RefillStatus[] {
  return medicines
    .filter((m) => m.active)
    .map((m) => ({
      medicineId: m.id,
      medicineName: m.name,
      ...(isCount(m.stock) ? { stock: m.stock } : {}),
      ...(isCount(m.refillThreshold) ? { refillThreshold: m.refillThreshold } : {}),
      state: refillStateFor(m),
    }))
    .sort((a, b) => a.medicineName.localeCompare(b.medicineName));
}
