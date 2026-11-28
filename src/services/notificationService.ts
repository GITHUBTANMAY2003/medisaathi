/**
 * Local medicine reminders. Owner: Member 6.
 * Uses expo-notifications for local Android reminders (no remote push, no timers).
 * Does not touch Firestore or mark doses as taken; routes taps back to the
 * existing patient workflow with medicine context.
 * Keep the scheduleMedicineReminder(medicine: Medicine) signature (handbook Part 3).
 */
import {
  AndroidImportance,
  AndroidNotificationPriority,
  AndroidNotificationVisibility,
  cancelScheduledNotificationAsync,
  getAllScheduledNotificationsAsync,
  getPermissionsAsync,
  PermissionStatus,
  requestPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationCategoryAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
  type NotificationContentInput,
  type NotificationPermissionsStatus,
  type NotificationRequest,
  type NotificationResponse,
} from 'expo-notifications';
import { Platform } from 'react-native';

import type { Medicine } from '@/types';

export const MEDICINE_REMINDER_CHANNEL_ID = 'medisaathi-medicine-reminders';
export const MEDICINE_REMINDER_CHANNEL_NAME = 'MediSaathi Medicine Reminders';
export const MEDICINE_REMINDER_CATEGORY_ID = 'MEDICINE_REMINDER';
export const REMINDER_ACTION_TAKEN = 'TAKEN';
export const REMINDER_ACTION_REMIND_LATER = 'REMIND_LATER';

const IDENTIFIER_PREFIX = 'medisaathi:med:';

export type NotificationPermissionStatus = 'granted' | 'denied' | 'undetermined' | 'unavailable';

export type NotificationPermissionResult = {
  granted: boolean;
  status: NotificationPermissionStatus;
  canAskAgain: boolean;
  error?: string;
};

export interface MedicineReminder {
  medicineId: string;
  medicineName: string;
  scheduledDate: Date;
}

export interface MedicineReminderInput extends MedicineReminder {
  /** Existing notification id to cancel when rescheduling a single reminder. */
  notificationId?: string;
}

export type ReminderResult = {
  success: boolean;
  /** Ids of the scheduled notifications, used to cancel or update them later. */
  notificationIds: string[];
  /** Convenience id when scheduling or rescheduling a single reminder. */
  notificationId?: string;
  error?: string;
};

export type ScheduledMedicineNotification = {
  notificationId: string;
  medicineId: string;
  medicineName: string;
  scheduledTime: string;
  triggerType: string;
};

export type NotificationTapContext = {
  notificationId: string;
  medicineId: string;
  medicineName?: string;
  scheduledTime?: string;
  actionIdentifier: string;
};

/** Maps `${medicineId}::${timeKey}` -> OS notification identifier to prevent duplicates. */
const scheduledReminderMap = new Map<string, string>();
let setupPromise: Promise<void> | null = null;
let handlerConfigured = false;

function isSupportedNativePlatform(): boolean {
  return Platform.OS === 'android' || Platform.OS === 'ios';
}

function isMedicineObject(input: Medicine | MedicineReminderInput): input is Medicine {
  return 'prescribedTimes' in input;
}

function mapKey(medicineId: string, timeKey: string): string {
  return `${medicineId}::${timeKey}`;
}

function dailyIdentifier(medicineId: string, normalizedTime: string): string {
  return `${IDENTIFIER_PREFIX}${medicineId}:daily:${normalizedTime}`;
}

function dateIdentifier(medicineId: string, date: Date, kind: 'date' | 'test'): string {
  return `${IDENTIFIER_PREFIX}${medicineId}:${kind}:${date.getTime()}`;
}

function readStringField(
  data: Record<string, unknown> | undefined,
  key: string,
): string | undefined {
  const value = data?.[key];
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}

function formatError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

/**
 * Parses "08:00", "20:30", or "08:00 AM" / "8:30 pm" into 24-hour components.
 */
