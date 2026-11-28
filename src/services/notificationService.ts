/**
 * Local medicine reminders. Owner: Member 6.
 * MOCK: reports success without scheduling anything. The real version uses expo-notifications.
 * Keep this function name and signature (handbook Part 3).
 */
import type { Medicine } from '@/types';

import { mockDelay } from './mock/mockDb';

export type ReminderResult = {
  success: boolean;
  /** Ids of the scheduled notifications, used to cancel or update them later. */
  notificationIds: string[];
  error?: string;
};

/**
 * Owner: Member 6. Schedules daily local reminders for each of a medicine's prescribedTimes,
 * replacing any existing reminders for that medicine.
 * @returns whether it worked and the ids of the scheduled reminders.
 */
export async function scheduleMedicineReminder(medicine: Medicine): Promise<ReminderResult> {
  await mockDelay();
  return {
    success: true,
    notificationIds: medicine.prescribedTimes.map(
      (time) => `mock-notification-${medicine.id}-${time}`,
    ),
  };
}
