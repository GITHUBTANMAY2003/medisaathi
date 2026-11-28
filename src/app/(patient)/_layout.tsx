/**
 * Patient area layout. Owner: Member 1.
 * Mounts Member 6's useNotifications() once so reminder taps work anywhere in the patient area.
 */
import { Stack, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { useNotifications } from '@/hooks/useNotifications';
import { REMINDER_ACTION_TAKEN } from '@/services/notificationService';
import { useStackScreenOptions } from '@/theme/use-stack-screen-options';

export default function PatientLayout() {
  const screenOptions = useStackScreenOptions();
  useReminderTapRouting();

  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="index" options={{ headerShown: false, title: 'Today' }} />
      <Stack.Screen name="medicines" options={{ title: 'My medicines' }} />
      <Stack.Screen name="settings" options={{ title: 'Settings & caregivers' }} />
      <Stack.Screen name="history" options={{ title: 'History' }} />
    </Stack>
  );
}

/**
 * Routes reminder taps. The hook's own routing is turned off so that the "Taken" button
 * opens the dashboard instead: safety rule, a dose is never logged automatically; the
 * patient confirms it on the dashboard. Every other tap opens Medicines with the medicineId,
 * as the hook would. On web the hook adds no listeners, so nothing happens there.
 */
function useReminderTapRouting() {
  const router = useRouter();
  const { lastTappedNotification: tap, clearTappedNotification } = useNotifications({
    routeOnTap: false,
  });

  useEffect(() => {
    if (!tap) {
      return;
    }
    if (tap.actionIdentifier === REMINDER_ACTION_TAKEN) {
      router.push({ pathname: '/', params: { medicineId: tap.medicineId } });
    } else {
      router.push({ pathname: '/medicines', params: { medicineId: tap.medicineId } });
    }
    clearTappedNotification();
  }, [tap, router, clearTappedNotification]);
}
