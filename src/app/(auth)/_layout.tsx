import { Stack } from 'expo-router';

import { useStackScreenOptions } from '@/theme/use-stack-screen-options';

export default function AuthLayout() {
  const screenOptions = useStackScreenOptions();
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="index" options={{ title: 'Welcome' }} />
      <Stack.Screen name="role" options={{ title: 'Select Role' }} />
      <Stack.Screen name="profile" options={{ title: 'Your Profile' }} />
    </Stack>
  );
}
