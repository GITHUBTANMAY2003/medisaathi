import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Divider, Text, useTheme } from 'react-native-paper';
import { router } from 'expo-router';

import { DataStatus } from '@/components/data-status';
import { PlaceholderButton, PlaceholderScreen } from '@/components/placeholder-screen';
import { useAuth } from '@/context/AuthContext';
import { useAsync } from '@/hooks/use-async';
import { getLinkedPatient } from '@/services/caregiverService';
import { getDoseHistory } from '@/services/doseService';
import { getMedicines } from '@/services/medicineService';
import type { DoseLog, Medicine } from '@/types';

export default function PatientDetailsScreen() {
  const theme = useTheme();
  const { user } = useAuth();
  const caregiverId = user?.id ?? '';

  // 1. Fetch linked patient
  const patient = useAsync(() => getLinkedPatient(caregiverId), [caregiverId]);
  const patientId = patient.data?.id;

  // 2. Fetch medicines for the linked patient
  const medicines = useAsync(
    () => (patientId ? getMedicines(patientId) : Promise.resolve([])),
    [patientId ?? ''],
  );

  // 3. Fetch dose history for the linked patient
  const doseHistory = useAsync(
    () => (patientId ? getDoseHistory(patientId) : Promise.resolve([])),
    [patientId ?? ''],
  );

  // Refresh handler across all data streams
  const handleRefresh = useCallback(() => {
    patient.reload();
    if (patientId) {
      medicines.reload();
      doseHistory.reload();
    }
  }, [patient, patientId, medicines, doseHistory]);

  const handleBackToDashboard = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(caregiver)');
    }
  };

  // Medicine lookup map for friendly dose log display
  const medicineMap = (medicines.data ?? []).reduce<Record<string, Medicine>>((acc, med) => {
    acc[med.id] = med;
    return acc;
  }, {});

  // Recent dose history (reverse chronological, newest first)
  const recentDoses = (doseHistory.data ?? []).slice(-15).reverse();

  return (
    <PlaceholderScreen title="Patient Details" owner="Member 7">
      {/* Patient Profile Section */}
      <DataStatus
        label="Patient Profile"
        loading={patient.loading}
        error={patient.error}
        onRetry={patient.reload}
      >
        {patient.data ? (
          <View style={styles.sectionContent}>
            <View style={styles.headerRow}>
              <Text variant="headlineSmall" style={styles.boldText}>
                {patient.data.name}
              </Text>
              <View
                style={[styles.readOnlyBadge, { backgroundColor: theme.colors.secondaryContainer }]}
              >
                <Text
                  variant="labelSmall"
                  style={{ color: theme.colors.onSecondaryContainer, fontWeight: '700' }}
                >
                  Read-Only Caregiver View
                </Text>
              </View>
            </View>

            <View style={styles.profileDetails}>
              {patient.data.age ? (
                <Text variant="bodyLarge" style={{ color: theme.colors.onSurfaceVariant }}>
                  Age: {patient.data.age}
                </Text>
              ) : null}
              {patient.data.language ? (
                <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                  Preferred Language: {patient.data.language}
                </Text>
              ) : null}
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                Patient ID: {patient.data.id}
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.emptyContainer}>
            <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              No linked patient yet.
            </Text>
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              Link a patient to view their profile, active medications, and dose history.
            </Text>
            <Button
              mode="contained"
              onPress={() => router.push('/link-patient')}
              contentStyle={styles.buttonContent}
              labelStyle={styles.buttonLabel}
            >
              Link Patient
            </Button>
          </View>
        )}
      </DataStatus>

      {/* Only render details if patient is linked */}
      {patient.data ? (
        <>
          {/* Active Medicines Section */}
          <DataStatus
            label="Active Prescriptions"
            loading={medicines.loading}
            error={medicines.error}
            onRetry={medicines.reload}
          >
            {medicines.data && medicines.data.length > 0 ? (
              <View style={styles.listContainer}>
                {medicines.data.map((med) => {
                  const hasStock = typeof med.stock === 'number';
                  const hasThreshold = typeof med.refillThreshold === 'number';
                  const isRefillNeeded =
                    hasStock && hasThreshold && med.stock! <= med.refillThreshold!;

                  return (
                    <Card key={med.id} mode="outlined" style={styles.medicineCard}>
                      <Card.Content style={styles.cardContent}>
                        <View style={styles.headerRow}>
                          <Text variant="titleLarge" style={styles.boldText}>
                            {med.name}
                          </Text>
                          {med.dosage ? (
                            <Text
                              variant="titleMedium"
                              style={{ color: theme.colors.onSurfaceVariant }}
                            >
                              {med.dosage}
                            </Text>
                          ) : null}
                        </View>

                        {/* Prescribed Schedule */}
                        <View style={styles.infoRow}>
                          <Text variant="bodyMedium" style={styles.label}>
                            Schedule:
                          </Text>
                          <Text variant="bodyMedium" style={styles.value}>
                            {med.frequency}
                            {med.prescribedTimes && med.prescribedTimes.length > 0
                              ? ` (${med.prescribedTimes.join(', ')})`
                              : ''}
                          </Text>
                        </View>

                        {/* Instructions */}
                        {med.instructions ? (
                          <View style={styles.infoRow}>
                            <Text variant="bodyMedium" style={styles.label}>
                              Instructions:
                            </Text>
                            <Text variant="bodyMedium" style={styles.value}>
                              {med.instructions}
                            </Text>
                          </View>
                        ) : null}

                        {/* Stock Information */}
                        <View style={styles.infoRow}>
                          <Text variant="bodyMedium" style={styles.label}>
                            Stock Remaining:
                          </Text>
                          <Text variant="bodyMedium" style={styles.value}>
                            {hasStock ? `${med.stock} units` : 'Not recorded'}
                          </Text>
                        </View>

                        {/* Refill Threshold */}
                        {hasThreshold ? (
                          <View style={styles.infoRow}>
                            <Text variant="bodyMedium" style={styles.label}>
                              Refill Threshold:
                            </Text>
                            <Text variant="bodyMedium" style={styles.value}>
                              {med.refillThreshold} units
                            </Text>
                          </View>
                        ) : null}

                        {/* Refill Warning */}
                        {isRefillNeeded ? (
                          <View
                            style={[
                              styles.refillWarningBox,
                              { backgroundColor: theme.colors.errorContainer },
                            ]}
                            accessibilityRole="alert"
                            accessibilityLabel={`Refill soon: ${med.name} stock is ${med.stock}, threshold is ${med.refillThreshold}`}
                          >
                            <Text
                              variant="titleMedium"
                              style={[styles.boldText, { color: theme.colors.onErrorContainer }]}
                            >
                              ⚠️ Refill soon
                            </Text>
                            <Text
                              variant="bodyMedium"
                              style={{ color: theme.colors.onErrorContainer }}
                            >
                              Current stock ({med.stock}) is at or below the refill threshold (
                              {med.refillThreshold}).
                            </Text>
                          </View>
                        ) : hasStock ? (
                          <Text
                            variant="bodySmall"
                            style={{ color: theme.colors.onSurfaceVariant }}
                          >
                            Refill status: Stock adequate ({med.stock} remaining)
                          </Text>
                        ) : (
                          <Text
                            variant="bodySmall"
                            style={{ color: theme.colors.onSurfaceVariant }}
                          >
                            Refill status: Stock tracking unavailable
                          </Text>
                        )}
                      </Card.Content>
                    </Card>
                  );
                })}
              </View>
            ) : (
              <View style={styles.emptyContainer}>
                <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                  No active medicines recorded for this patient.
                </Text>
              </View>
            )}
          </DataStatus>

          {/* Dose History Section */}
          <DataStatus
            label="Dose History"
            loading={doseHistory.loading}
            error={doseHistory.error}
            onRetry={doseHistory.reload}
          >
            {recentDoses.length > 0 ? (
              <View style={styles.listContainer}>
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  Showing latest recorded doses:
                </Text>
                {recentDoses.map((dose: DoseLog) => {
                  const medicineName = medicineMap[dose.medicineId]?.name ?? dose.medicineId;
                  const isTaken = dose.status === 'TAKEN';
                  const isSkipped = dose.status === 'SKIPPED';
                  const isMissed = dose.status === 'MISSED';
                  // PENDING is unconfirmed, not proof of a miss; MISSED is set by the backend
                  // after the grace period.
                  const statusLabel = isTaken
                    ? 'Taken'
                    : isSkipped
                      ? 'Skipped'
                      : isMissed
                        ? 'Missed'
                        : 'Not confirmed';

                  const badgeColor = isTaken
                    ? theme.colors.primaryContainer
                    : isSkipped || isMissed
                      ? theme.colors.errorContainer
                      : theme.colors.surfaceVariant;

                  const textColor = isTaken
                    ? theme.colors.onPrimaryContainer
                    : isSkipped || isMissed
                      ? theme.colors.onErrorContainer
                      : theme.colors.onSurfaceVariant;

                  const scheduledFormatted = new Date(dose.scheduledTime).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  return (
                    <Card key={dose.id} mode="outlined" style={styles.historyCard}>
                      <Card.Content style={styles.cardContent}>
                        <View style={styles.headerRow}>
                          <Text variant="titleMedium" style={styles.boldText}>
                            {medicineName}
                          </Text>
                          <View style={[styles.statusBadge, { backgroundColor: badgeColor }]}>
                            <Text
                              variant="labelMedium"
                              style={[styles.boldText, { color: textColor }]}
                            >
                              {statusLabel}
                            </Text>
                          </View>
                        </View>

                        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                          Scheduled: {scheduledFormatted}
                        </Text>

                        {isTaken && dose.takenAt ? (
                          <Text
                            variant="bodySmall"
                            style={{ color: theme.colors.onSurfaceVariant }}
                          >
                            Confirmed taken at:{' '}
                            {new Date(dose.takenAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </Text>
                        ) : null}
                      </Card.Content>
                    </Card>
                  );
                })}
              </View>
            ) : (
              <View style={styles.emptyContainer}>
                <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                  No dose logs found for this patient.
                </Text>
              </View>
            )}
          </DataStatus>
        </>
      ) : null}

      <Divider style={styles.divider} />

      {/* Screen Navigation Actions */}
      <PlaceholderButton label="Refresh Details" mode="outlined" onPress={handleRefresh} />
      <PlaceholderButton
        label="Back to Dashboard"
        mode="contained"
        onPress={handleBackToDashboard}
      />
    </PlaceholderScreen>
  );
}

const styles = StyleSheet.create({
  sectionContent: {
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  boldText: {
    fontWeight: '700',
  },
  readOnlyBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  profileDetails: {
    gap: 4,
  },
  emptyContainer: {
    gap: 8,
    alignItems: 'flex-start',
    paddingVertical: 4,
  },
  listContainer: {
    gap: 12,
  },
  medicineCard: {
    borderRadius: 10,
  },
  historyCard: {
    borderRadius: 10,
  },
  cardContent: {
    gap: 8,
    padding: 12,
  },
  infoRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  label: {
    fontWeight: '600',
  },
  value: {
    flexShrink: 1,
  },
  refillWarningBox: {
    padding: 10,
    borderRadius: 8,
    gap: 4,
    marginTop: 4,
  },
  divider: {
    marginVertical: 8,
  },
  buttonContent: {
    minHeight: 48,
    paddingHorizontal: 16,
  },
  buttonLabel: {
    fontSize: 18,
  },
});
