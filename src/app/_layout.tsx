import '../global.css';

import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '@/context/AuthContext';
import { AppThemeProvider } from '@/theme/app-theme-provider';
import { useStackScreenOptions } from '@/theme/use-stack-screen-options';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppThemeProvider>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}

/**
 * Route protection: no user → (auth); patient → (patient) + assistant;
 * caregiver → (caregiver). When the guard changes (login/logout), Expo Router
 * moves to the first screen that is allowed, so logout lands on Welcome.
 */
function RootNavigator() {
  const { user, role } = useAuth();
  const screenOptions = useStackScreenOptions();

  return (
    <Stack screenOptions={{ ...screenOptions, headerShown: false }}>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      <Stack.Protected guard={role === 'patient'}>
        <Stack.Screen name="(patient)" />
        <Stack.Screen
          name="assistant/index"
          options={{ headerShown: true, title: 'AI Assistant' }}
        />
      </Stack.Protected>

      <Stack.Protected guard={role === 'caregiver'}>
        <Stack.Screen name="(caregiver)" />
      </Stack.Protected>

      {/* Not protected: the patient History screen loads this page inside a WebView, which has no app login. */}
      <Stack.Screen name="web/history" options={{ headerShown: true, title: 'History' }} />
    </Stack>
  );
}
