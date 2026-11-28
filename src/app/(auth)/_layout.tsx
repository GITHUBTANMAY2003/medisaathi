import { Stack } from 'expo-router';

import { useStackScreenOptions } from '@/theme/use-stack-screen-options';

export default function AuthLayout() {
  const screenOptions = useStackScreenOptions();
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="index" options={{ headerShown: false, title: 'Welcome' }} />
      <Stack.Screen name="role" options={{ title: 'Create account' }} />
      <Stack.Screen name="profile" options={{ title: 'Your details' }} />
    </Stack>
  );
}