function parsePrescribedTime(
  rawTime: string,
): { hour: number; minute: number; normalized: string } | null {
  const trimmed = rawTime.trim();
  const match = /^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i.exec(trimmed);
  if (!match) {
    return null;
  }

  let hour = Number.parseInt(match[1], 10);
  const minute = Number.parseInt(match[2], 10);
  const meridiem = match[3]?.toUpperCase();

  if (Number.isNaN(hour) || Number.isNaN(minute) || minute < 0 || minute > 59) {
    return null;
  }

  if (meridiem) {
    if (hour < 1 || hour > 12) {
      return null;
    }
    if (meridiem === 'AM' && hour === 12) {
      hour = 0;
    } else if (meridiem === 'PM' && hour !== 12) {
      hour += 12;
    }
  } else if (hour < 0 || hour > 23) {
    return null;
  }

  const normalized = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return { hour, minute, normalized };
}

function buildReminderContent(
  medicineId: string,
  medicineName: string,
  scheduledTime: string,
): NotificationContentInput {
  // Keep lock-screen text generic to protect patient privacy; attach structured context in data.
  return {
    title: 'MediSaathi Reminder',
    body: "It's time for your scheduled medicine.",
    sound: 'default',
    priority: AndroidNotificationPriority.HIGH,
    categoryIdentifier: MEDICINE_REMINDER_CATEGORY_ID,
    data: {
      kind: 'medicine-reminder',
      medicineId,
      medicineName,
      scheduledTime,
    },
  };
}

/**
 * Configures foreground presentation, Android notification channel, and action category
 * once per app run on native platforms. Safe no-op on web/SSR.
 */
export async function ensureNotificationSetup(): Promise<void> {
  if (!isSupportedNativePlatform()) {
    return;
  }

  if (!handlerConfigured) {
    setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    handlerConfigured = true;
  }

  if (!setupPromise) {
    setupPromise = (async () => {
      if (Platform.OS === 'android') {
        await setNotificationChannelAsync(MEDICINE_REMINDER_CHANNEL_ID, {
          name: MEDICINE_REMINDER_CHANNEL_NAME,
          description: 'Scheduled daily reminders for your medicines.',
          importance: AndroidImportance.HIGH,
          sound: 'default',
          enableVibrate: true,
          vibrationPattern: [0, 250, 250, 250],
          lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
        });
      }

      await setNotificationCategoryAsync(MEDICINE_REMINDER_CATEGORY_ID, [
        {
          identifier: REMINDER_ACTION_TAKEN,
          buttonTitle: 'Taken',
          options: { opensAppToForeground: true },
        },
        {
          identifier: REMINDER_ACTION_REMIND_LATER,
          buttonTitle: 'Remind me',
          options: { opensAppToForeground: true },
        },
      ]);
    })().catch(() => {
      // Allow retry if initial setup failed transiently.
      setupPromise = null;
    });
  }

  await setupPromise;
}

function mapPermissionStatus(raw: NotificationPermissionsStatus): NotificationPermissionResult {
  const status: NotificationPermissionStatus =
    raw.granted || raw.status === PermissionStatus.GRANTED
      ? 'granted'
      : raw.status === PermissionStatus.DENIED
        ? 'denied'
        : 'undetermined';

  return {
    granted: status === 'granted',
    status,
    canAskAgain: raw.canAskAgain ?? status !== 'denied',
    error:
      status === 'denied'
        ? 'Notification permission is denied. Enable notifications for MediSaathi in Android settings.'
        : undefined,
  };
}

/**
 * Checks the current notification permission status without prompting the user.
 */
export async function getNotificationPermissionStatus(): Promise<NotificationPermissionResult> {
  if (!isSupportedNativePlatform()) {
    return {
      granted: false,
      status: 'unavailable',
      canAskAgain: false,
      error: 'Local medicine notifications are only available on Android and iOS devices.',
    };
  }

  try {
    const current = await getPermissionsAsync();
    return mapPermissionStatus(current);
  } catch (error: unknown) {
    return {
      granted: false,
      status: 'unavailable',
      canAskAgain: false,
      error: formatError(error, 'Notifications are unavailable on this device.'),
    };
  }
}

