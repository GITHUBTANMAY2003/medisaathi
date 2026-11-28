import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Button, Card, Chip, Divider, Text, useTheme, type MD3Theme } from 'react-native-paper';

import { DataStatus } from '@/components/data-status';
import { useAuth } from '@/context/AuthContext';
import { useAsync } from '@/hooks/use-async';
import { getLinkedPatient } from '@/services/caregiverService';
import { getDoseHistory } from '@/services/doseService';
import { getMedicines } from '@/services/medicineService';
import type { DoseLog, DoseStatus, Medicine, UserRole } from '@/types';

type FilterOption = 'ALL' | 'TAKEN' | 'NOT_CONFIRMED' | 'MISSED' | 'SKIPPED';

/**
 * Returns accessible high-contrast colors matching the React Native Paper MD3 theme.
 */
function getStatusBadgeColors(status: DoseStatus, theme: MD3Theme) {
  if (status === 'TAKEN') {
    return {
      bg: theme.colors.primaryContainer,
      text: theme.colors.onPrimaryContainer,
      label: 'Taken',
    };
  }
  if (status === 'SKIPPED') {
    return {
      bg: theme.colors.errorContainer,
      text: theme.colors.onErrorContainer,
      label: 'Skipped',
    };
  }
  if (status === 'MISSED') {
    // MISSED is set by the backend after the grace period.
    return {
      bg: theme.colors.errorContainer,
      text: theme.colors.onErrorContainer,
      label: 'Missed',
    };
  }
  // PENDING is unconfirmed, not proof of a miss; MISSED is set by the backend after the
  // grace period.
  return {
    bg: theme.colors.surfaceVariant,
    text: theme.colors.onSurfaceVariant,
    label: 'Not confirmed',
  };
}

type PageUser = { id: string; role: UserRole; name?: string };

/**
 * The user that the app's History WebView (src/app/(patient)/history.tsx) injects before the
 * page loads. Only read inside that WebView (window.ReactNativeWebView exists), so a normal
 * browser visitor who is not signed in gets nothing.
 * Mock-phase only. When Firebase login lands, Member 4 replaces this with a short-lived
 * Firebase custom token; never trust a client-supplied id on the backend.
 */
function readWebViewUser(): PageUser | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const w = window as Window & { ReactNativeWebView?: unknown; __MEDISAATHI_USER__?: unknown };
  if (!w.ReactNativeWebView) {
    return null;
  }
  const value = w.__MEDISAATHI_USER__ as Partial<PageUser> | undefined;
  if (
    !value ||
    typeof value.id !== 'string' ||
    !value.id ||
    (value.role !== 'patient' && value.role !== 'caregiver')
  ) {
    return null;
  }
  return value as PageUser;
}

// The injected value is set once before the page loads, so there is nothing to subscribe to.
const subscribeNever = () => () => {};
// Server render has no window: return null there so hydration matches, then read it on the client.
const readNothing = () => null;

function formatScheduledTime(isoString: string): { date: string; time: string } {
  const d = new Date(isoString);
  const date = d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const time = d.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
  return { date, time };
}

/**
 * The History page for MediSaathi.
 *
 * Served at /web/history (web browser), rendered by (patient)/history.web.tsx on web,
 * and shown inside the native Android WebView by (patient)/history.tsx.
 *
 * Owner: Member 7 — Caregiver UI / QA
 */
