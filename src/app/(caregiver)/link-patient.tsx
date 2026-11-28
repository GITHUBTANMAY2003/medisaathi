import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Text, TextInput, useTheme } from 'react-native-paper';
import { router } from 'expo-router';

import { PlaceholderScreen } from '@/components/placeholder-screen';
import { redeemInvitation } from '@/services/caregiverService';
import type { CaregiverLink } from '@/types';

export default function LinkPatientScreen() {
  const theme = useTheme();

  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CaregiverLink | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Guard against double-tapping Submit while a request is in flight
  const inFlight = useRef(false);

  const handleSubmit = async (codeToSubmit?: string) => {
    if (inFlight.current) return;
    const targetCode = (codeToSubmit ?? code).trim().toUpperCase();
    if (!targetCode) {
      setError('Please enter an invitation code.');
      return;
    }
    inFlight.current = true;
    setLoading(true);
    setError(null);

    try {
      const link = await redeemInvitation(targetCode);
      setResult(link);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to redeem invitation code.');
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };

  const handleBackToDashboard = () => {
    router.replace('/(caregiver)');
  };

  const resetForm = () => {
    setResult(null);
    setCode('');
    setError(null);
  };

  return (
    <PlaceholderScreen title="Link Patient" owner="Member 7">
      {result ? (
        result.status === 'APPROVED' ? (
          /* Approved State */
          <Card
            mode="outlined"
            style={[styles.card, { backgroundColor: theme.colors.primaryContainer }]}
          >
            <Card.Content style={styles.cardContent}>
              <Text
                variant="headlineSmall"
                style={[styles.boldText, { color: theme.colors.onPrimaryContainer }]}
              >
                Patient Linked Successfully
              </Text>
              <Text
                variant="titleMedium"
                style={[styles.boldText, { color: theme.colors.onPrimaryContainer }]}
              >
                Status: Approved
              </Text>
              <Text variant="bodyLarge" style={{ color: theme.colors.onPrimaryContainer }}>
                You are approved as a caregiver for this patient. You can now access their
                medication schedule, dose history, and refill warnings.
              </Text>
              <Text variant="bodySmall" style={{ color: theme.colors.onPrimaryContainer }}>
                Link ID: {result.id}
              </Text>

              <View style={styles.actionsGroup}>
                <Button
                  mode="contained"
                  onPress={handleBackToDashboard}
                  style={styles.actionButton}
                  contentStyle={styles.buttonContent}
                  labelStyle={styles.buttonLabel}
                >
                  Go to Dashboard
                </Button>
                <Button
                  mode="outlined"
                  onPress={() => router.push('/patient')}
                  style={styles.actionButton}
                  contentStyle={styles.buttonContent}
                  labelStyle={styles.buttonLabel}
                >
                  View Patient Details
                </Button>
                <Button mode="text" onPress={resetForm} labelStyle={styles.textButtonLabel}>
                  Link Another Patient
                </Button>
              </View>
            </Card.Content>
          </Card>
        ) : (
          /* Pending State */
          <Card
            mode="outlined"
            style={[styles.card, { backgroundColor: theme.colors.surfaceVariant }]}
          >
            <Card.Content style={styles.cardContent}>
              <Text
                variant="headlineSmall"
                style={[styles.boldText, { color: theme.colors.onSurfaceVariant }]}
              >
                Invitation Submitted
              </Text>
              <Text variant="titleLarge" style={[styles.boldText, { color: theme.colors.primary }]}>
                Waiting for the patient to approve
              </Text>
              <Text variant="bodyLarge" style={{ color: theme.colors.onSurfaceVariant }}>
                Your link request is pending confirmation. Once the patient approves the link, their
                details will automatically appear on your dashboard.
              </Text>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                Link ID: {result.id}
              </Text>

              <View style={styles.actionsGroup}>
                <Button
                  mode="contained"
                  onPress={handleBackToDashboard}
                  style={styles.actionButton}
                  contentStyle={styles.buttonContent}
                  labelStyle={styles.buttonLabel}
                >
                  Back to Dashboard
                </Button>
                <Button mode="text" onPress={resetForm} labelStyle={styles.textButtonLabel}>
                  Link Another Patient
                </Button>
              </View>
            </Card.Content>
          </Card>
        )
      ) : (
        /* Input & Submission Form */
        <Card mode="outlined" style={styles.card}>
          <Card.Content style={styles.cardContent}>
            <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              Enter the 6-character invitation code shared by the patient.
            </Text>

            <TextInput
              mode="outlined"
              label="Invitation Code"
              placeholder="e.g. RAM123"
              value={code}
              onChangeText={(text) => {
                setCode(text.toUpperCase());
                if (error) setError(null);
              }}
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!loading}
              error={Boolean(error)}
              contentStyle={styles.inputContent}
              accessibilityLabel="Invitation Code input"
            />

            {error ? (
              <Text variant="bodyMedium" style={{ color: theme.colors.error, fontWeight: '600' }}>
                {error}
              </Text>
            ) : null}

            {/* Demo Codes Helper */}
            <View style={styles.demoHelper}>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                Demo codes:
              </Text>
              <View style={styles.demoButtonsRow}>
                <Button
                  mode="outlined"
                  compact
                  disabled={loading}
                  onPress={() => {
                    setCode('RAM123');
                    if (error) setError(null);
                  }}
                >
                  RAM123 (Approved)
                </Button>
                <Button
                  mode="outlined"
                  compact
                  disabled={loading}
                  onPress={() => {
                    setCode('LAK456');
                    if (error) setError(null);
                  }}
                >
                  LAK456 (Pending)
                </Button>
              </View>
            </View>

            <View style={styles.actionsGroup}>
              <Button
                mode="contained"
                onPress={() => handleSubmit()}
                loading={loading}
                disabled={loading || !code.trim()}
                style={styles.actionButton}
                contentStyle={styles.buttonContent}
                labelStyle={styles.buttonLabel}
              >
                {loading ? 'Submitting…' : 'Submit Code'}
              </Button>
              <Button
                mode="outlined"
                disabled={loading}
                onPress={handleBackToDashboard}
                style={styles.actionButton}
                contentStyle={styles.buttonContent}
                labelStyle={styles.buttonLabel}
              >
                Back to Dashboard
              </Button>
            </View>
          </Card.Content>
        </Card>
      )}
    </PlaceholderScreen>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
  },
  cardContent: {
    gap: 16,
    padding: 16,
  },
  boldText: {
    fontWeight: '700',
  },
  inputContent: {
    fontSize: 20,
    letterSpacing: 2,
    fontWeight: '600',
  },
  demoHelper: {
    gap: 6,
    marginTop: 4,
  },
  demoButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  actionsGroup: {
    marginTop: 8,
    gap: 12,
  },
  actionButton: {
    borderRadius: 8,
  },
  buttonContent: {
    minHeight: 52,
  },
  buttonLabel: {
    fontSize: 18,
    fontWeight: '600',
  },
  textButtonLabel: {
    fontSize: 16,
  },
});
