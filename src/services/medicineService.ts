/**
 * Medicines. Owner: Member 4.
 * MOCK: reads/writes the in-memory store in ./mock until Firebase is ready.
 * Keep these function names and signatures (handbook Part 3).
 */
import type { Medicine } from '@/types';

import { clone, mockDb, mockDelay, mockId } from './mock/mockDb';

/** Fields a screen may change on an existing medicine. */
export type MedicineChanges = Partial<Omit<Medicine, 'id' | 'userId'>>;

/**
 * Owner: Member 4. Adds a medicine to a patient's list.
 * @returns the saved medicine with its new id.
 */
export async function addMedicine(medicine: Omit<Medicine, 'id'>): Promise<Medicine> {
  await mockDelay();
  const saved: Medicine = { ...medicine, id: mockId('med') };
  mockDb.medicines.push(saved);
  return clone(saved);
}

/**
 * Owner: Member 4. Lists a patient's active medicines.
 * @returns medicines for this user, oldest first; an empty array if none.
 */
export async function getMedicines(userId: string): Promise<Medicine[]> {
  await mockDelay();
  return clone(mockDb.medicines.filter((m) => m.userId === userId && m.active));
}

/**
 * Owner: Member 4. Updates fields of one medicine.
 * @returns the updated medicine.
 * @throws if no medicine has this id.
 */
export async function updateMedicine(
  medicineId: string,
  changes: MedicineChanges,
): Promise<Medicine> {
  await mockDelay();
  const index = mockDb.medicines.findIndex((m) => m.id === medicineId);
  if (index === -1) {
    throw new Error(`Medicine not found: ${medicineId}`);
  }
  mockDb.medicines[index] = { ...mockDb.medicines[index], ...changes };
  return clone(mockDb.medicines[index]);
}

/**
 * Owner: Member 4. Removes a medicine from the patient's list.
 * @throws if no medicine has this id.
 */
export async function deleteMedicine(medicineId: string): Promise<void> {
  await mockDelay();
  const index = mockDb.medicines.findIndex((m) => m.id === medicineId);
  if (index === -1) {
    throw new Error(`Medicine not found: ${medicineId}`);
  }
  mockDb.medicines.splice(index, 1);
}
