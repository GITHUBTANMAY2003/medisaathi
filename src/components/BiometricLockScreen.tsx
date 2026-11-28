import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Card, Text, useTheme } from 'react-native-paper';

import { useBiometricAuth } from '@/hooks/useBiometricAuth';

export type BiometricLockScreenProps = {
  /** Called only when device biometric verification succeeds. */
  onAuthenticated: () => void;
  /** Optional agreed fallback action (for example, caregiver account re-login/sign-out). */
  onFallbackAuth?: () => void;
  fallbackLabel?: string;
  title?: string;
  description?: string;
};

/**
 * Reusable local biometric lock screen for the caregiver area. Owner: Member 6.
 * Does not handle navigation or Firebase authorization itself; notifies the parent
 * screen via `onAuthenticated` or `onFallbackAuth`.
 */
export function BiometricLockScreen({
  onAuthenticated,
  onFallbackAuth,
  fallbackLabel = 'Use another sign-in option',
  title = 'Caregiver Verification',
  description = 'Confirm your identity on this device before viewing patient medication details.',
}: BiometricLockScreenProps) {
  const theme = useTheme();
  const {
    isAvailable,
    hardwareAvailable,
    isChecking,
    isAuthenticating,
    availability,
    error,
    authenticate,
  } = useBiometricAuth();

  async function handleUnlock() {
    const result = await authenticate();
    if (result.success) {
      onAuthenticated();
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Card mode="outlined">
        <Card.Content style={styles.cardContent}>
          <Text variant="headlineMedium" style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            {description}
          </Text>

          {isChecking ? (
            <View style={styles.loadingRow} accessibilityLabel="Checking biometric support">
              <ActivityIndicator />
              <Text variant="titleMedium">Checking device security…</Text>
            </View>
          ) : isAvailable ? (
            <View style={styles.actions}>
              {error ? (
                <Text variant="titleMedium" style={{ color: theme.colors.error }}>
                  {error}
                </Text>
              ) : null}
              <Button
                mode="contained"
                onPress={handleUnlock}
                loading={isAuthenticating}
                disabled={isAuthenticating}
                contentStyle={styles.buttonContent}
                labelStyle={styles.buttonLabel}
              >
                {isAuthenticating ? 'Verifying…' : 'Unlock with Biometrics'}
              </Button>
            </View>
          ) : (
            <View style={styles.actions}>
              <Text variant="titleMedium" style={{ color: theme.colors.error }}>
                {availability?.reason ??
                  (hardwareAvailable
                    ? 'No fingerprint or face unlock is enrolled on this device.'
                    : 'Biometric authentication is not available on this device.')}
              </Text>
              <Text variant="bodyLarge" style={{ color: theme.colors.onSurfaceVariant }}>
                Protected caregiver access requires device biometrics or your agreed account
                authentication fallback.
              </Text>
            </View>
          )}

          {onFallbackAuth ? (
            <Button
              mode="outlined"
              onPress={onFallbackAuth}
              disabled={isAuthenticating}
              contentStyle={styles.buttonContent}
              labelStyle={styles.buttonLabel}
            >
              {fallbackLabel}
            </Button>
          ) : null}
        </Card.Content>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  cardContent: {
    gap: 16,
  },
  title: {
    fontWeight: '700',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  actions: {
    gap: 12,
    marginTop: 4,
  },
  buttonContent: {
    minHeight: 56,
  },
  buttonLabel: {
    fontSize: 18,
    lineHeight: 26,
  },
});