export function WebHistoryScreen() {
  const theme = useTheme<MD3Theme>();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;

  const [activeFilter, setActiveFilter] = useState<FilterOption>('ALL');

  // Signed-in user from useAuth(), like the other caregiver screens. Inside the app's WebView
  // there is no app login, so fall back to the user the WebView injected. A patient sees their
  // own history; a caregiver sees their linked patient's. Signed out: nothing is loaded.
  const { user: authUser } = useAuth();
  const webViewUser = useSyncExternalStore(subscribeNever, readWebViewUser, readNothing);
  const user: PageUser | null = authUser ?? webViewUser;
  const caregiverId = user?.role === 'caregiver' ? user.id : '';
  const linkedPatient = useAsync(
    () => (caregiverId ? getLinkedPatient(caregiverId) : Promise.resolve(null)),
    [caregiverId],
  );
  const target =
    user?.role === 'patient'
      ? { id: user.id, name: user.name }
      : linkedPatient.data
        ? { id: linkedPatient.data.id, name: linkedPatient.data.name }
        : null;
  const targetUserId = target?.id ?? '';

  // 1. Fetch medicines for drug name lookup
  const medicines = useAsync(
    () => (targetUserId ? getMedicines(targetUserId) : Promise.resolve([])),
    [targetUserId],
  );

  // 2. Fetch dose logs for the patient
  const doses = useAsync(
    () => (targetUserId ? getDoseHistory(targetUserId) : Promise.resolve([])),
    [targetUserId],
  );

  // Refresh data across all streams
  const handleRefresh = useCallback(() => {
    if (caregiverId) {
      linkedPatient.reload();
    }
    medicines.reload();
    doses.reload();
  }, [caregiverId, linkedPatient, medicines, doses]);

  // Lookup map: medicineId -> Medicine
  const medicineMap = useMemo(() => {
    return (medicines.data ?? []).reduce<Record<string, Medicine>>((acc, med) => {
      acc[med.id] = med;
      return acc;
    }, {});
  }, [medicines.data]);

  // Summary counts across all doses
  const counts = useMemo(() => {
    let taken = 0;
    let notConfirmed = 0;
    let missed = 0;
    let skipped = 0;

    for (const d of doses.data ?? []) {
      if (d.status === 'TAKEN') {
        taken += 1;
      } else if (d.status === 'SKIPPED') {
        skipped += 1;
      } else if (d.status === 'MISSED') {
        missed += 1;
      } else {
        // PENDING is unconfirmed, not proof of a miss.
        notConfirmed += 1;
      }
    }

    return {
      total: (doses.data ?? []).length,
      taken,
      notConfirmed,
      missed,
      skipped,
    };
  }, [doses.data]);

  // Filtered doses sorted reverse-chronologically (newest first)
  const filteredDoses = useMemo(() => {
    const raw = doses.data ? [...doses.data].reverse() : [];
    if (activeFilter === 'ALL') return raw;
    if (activeFilter === 'TAKEN') return raw.filter((d) => d.status === 'TAKEN');
    if (activeFilter === 'SKIPPED') return raw.filter((d) => d.status === 'SKIPPED');
    if (activeFilter === 'MISSED') return raw.filter((d) => d.status === 'MISSED');
    if (activeFilter === 'NOT_CONFIRMED') {
      return raw.filter(
        (d) => d.status !== 'TAKEN' && d.status !== 'SKIPPED' && d.status !== 'MISSED',
      );
    }
    return raw;
  }, [doses.data, activeFilter]);

  const isLoading = linkedPatient.loading || doses.loading || medicines.loading;
  const hasError = linkedPatient.error || doses.error || medicines.error;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      contentContainerStyle={[
        styles.scrollContent,
        isDesktop ? styles.desktopContent : styles.mobileContent,
      ]}
    >
      {/* Page Header */}
      <View style={styles.headerArea}>
        <View style={styles.titleRow}>
          <Text variant="headlineMedium" style={styles.boldText} accessibilityRole="header">
            Dose History
          </Text>
          <Button
            mode="outlined"
            compact
            onPress={handleRefresh}
            disabled={isLoading}
            style={styles.refreshButton}
          >
            Refresh
          </Button>
        </View>
        {target?.name ? (
          <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            Patient: {target.name}
          </Text>
        ) : null}
      </View>

      {/* Security Disclaimer Banner */}
      <Card
        mode="outlined"
        style={[styles.disclaimerCard, { backgroundColor: theme.colors.surfaceVariant }]}
      >
        <Card.Content style={styles.disclaimerContent}>
          <Text
            variant="labelLarge"
            style={[styles.boldText, { color: theme.colors.onSurfaceVariant }]}
          >
            ℹ️ Synthetic Demo Dose History
          </Text>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            This page displays fictional demonstration records only. Real patient health records are
            strictly confidential and require authenticated caregiver or patient credentials.
          </Text>
        </Card.Content>
      </Card>

      {/* Metric Summary Cards */}
      <View style={[styles.summaryRow, isDesktop ? styles.desktopSummary : styles.mobileSummary]}>
        <View style={[styles.summaryCard, { backgroundColor: theme.colors.surfaceVariant }]}>
          <Text variant="headlineSmall" style={styles.boldText}>
            {counts.total}
          </Text>
          <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            Total Doses
          </Text>
        </View>
        <View style={[styles.summaryCard, { backgroundColor: theme.colors.primaryContainer }]}>
          <Text
            variant="headlineSmall"
            style={[styles.boldText, { color: theme.colors.onPrimaryContainer }]}
          >
            {counts.taken}
          </Text>
          <Text variant="labelMedium" style={{ color: theme.colors.onPrimaryContainer }}>
            Taken
          </Text>
        </View>
        <View style={[styles.summaryCard, { backgroundColor: theme.colors.surfaceVariant }]}>
          <Text
            variant="headlineSmall"
            style={[styles.boldText, { color: theme.colors.onSurfaceVariant }]}
          >
            {counts.notConfirmed}
          </Text>
          <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            Not confirmed
          </Text>
        </View>
        <View style={[styles.summaryCard, { backgroundColor: theme.colors.errorContainer }]}>
          <Text
            variant="headlineSmall"
            style={[styles.boldText, { color: theme.colors.onErrorContainer }]}
          >
            {counts.missed}
          </Text>
          <Text variant="labelMedium" style={{ color: theme.colors.onErrorContainer }}>
            Missed
          </Text>
        </View>
        <View style={[styles.summaryCard, { backgroundColor: theme.colors.errorContainer }]}>
          <Text
            variant="headlineSmall"
            style={[styles.boldText, { color: theme.colors.onErrorContainer }]}
          >
            {counts.skipped}
          </Text>
          <Text variant="labelMedium" style={{ color: theme.colors.onErrorContainer }}>
            Skipped
          </Text>
        </View>
      </View>

      {/* Filter Chips */}
      <View style={styles.filtersContainer}>
        <Chip
          selected={activeFilter === 'ALL'}
          onPress={() => setActiveFilter('ALL')}
          style={styles.chip}
        >
          All ({counts.total})
        </Chip>
        <Chip
          selected={activeFilter === 'TAKEN'}
          onPress={() => setActiveFilter('TAKEN')}
          style={styles.chip}
        >
          Taken ({counts.taken})
        </Chip>
        <Chip
          selected={activeFilter === 'NOT_CONFIRMED'}
          onPress={() => setActiveFilter('NOT_CONFIRMED')}
          style={styles.chip}
        >
          Not confirmed ({counts.notConfirmed})
        </Chip>
        <Chip
          selected={activeFilter === 'MISSED'}
          onPress={() => setActiveFilter('MISSED')}
          style={styles.chip}
        >
          Missed ({counts.missed})
        </Chip>
        <Chip
          selected={activeFilter === 'SKIPPED'}
          onPress={() => setActiveFilter('SKIPPED')}
          style={styles.chip}
        >
          Skipped ({counts.skipped})
        </Chip>
      </View>

      {/* Main Content Area: DataStatus wrapper */}
      <DataStatus label="Dose Logs" loading={isLoading} error={hasError} onRetry={handleRefresh}>
        {!target ? (
          <View style={styles.emptyContainer}>
            <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              {user ? 'No linked patient yet.' : 'Sign in to see dose history.'}
            </Text>
          </View>
        ) : filteredDoses.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              No doses match the selected filter.
            </Text>
          </View>
        ) : isDesktop ? (
          /* Desktop Responsive Table Layout */
          <Card mode="outlined" style={styles.tableCard}>
            <View style={[styles.tableHeader, { backgroundColor: theme.colors.surfaceVariant }]}>
              <Text variant="titleSmall" style={[styles.tableColDate, styles.boldText]}>
                Scheduled Time
              </Text>
              <Text variant="titleSmall" style={[styles.tableColMed, styles.boldText]}>
                Medicine & Dosage
              </Text>
              <Text variant="titleSmall" style={[styles.tableColStatus, styles.boldText]}>
                Dose Status
              </Text>
              <Text variant="titleSmall" style={[styles.tableColConfirmed, styles.boldText]}>
                Recorded At
              </Text>
            </View>
            <Divider />
            {filteredDoses.map((dose: DoseLog) => {
              const med = medicineMap[dose.medicineId];
              const medName = med?.name ?? dose.medicineId;
              const dosage = med?.dosage ?? '';
              const { date, time } = formatScheduledTime(dose.scheduledTime);
              const badgeColors = getStatusBadgeColors(dose.status, theme);

              return (
                <View
                  key={dose.id}
                  style={[styles.tableRow, { borderBottomColor: theme.colors.outlineVariant }]}
                >
                  <View style={styles.tableColDate}>
                    <Text variant="bodyMedium" style={styles.boldText}>
                      {time}
                    </Text>
                    <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                      {date}
                    </Text>
                  </View>

                  <View style={styles.tableColMed}>
                    <Text variant="bodyMedium" style={styles.boldText}>
                      {medName}
                    </Text>
                    {dosage ? (
                      <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                        {dosage}
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.tableColStatus}>
                    <View style={[styles.statusBadge, { backgroundColor: badgeColors.bg }]}>
                      <Text
                        variant="labelMedium"
                        style={[styles.boldText, { color: badgeColors.text }]}
                      >
                        {badgeColors.label}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.tableColConfirmed}>
                    {dose.status === 'TAKEN' && dose.takenAt ? (
                      <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                        {new Date(dose.takenAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </Text>
                    ) : (
                      <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                        —
                      </Text>
                    )}
                  </View>
                </View>
              );
            })}
          </Card>
        ) : (
          /* Mobile / WebView Responsive Card List */
          <View style={styles.mobileList}>
            {filteredDoses.map((dose: DoseLog) => {
              const med = medicineMap[dose.medicineId];
              const medName = med?.name ?? dose.medicineId;
              const dosage = med?.dosage ?? '';
              const { date, time } = formatScheduledTime(dose.scheduledTime);
              const badgeColors = getStatusBadgeColors(dose.status, theme);

              return (
                <Card key={dose.id} mode="outlined" style={styles.mobileCard}>
                  <Card.Content style={styles.cardContent}>
                    <View style={styles.cardHeaderRow}>
                      <View style={styles.medTitleContainer}>
                        <Text variant="titleMedium" style={styles.boldText}>
                          {medName}
                        </Text>
                        {dosage ? (
                          <Text
                            variant="bodySmall"
                            style={{ color: theme.colors.onSurfaceVariant }}
                          >
                            {dosage}
                          </Text>
                        ) : null}
                      </View>
                      <View style={[styles.statusBadge, { backgroundColor: badgeColors.bg }]}>
                        <Text
                          variant="labelMedium"
                          style={[styles.boldText, { color: badgeColors.text }]}
                        >
                          {badgeColors.label}
                        </Text>
                      </View>
                    </View>

                    <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                      Scheduled: {date} at {time}
                    </Text>

                    {dose.status === 'TAKEN' && dose.takenAt ? (
                      <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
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
        )}
      </DataStatus>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 16,
  },
  mobileContent: {
    width: '100%',
  },
  desktopContent: {
    maxWidth: 1000,
    width: '100%',
    alignSelf: 'center',
    paddingVertical: 24,
  },
  headerArea: {
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  boldText: {
    fontWeight: '700',
  },
  refreshButton: {
    borderRadius: 8,
  },
  disclaimerCard: {
    borderRadius: 8,
  },
  disclaimerContent: {
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  mobileSummary: {
    justifyContent: 'space-between',
  },
  desktopSummary: {
    justifyContent: 'flex-start',
  },
  summaryCard: {
    flex: 1,
    minWidth: 120,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  filtersContainer: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  chip: {
    borderRadius: 8,
  },
  emptyContainer: {
    paddingVertical: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tableCard: {
    borderRadius: 8,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  tableRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  tableColDate: {
    flex: 2,
  },
  tableColMed: {
    flex: 3,
  },
  tableColStatus: {
    flex: 2,
    alignItems: 'flex-start',
  },
  tableColConfirmed: {
    flex: 2,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  mobileList: {
    gap: 10,
  },
  mobileCard: {
    borderRadius: 8,
  },
  cardContent: {
    gap: 6,
    padding: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  medTitleContainer: {
    flex: 1,
  },
});
