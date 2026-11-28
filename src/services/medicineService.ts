/**
 * Medicines. Owner: Member 4. Backed by the Express API.
 * Keep these function names and signatures (handbook Part 3).
 */
import type { Medicine } from '@/types';

import { apiRequest } from './api';

/** Fields a screen may change on an existing medicine. */
export type MedicineChanges = Partial<Omit<Medicine, 'id' | 'userId'>>;

type ApiMedicine = {
  id: string;
  userId: string;
  name: string;
  dosage: string;
  frequency: string;
  prescribedTimes: string[];
  stock: number;
  refillThreshold?: number;
  instructions?: string;
};

function toMedicine(m: ApiMedicine): Medicine {
  return {
    id: m.id,
    userId: m.userId,
    name: m.name,
    dosage: m.dosage,
    frequency: m.frequency,
    prescribedTimes: [...m.prescribedTimes].sort(),
    stock: m.stock,
    ...(typeof m.refillThreshold === 'number' ? { refillThreshold: m.refillThreshold } : {}),
    ...(m.instructions ? { instructions: m.instructions } : {}),
    active: true,
  };
}

/** Only the fields the backend accepts (unknown fields are rejected with 422). */
function toBody(m: MedicineChanges): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (m.name !== undefined) body.name = m.name.trim();
  if (m.dosage !== undefined) body.dosage = m.dosage.trim();
  if (m.frequency !== undefined) body.frequency = m.frequency.trim();
  if (m.prescribedTimes !== undefined) body.prescribedTimes = m.prescribedTimes;
  if (m.stock !== undefined) body.stock = m.stock;
  if (m.refillThreshold !== undefined) body.refillThreshold = m.refillThreshold;
  if (m.instructions !== undefined) body.instructions = m.instructions.trim();
  return body;
}

/** Adds a medicine to the signed-in patient's list. */
export async function addMedicine(medicine: Omit<Medicine, 'id'>): Promise<Medicine> {
  const body = toBody({ ...medicine, stock: medicine.stock ?? 0 });
  if (body.instructions === '') delete body.instructions;
  return toMedicine(await apiRequest<ApiMedicine>('/medicines', { method: 'POST', body }));
}

/**
 * Lists a patient's medicines. Works for the patient themself and for an APPROVED caregiver.
 * @returns medicines sorted by name; an empty array if none.
 */
export async function getMedicines(userId: string): Promise<Medicine[]> {
  const res = await apiRequest<{ items: ApiMedicine[] }>(
    `/patients/${encodeURIComponent(userId)}/medicines`,
  );
  return res.items.map(toMedicine);
}

/** Updates fields of one of the signed-in patient's medicines. */
export async function updateMedicine(
  medicineId: string,
  changes: MedicineChanges,
): Promise<Medicine> {
  return toMedicine(
    await apiRequest<ApiMedicine>(`/medicines/${encodeURIComponent(medicineId)}`, {
      method: 'PATCH',
      body: toBody(changes),
    }),
  );
}

/** Removes a medicine from the signed-in patient's list. */
export async function deleteMedicine(medicineId: string): Promise<void> {
  await apiRequest<void>(`/medicines/${encodeURIComponent(medicineId)}`, { method: 'DELETE' });
}

/** True when stock is at or below the refill level (or zero). */
export function isLowStock(m: Medicine): boolean {
  if (typeof m.stock !== 'number') return false;
  if (m.stock <= 0) return true;
  return typeof m.refillThreshold === 'number' && m.stock <= m.refillThreshold;
}

/** Rough days of stock left, from the number of doses per day. */
export function daysLeft(m: Medicine): number | null {
  if (typeof m.stock !== 'number' || m.prescribedTimes.length === 0) return null;
  return Math.floor(m.stock / m.prescribedTimes.length);
}
