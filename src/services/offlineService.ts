/**
 * Offline dose queue. Owner: Member 6.
 * MOCK: reports success without storing anything. The real version uses expo-sqlite.
 * Keep this function name and signature (handbook Part 3).
 */
import type { DoseLog } from '@/types';

import { mockDelay, mockId } from './mock/mockDb';

export type OfflineDoseResult = {
  success: boolean;
  /** Local id for the queued dose, used to avoid duplicates when syncing. */
  localId: string;
  /** True until the dose has been synced to the server. */
  pendingSync: boolean;
  error?: string;
};

/**
 * Owner: Member 6. Saves a dose on the device while offline and marks it for syncing later.
 * @returns whether it was saved and its local id.
 */
export async function saveOfflineDose(dose: Omit<DoseLog, 'id'>): Promise<OfflineDoseResult> {
  void dose;
  await mockDelay();
  return { success: true, localId: mockId('offline-dose'), pendingSync: true };
}