/**
 * Checks permission first and prompts only when needed (`undetermined` or `canAskAgain`).
 * Never throws when notifications are unavailable or denied.
 */
export async function requestNotificationPermission(): Promise<NotificationPermissionResult> {
  const current = await getNotificationPermissionStatus();
  if (current.granted || current.status === 'unavailable') {
    return current;
  }
  if (current.status === 'denied' && !current.canAskAgain) {
    return current;
  }

  try {
    await ensureNotificationSetup();
    const requested = await requestPermissionsAsync();
    return mapPermissionStatus(requested);
  } catch (error: unknown) {
    return {
      granted: false,
      status: 'unavailable',
      canAskAgain: false,
      error: formatError(error, 'Could not request notification permission.'),
    };
  }
}

/**
 * Refreshes the in-memory duplicate map from OS-scheduled notifications so
 * scheduling remains duplicate-free across app restarts.
 */
async function syncScheduledMapFromOS(): Promise<NotificationRequest[]> {
  if (!isSupportedNativePlatform()) {
    return [];
  }

  const requests = await getAllScheduledNotificationsAsync();
  for (const request of requests) {
    const medicineId =
      readStringField(request.content.data, 'medicineId') ??
      parseMedicineIdFromIdentifier(request.identifier);
    const scheduledTime = readStringField(request.content.data, 'scheduledTime');
    if (medicineId && scheduledTime) {
      scheduledReminderMap.set(mapKey(medicineId, scheduledTime), request.identifier);
    }
  }
  return requests;
}

function parseMedicineIdFromIdentifier(identifier: string): string | undefined {
  if (!identifier.startsWith(IDENTIFIER_PREFIX)) {
    return undefined;
  }
  const rest = identifier.slice(IDENTIFIER_PREFIX.length);
  const parts = rest.split(':');
  return parts[0] || undefined;
}

/**
 * Cancels one scheduled reminder by its notification identifier.
 */
