import { Stack } from 'expo-router';

import { useStackScreenOptions } from '@/theme/use-stack-screen-options';

export default function PatientLayout() {
  const screenOptions = useStackScreenOptions();
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="index" options={{ title: 'Dashboard' }} />
      <Stack.Screen name="medicines" options={{ title: 'Medicines' }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      <Stack.Screen name="history" options={{ title: 'History' }} />
    </Stack>
  );
}
