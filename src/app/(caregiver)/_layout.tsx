/**
 * Caregiver area layout. Owner: Member 1 (layout and gate).
 * The device check is Member 6's authenticateCaregiver() in src/services/biometricService.ts.
 *
 * On web there is no gate: the browser has no biometrics, so account sign-in (route
 * protection) is what protects the caregiver area there.
 *
 * Biometric success only unlocks this screen on this phone. It is NOT authorisation:
 * the caregiver must still be signed in (route protection in src/app/_layout.tsx) and
 * linked to the patient (checked by Member 4's services and backend).
 */
import { Stack } from 'expo-router';
import { Fingerprint } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Text, useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/context/AuthContext';
import { authenticateCaregiver, type BiometricResult } from '@/services/biometricService';
import { useStackScreenOptions } from '@/theme/use-stack-screen-options';
import { describeGateResult, type GateFailure } from '@/utils/caregiver-gate-message';

/** How long the app may stay in the background before the caregiver area locks again. */
const RELOCK_AFTER_MS = 60 * 1000;

/** The browser has no biometrics, so the gate (and re-lock) only applies in the native app. */
const GATE_ENABLED = Platform.OS !== 'web';

export default function CaregiverLayout() {
  const { caregiverVerified, markCaregiverVerified, lockCaregiverArea } = useAuth();
  const screenOptions = useStackScreenOptions();

  // On web, mark the caregiver verified straight away (no gate is shown there).
  useEffect(() => {
    if (!GATE_ENABLED && !caregiverVerified) {
      markCaregiverVerified();
    }
  }, [caregiverVerified, markCaregiverVerified]);

  // Re-lock after more than 60 seconds in the background.
  const backgroundedAt = useRef<number | null>(null);
  useEffect(() => {
    if (!GATE_ENABLED) {
      return;
    }
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        backgroundedAt.current = Date.now();
      } else if (state === 'active') {
        const since = backgroundedAt.current;
        backgroundedAt.current = null;
        if (since !== null && Date.now() - since > RELOCK_AFTER_MS) {
          lockCaregiverArea();
        }
      }
    });
    return () => subscription.remove();
  }, [lockCaregiverArea]);

  if (GATE_ENABLED && !caregiverVerified) {
    return <CaregiverGate />;
  }

  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="index" options={{ headerShown: false, title: 'Caregiver view' }} />
      <Stack.Screen name="patient" options={{ title: 'Patient details' }} />
      <Stack.Screen name="link-patient" options={{ title: 'Link a patient' }} />
    </Stack>
  );
}

type GateStatus = { kind: 'checking' } | GateFailure;

/**
 * Asks for the fingerprint (or face / screen lock) as soon as it appears.
 * There is no way past it except passing the check or logging out.
 */
function CaregiverGate() {
  const { markCaregiverVerified, logout } = useAuth();
  const theme = useTheme();
  const [status, setStatus] = useState<GateStatus>({ kind: 'checking' });
  const started = useRef(false);

  const runCheck = useCallback(async () => {
    let result: BiometricResult;
    try {
      result = await authenticateCaregiver();
    } catch (err) {
      result = {
        success: false,
        outcome: 'system_error',
        error: err instanceof Error ? err.message : undefined,
      };
    }
    if (result.success) {
      markCaregiverVerified();
    } else {
      setStatus(describeGateResult(result));
    }
  }, [markCaregiverVerified]);

  // Ask automatically the first time the gate is shown (once, even if effects run twice).
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      void runCheck();
    }
  }, [runCheck]);

  const tryAgain = () => {
    setStatus({ kind: 'checking' });
    void runCheck();
  };

  const buttonLabel = [theme.fonts.titleLarge, styles.buttonLabel];

  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: theme.colors.background }]}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.icon} accessibilityElementsHidden importantForAccessibility="no">
          <Fingerprint
            size={72}
            color={
              status.kind === 'checking' || status.kind === 'cancelled'
                ? theme.colors.primary
                : theme.colors.error
            }
          />
        </View>

        <Text variant="headlineMedium" style={styles.center} accessibilityRole="header">
          Caregiver area
        </Text>

        {status.kind === 'checking' ? (
          <View style={styles.checking} accessibilityLiveRegion="polite">
            <ActivityIndicator size="large" />
            <Text variant="titleLarge" style={styles.center}>
              Checking your fingerprint…
            </Text>
          </View>
        ) : (
          <>
            <Text
              variant="titleLarge"
              style={styles.center}
              accessibilityRole="alert"
              accessibilityLiveRegion="assertive"
            >
              {status.message}
            </Text>
            <View style={styles.actions}>
              <Button
                mode="contained"
                onPress={tryAgain}
                contentStyle={styles.buttonContent}
                labelStyle={buttonLabel}
              >
                Try again
              </Button>
              <Button
                mode="outlined"
                onPress={logout}
                contentStyle={styles.buttonContent}
                labelStyle={buttonLabel}
              >
                Log out
              </Button>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
    gap: 20,
  },
  icon: { alignItems: 'center' },
  center: { textAlign: 'center' },
  checking: { alignItems: 'center', gap: 16 },
  actions: { gap: 16, marginTop: 8 },
  buttonContent: { minHeight: 64 },
  buttonLabel: { marginVertical: 12 },
});