export async function cancelMedicineReminder(notificationId: string): Promise<boolean> {
  if (!notificationId || !isSupportedNativePlatform()) {
    return false;
  }

  try {
    await cancelScheduledNotificationAsync(notificationId);
    for (const [key, storedId] of scheduledReminderMap.entries()) {
      if (storedId === notificationId) {
        scheduledReminderMap.delete(key);
      }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Cancels all scheduled reminders belonging to a given medicine.
 */
export async function cancelMedicineRemindersForMedicine(medicineId: string): Promise<number> {
  if (!medicineId || !isSupportedNativePlatform()) {
    return 0;
  }

  const idsToCancel = new Set<string>();
  for (const [key, id] of scheduledReminderMap.entries()) {
    if (key.startsWith(`${medicineId}::`)) {
      idsToCancel.add(id);
      scheduledReminderMap.delete(key);
    }
  }

  try {
    const requests = await getAllScheduledNotificationsAsync();
    for (const request of requests) {
      const dataMedicineId = readStringField(request.content.data, 'medicineId');
      if (
        dataMedicineId === medicineId ||
        request.identifier.startsWith(`${IDENTIFIER_PREFIX}${medicineId}:`)
      ) {
        idsToCancel.add(request.identifier);
      }
    }

    await Promise.all(Array.from(idsToCancel).map((id) => cancelScheduledNotificationAsync(id)));
    return idsToCancel.size;
  } catch {
    return 0;
  }
}

/**
 * Owner: Member 6. Schedules daily local reminders for each of a medicine's
 * `prescribedTimes` (cancelling its previous reminders first), or schedules a
 * single reminder for `{ medicineId, medicineName, scheduledDate, notificationId? }`.
 */
export async function scheduleMedicineReminder(medicine: Medicine): Promise<ReminderResult>;
export async function scheduleMedicineReminder(
  reminder: MedicineReminderInput,
): Promise<ReminderResult>;
export async function scheduleMedicineReminder(
  input: Medicine | MedicineReminderInput,
): Promise<ReminderResult> {
  if (!isSupportedNativePlatform()) {
    return {
      success: false,
      notificationIds: [],
      error: 'Local medicine notifications are only supported on Android and iOS devices.',
    };
  }

  const permission = await requestNotificationPermission();
  if (!permission.granted) {
    return {
      success: false,
      notificationIds: [],
      error: permission.error ?? 'Notification permission was denied.',
    };
  }

  try {
    await ensureNotificationSetup();
    await syncScheduledMapFromOS();

    if (isMedicineObject(input)) {
      return await scheduleDailyMedicineReminders(input);
    }
    return await scheduleSingleDateReminder(input, 'date');
  } catch (error: unknown) {
    return {
      success: false,
      notificationIds: [],
      error: formatError(error, 'Failed to schedule medicine reminder.'),
    };
  }
}

async function scheduleDailyMedicineReminders(medicine: Medicine): Promise<ReminderResult> {
  await cancelMedicineRemindersForMedicine(medicine.id);

  if (!medicine.active) {
    return { success: true, notificationIds: [] };
  }

  const uniqueTimes = new Map<string, { hour: number; minute: number; normalized: string }>();
  for (const rawTime of medicine.prescribedTimes) {
    const parsed = parsePrescribedTime(rawTime);
    if (parsed && !uniqueTimes.has(parsed.normalized)) {
      uniqueTimes.set(parsed.normalized, parsed);
    }
  }

  if (uniqueTimes.size === 0) {
    return {
      success: false,
      notificationIds: [],
      error: 'No valid prescribed times were provided for this medicine.',
    };
  }

  const notificationIds: string[] = [];
  for (const time of uniqueTimes.values()) {
    const key = mapKey(medicine.id, time.normalized);
    const existingId = scheduledReminderMap.get(key);
    if (existingId) {
      await cancelMedicineReminder(existingId);
    }

    const identifier = dailyIdentifier(medicine.id, time.normalized);
    const scheduledId = await scheduleNotificationAsync({
      identifier,
      content: buildReminderContent(medicine.id, medicine.name, time.normalized),
      trigger: {
        type: SchedulableTriggerInputTypes.DAILY,
        channelId: Platform.OS === 'android' ? MEDICINE_REMINDER_CHANNEL_ID : undefined,
        hour: time.hour,
        minute: time.minute,
        delivery: Platform.OS === 'android' ? 'bestEffort' : undefined,
      },
    });

    scheduledReminderMap.set(key, scheduledId);
    notificationIds.push(scheduledId);
  }

  return {
    success: true,
    notificationIds,
    notificationId: notificationIds[0],
  };
}

async function scheduleSingleDateReminder(
  reminder: MedicineReminderInput,
  kind: 'date' | 'test',
): Promise<ReminderResult> {
  const { medicineId, medicineName, scheduledDate, notificationId } = reminder;
  if (!(scheduledDate instanceof Date) || Number.isNaN(scheduledDate.getTime())) {
    return {
      success: false,
      notificationIds: [],
      error: 'Invalid reminder date.',
    };
  }

  if (scheduledDate.getTime() <= Date.now()) {
    return {
      success: false,
      notificationIds: [],
      error: 'Reminder time must be in the future.',
    };
  }

  if (notificationId) {
    await cancelMedicineReminder(notificationId);
  }

  const timeKey = `${kind}:${scheduledDate.toISOString()}`;
  const existingDuplicateId = scheduledReminderMap.get(mapKey(medicineId, timeKey));
  if (existingDuplicateId) {
    await cancelMedicineReminder(existingDuplicateId);
  }

  const identifier = dateIdentifier(medicineId, scheduledDate, kind);
  const scheduledId = await scheduleNotificationAsync({
    identifier,
    content: buildReminderContent(medicineId, medicineName, timeKey),
    trigger: {
      type: SchedulableTriggerInputTypes.DATE,
      date: scheduledDate,
      channelId: Platform.OS === 'android' ? MEDICINE_REMINDER_CHANNEL_ID : undefined,
      delivery: Platform.OS === 'android' ? 'bestEffort' : undefined,
    },
  });

  scheduledReminderMap.set(mapKey(medicineId, timeKey), scheduledId);

  return {
    success: true,
    notificationIds: [scheduledId],
    notificationId: scheduledId,
  };
}

/**
 * Reschedules reminders when a medicine's schedule changes.
 */
export async function rescheduleMedicineReminder(
  input: Medicine | MedicineReminderInput,
): Promise<ReminderResult> {
  if (isMedicineObject(input)) {
    return scheduleMedicineReminder(input);
  }
  return scheduleMedicineReminder(input);
}

/**
 * QA debugging helper: lists scheduled MediSaathi reminders persisted by the OS.
 */
export async function getScheduledMedicineNotifications(
  medicineId?: string,
): Promise<ScheduledMedicineNotification[]> {
  if (!isSupportedNativePlatform()) {
    return [];
  }

  try {
    const requests = await syncScheduledMapFromOS();
    return requests
      .filter((request) => {
        const id =
          readStringField(request.content.data, 'medicineId') ??
          parseMedicineIdFromIdentifier(request.identifier);
        if (!id) {
          return false;
        }
        return medicineId ? id === medicineId : true;
      })
      .map((request) => {
        const id =
          readStringField(request.content.data, 'medicineId') ??
          parseMedicineIdFromIdentifier(request.identifier) ??
          '';
        const triggerType =
          typeof request.trigger === 'object' &&
          request.trigger !== null &&
          'type' in request.trigger
            ? String(request.trigger.type)
            : 'unknown';

        return {
          notificationId: request.identifier,
          medicineId: id,
          medicineName:
            readStringField(request.content.data, 'medicineName') ?? 'Scheduled Medicine',
          scheduledTime: readStringField(request.content.data, 'scheduledTime') ?? '',
          triggerType,
        };
      });
  } catch {
    return [];
  }
}

/**
 * Extracts medicine routing context from an Expo notification tap response.
 */
export function extractNotificationTapContext(
  response: NotificationResponse | null | undefined,
): NotificationTapContext | null {
  if (!response) {
    return null;
  }

  const request = response.notification.request;
  const medicineId =
    readStringField(request.content.data, 'medicineId') ??
    parseMedicineIdFromIdentifier(request.identifier);

  if (!medicineId) {
    return null;
  }

  return {
    notificationId: request.identifier,
    medicineId,
    medicineName: readStringField(request.content.data, 'medicineName'),
    scheduledTime: readStringField(request.content.data, 'scheduledTime'),
    actionIdentifier: response.actionIdentifier,
  };
}

/**
 * QA/demo utility: schedules a real OS notification 1-2 minutes in the future
 * so the team can verify Android delivery even after closing the app.
 */
export async function scheduleTestMedicineReminder(options?: {
  medicineId?: string;
  medicineName?: string;
  delayMinutes?: number;
}): Promise<ReminderResult> {
  if (!isSupportedNativePlatform()) {
    return {
      success: false,
      notificationIds: [],
      error: 'Test Android reminders require an Android or iOS device.',
    };
  }

  const permission = await requestNotificationPermission();
  if (!permission.granted) {
    return {
      success: false,
      notificationIds: [],
      error: permission.error ?? 'Notification permission was denied.',
    };
  }

  const delayMinutes = Math.min(Math.max(options?.delayMinutes ?? 1, 1), 10);
  const scheduledDate = new Date(Date.now() + delayMinutes * 60_000);

  try {
    await ensureNotificationSetup();
    return await scheduleSingleDateReminder(
      {
        medicineId: options?.medicineId ?? 'qa-test-med',
        medicineName: options?.medicineName ?? 'QA Test Reminder',
        scheduledDate,
      },
      'test',
    );
  } catch (error: unknown) {
    return {
      success: false,
      notificationIds: [],
      error: formatError(error, 'Failed to schedule test medicine reminder.'),
    };
  }
}
