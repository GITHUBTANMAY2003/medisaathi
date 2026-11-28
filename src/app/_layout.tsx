import '../global.css';

import { Stack } from 'expo-router';
import { HeartPulse } from 'lucide-react-native';
import { Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Btn, Loading } from '@/components/ui';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { AppThemeProvider, ThemeRemount } from '@/theme/app-theme-provider';
import { C, themedStyles } from '@/theme/colors';
import { useStackScreenOptions } from '@/theme/use-stack-screen-options';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppThemeProvider>
        <AuthProvider>
          <ThemeRemount>
            <RootNavigator />
          </ThemeRemount>
        </AuthProvider>
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}

/**
 * Route protection: no user → (auth); patient → (patient) + assistant;
 * caregiver → (caregiver) + assistant. When the guard changes (login/logout), Expo Router
 * moves to the first screen that is allowed, so logout lands on Welcome.
 */
function RootNavigator() {
  const { status, user, role, caregiverVerified, errorText, reloadProfile, logout } = useAuth();
  const screenOptions = useStackScreenOptions();

  if (status === 'loading') {
    return (
      <View style={styles.splash}>
        <HeartPulse size={56} color={C.primary} />
        <Text style={styles.brand}>MediSaathi</Text>
        <Loading label="Signing you in…" />
      </View>
    );
  }

  if (status === 'error') {
    return (
      <View style={styles.splash}>
        <HeartPulse size={56} color={C.danger} />
        <Text style={styles.brand}>Cannot load your account</Text>
        <Text style={styles.err}>{errorText}</Text>
        <View style={{ gap: 12, width: 280 }}>
          <Btn label="Try again" onPress={() => void reloadProfile()} />
          <Btn label="Sign out" variant="outline" onPress={logout} />
        </View>
      </View>
    );
  }

  const canUseAssistant = role === 'patient' || (role === 'caregiver' && caregiverVerified);

  return (
    <Stack screenOptions={{ ...screenOptions, headerShown: false }}>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      <Stack.Protected guard={role === 'patient'}>
        <Stack.Screen name="(patient)" />
      </Stack.Protected>

      <Stack.Protected guard={role === 'caregiver'}>
        <Stack.Screen name="(caregiver)" />
      </Stack.Protected>

      <Stack.Protected guard={canUseAssistant}>
        <Stack.Screen
          name="assistant/index"
          options={{ headerShown: true, title: 'MediSaathi Assistant' }}
        />
      </Stack.Protected>

      {/* Not protected: the patient History screen can also be opened as a web page. */}
      <Stack.Screen name="web/history" options={{ headerShown: true, title: 'History' }} />
    </Stack>
  );
}

const styles = themedStyles((C) => ({
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 24,
    backgroundColor: C.bg,
  },
  brand: { fontSize: 26, fontWeight: '700', color: C.text },
  err: { fontSize: 16, color: C.muted, textAlign: 'center', maxWidth: 460 },
}));
