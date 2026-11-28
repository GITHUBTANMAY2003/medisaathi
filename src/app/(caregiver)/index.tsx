import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { router } from 'expo-router';

import { TodayDoseSummary, getTodayDoseRange } from '@/components/caregiver';
import { DataStatus } from '@/components/data-status';
import { PlaceholderButton, PlaceholderScreen } from '@/components/placeholder-screen';
import { useAuth } from '@/context/AuthContext';
import { useAsync } from '@/hooks/use-async';
import { getLinkedPatient } from '@/services/caregiverService';
import { getDoseHistory } from '@/services/doseService';

export default function CaregiverDashboardScreen() {
  const theme = useTheme();
  const { user, logout } = useAuth();
  const caregiverId = user?.id ?? '';

  // Track local day so the dose summary auto-refreshes at midnight
  const [localDayKey, setLocalDayKey] = useState(() => new Date().toDateString());

  useEffect(() => {
    const timer = setInterval(() => {
      const today = new Date().toDateString();
      setLocalDayKey((prev) => (prev !== today ? today : prev));
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  // 1. Fetch linked patient
  const patient = useAsync(() => getLinkedPatient(caregiverId), [caregiverId]);
  const patientId = patient.data?.id;

  // 2. Fetch today's dose history for the linked patient
  //    localDayKey is included so getTodayDoseRange() is recalculated when the day changes.
  const doses = useAsync(
    () => (patientId ? getDoseHistory(patientId, getTodayDoseRange()) : Promise.resolve([])),
    [patientId ?? '', localDayKey],
  );

  // Refresh functionality: reloads both patient and dose data
  const handleRefresh = useCallback(() => {
    patient.reload();
    if (patientId) {
      doses.reload();
    }
  }, [patient, patientId, doses]);

  const isDoseLoading = patient.loading || (Boolean(patientId) && doses.loading);

  return (
    <PlaceholderScreen title="Caregiver Dashboard" owner="Member 7">
      {/* Linked Patient Section */}
      <DataStatus
        label="Linked patient"
        loading={patient.loading}
        error={patient.error}
        onRetry={patient.reload}
      >
        {patient.data ? (
          <View style={styles.patientInfo}>
            <Text variant="headlineSmall" style={styles.patientName}>
              {patient.data.name}
            </Text>
            {patient.data.age ? (
              <Text variant="bodyLarge" style={{ color: theme.colors.onSurfaceVariant }}>
                Age: {patient.data.age}
              </Text>
            ) : null}
            {patient.data.language ? (
              <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                Preferred language: {patient.data.language}
              </Text>
            ) : null}
          </View>
        ) : (
          <View style={styles.emptyContainer}>
            <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              No linked patient yet.
            </Text>
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              Link a patient to view their daily schedule, dose history, and refill warnings.
            </Text>
            <Button
              mode="contained"
              onPress={() => router.push('/link-patient')}
              style={styles.inlineButton}
              contentStyle={styles.buttonContent}
              labelStyle={styles.buttonLabel}
            >
              Link Patient
            </Button>
          </View>
        )}
      </DataStatus>

      {/* Today's Dose Summary Section */}
      <DataStatus
        label="Today's dose summary"
        loading={isDoseLoading}
        error={patient.error ?? doses.error}
        onRetry={patient.error ? patient.reload : doses.reload}
      >
        {!patient.data ? (
          <View style={styles.emptyContainer}>
            <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              No patient linked. Link a patient to see today&apos;s doses.
            </Text>
          </View>
        ) : doses.data && doses.data.length > 0 ? (
          <TodayDoseSummary doses={doses.data} />
        ) : (
          <View style={styles.emptyContainer}>
            <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              No doses scheduled today.
            </Text>
          </View>
        )}
      </DataStatus>

      {/* Navigation & Actions */}
      {patient.data ? (
        <PlaceholderButton label="Patient Details" onPress={() => router.push('/patient')} />
      ) : null}
      <PlaceholderButton
        label="Link Patient"
        mode={patient.data ? 'outlined' : 'contained'}
        onPress={() => router.push('/link-patient')}
      />
      <PlaceholderButton label="Refresh Dashboard" mode="outlined" onPress={handleRefresh} />
      <PlaceholderButton label="Log out" mode="outlined" onPress={logout} />
    </PlaceholderScreen>
  );
}

const styles = StyleSheet.create({
  patientInfo: {
    gap: 4,
  },
  patientName: {
    fontWeight: '700',
  },
  emptyContainer: {
    gap: 8,
    alignItems: 'flex-start',
  },
  inlineButton: {
    marginTop: 4,
  },
  buttonContent: {
    minHeight: 48,
    paddingHorizontal: 16,
  },
  buttonLabel: {
    fontSize: 18,
  },
});
