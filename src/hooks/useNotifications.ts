import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import {
  cancelMedicineReminder,
  cancelMedicineRemindersForMedicine,
  ensureNotificationSetup,
  extractNotificationTapContext,
  getNotificationPermissionStatus,
  getScheduledMedicineNotifications,
  requestNotificationPermission,
  scheduleMedicineReminder,
  scheduleTestMedicineReminder,
  type MedicineReminderInput,
  type NotificationPermissionResult,
  type NotificationPermissionStatus,
  type NotificationTapContext,
  type ReminderResult,
  type ScheduledMedicineNotification,
} from '@/services/notificationService';
import type { Medicine } from '@/types';

export type UseNotificationsOptions = {
  /** Automatically navigate to /medicines when a patient taps a reminder notification. */
  routeOnTap?: boolean;
};

export type UseNotificationsResult = {
  permissionStatus: NotificationPermissionStatus;
  isPermissionGranted: boolean;
  canAskAgain: boolean;
  isCheckingPermission: boolean;
  isScheduling: boolean;
  scheduledNotifications: ScheduledMedicineNotification[];
  lastTappedNotification: NotificationTapContext | null;
  error: string | null;
  requestPermission: () => Promise<NotificationPermissionResult>;
  refreshPermission: () => Promise<NotificationPermissionResult>;
  refreshScheduled: (medicineId?: string) => Promise<ScheduledMedicineNotification[]>;
  scheduleForMedicine: (input: Medicine | MedicineReminderInput) => Promise<ReminderResult>;
  cancelReminder: (notificationId: string) => Promise<boolean>;
  cancelForMedicine: (medicineId: string) => Promise<number>;
  scheduleTestReminder: typeof scheduleTestMedicineReminder;
  clearTappedNotification: () => void;
};

/**
 * Reusable notification hook for MediSaathi. Owner: Member 6.
 * Checks permission state without prompting on mount, exposes scheduling/cancelling
 * helpers, and routes notification taps to the existing patient medicines workflow.
 */
export function useNotifications(options: UseNotificationsOptions = {}): UseNotificationsResult {
  const { routeOnTap = true } = options;
  const router = useRouter();
  const { role } = useAuth();

  const [permissionStatus, setPermissionStatus] =
    useState<NotificationPermissionStatus>('undetermined');
  const [canAskAgain, setCanAskAgain] = useState(true);
  const [isCheckingPermission, setIsCheckingPermission] = useState(true);
  const [isScheduling, setIsScheduling] = useState(false);
  const [scheduledNotifications, setScheduledNotifications] = useState<
    ScheduledMedicineNotification[]
  >([]);
  const [lastTappedNotification, setLastTappedNotification] =
    useState<NotificationTapContext | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const roleRef = useRef(role);
  const routeOnTapRef = useRef(routeOnTap);
  const handledNotificationIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    roleRef.current = role;
  }, [role]);

  useEffect(() => {
    routeOnTapRef.current = routeOnTap;
  }, [routeOnTap]);

  const handleTapResponse = useCallback(
    (response: Notifications.NotificationResponse | null | undefined) => {
      const tap = extractNotificationTapContext(response);
      if (!tap || handledNotificationIdsRef.current.has(tap.notificationId)) {
        return;
      }

      handledNotificationIdsRef.current.add(tap.notificationId);
      if (mountedRef.current) {
        setLastTappedNotification(tap);
      }

      if (Platform.OS !== 'web') {
        try {
          Notifications.clearLastNotificationResponse();
        } catch {
          // Ignore clear errors on unsupported environments.
        }
      }

      if (routeOnTapRef.current && roleRef.current === 'patient') {
        router.push({
          pathname: '/medicines',
          params: { medicineId: tap.medicineId },
        });
      }
    },
    [router],
  );

  const refreshPermission = useCallback(async (): Promise<NotificationPermissionResult> => {
    const result = await getNotificationPermissionStatus();
    if (mountedRef.current) {
      setPermissionStatus(result.status);
      setCanAskAgain(result.canAskAgain);
      setIsCheckingPermission(false);
    }
    return result;
  }, []);

  const refreshScheduled = useCallback(
    async (medicineId?: string): Promise<ScheduledMedicineNotification[]> => {
      const items = await getScheduledMedicineNotifications(medicineId);
      if (mountedRef.current) {
        setScheduledNotifications(items);
      }
      return items;
    },
    [],
  );

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    Promise.all([ensureNotificationSetup(), getNotificationPermissionStatus()]).then(
      ([, permission]) => {
        if (!cancelled && mountedRef.current) {
          setPermissionStatus(permission.status);
          setCanAskAgain(permission.canAskAgain);
          setIsCheckingPermission(false);
        }
      },
    );

    if (Platform.OS === 'web') {
      return () => {
        cancelled = true;
        mountedRef.current = false;
      };
    }

    try {
      const initialResponse = Notifications.getLastNotificationResponse();
      if (initialResponse) {
        handleTapResponse(initialResponse);
      }
    } catch {
      // Ignore if native emitter is unavailable.
    }

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      handleTapResponse(response);
    });

    return () => {
      cancelled = true;
      mountedRef.current = false;
      subscription.remove();
    };
  }, [handleTapResponse]);

  const requestPermission = useCallback(async (): Promise<NotificationPermissionResult> => {
    const result = await requestNotificationPermission();
    if (mountedRef.current) {
      setPermissionStatus(result.status);
      setCanAskAgain(result.canAskAgain);
      setError(result.granted ? null : (result.error ?? null));
    }
    return result;
  }, []);

  const scheduleForMedicine = useCallback(
    async (input: Medicine | MedicineReminderInput): Promise<ReminderResult> => {
      if (mountedRef.current) {
        setIsScheduling(true);
        setError(null);
      }
      try {
        const result =
          'prescribedTimes' in input
            ? await scheduleMedicineReminder(input)
            : await scheduleMedicineReminder(input);

        if (mountedRef.current) {
          if (!result.success) {
            setError(result.error ?? 'Could not schedule reminder.');
          }
          await refreshScheduled();
          await refreshPermission();
        }
        return result;
      } finally {
        if (mountedRef.current) {
          setIsScheduling(false);
        }
      }
    },
    [refreshPermission, refreshScheduled],
  );

  const cancelReminder = useCallback(
    async (notificationId: string): Promise<boolean> => {
      const cancelled = await cancelMedicineReminder(notificationId);
      if (mountedRef.current) {
        await refreshScheduled();
      }
      return cancelled;
    },
    [refreshScheduled],
  );

  const cancelForMedicine = useCallback(
    async (medicineId: string): Promise<number> => {
      const count = await cancelMedicineRemindersForMedicine(medicineId);
      if (mountedRef.current) {
        await refreshScheduled();
      }
      return count;
    },
    [refreshScheduled],
  );

  const clearTappedNotification = useCallback(() => {
    setLastTappedNotification(null);
  }, []);

  return {
    permissionStatus,
    isPermissionGranted: permissionStatus === 'granted',
    canAskAgain,
    isCheckingPermission,
    isScheduling,
    scheduledNotifications,
    lastTappedNotification,
    error,
    requestPermission,
    refreshPermission,
    refreshScheduled,
    scheduleForMedicine,
    cancelReminder,
    cancelForMedicine,
    scheduleTestReminder: scheduleTestMedicineReminder,
    clearTappedNotification,
  };
}
