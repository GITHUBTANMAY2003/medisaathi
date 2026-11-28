/**
 * Domain — refill status (pure).
 *
 * No "days left" estimate is produced: the shared data does not record how many units are taken
 * per dose, and guessing that would be inventing medical information.
 */
import type { Medicine, RefillState, RefillStatus } from '../core/agent.types';

function stateFor(medicine: Medicine): RefillState {
  if (medicine.stock === undefined || !Number.isFinite(medicine.stock)) {
    return 'UNKNOWN';
  }
  if (medicine.stock <= 0) {
    return 'OUT';
  }
  if (medicine.refillThreshold !== undefined && medicine.stock <= medicine.refillThreshold) {
    return 'LOW';
  }
  return 'OK';
}

export function computeRefillStatus(medicines: Medicine[]): RefillStatus[] {
  return medicines
    .filter((m) => m.active)
    .map((m) => ({
      medicineId: m.id,
      medicineName: m.name,
      ...(m.stock !== undefined ? { stock: m.stock } : {}),
      ...(m.refillThreshold !== undefined ? { refillThreshold: m.refillThreshold } : {}),
      state: stateFor(m),
    }))
    .sort((a, b) => a.medicineName.localeCompare(b.medicineName));
}
