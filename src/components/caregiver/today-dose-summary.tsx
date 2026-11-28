import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import type { DoseHistoryRange } from '@/services/doseService';
import type { DoseLog } from '@/types';

export type DoseSummaryCounts = {
  taken: number;
  notConfirmed: number;
  missed: number;
  skipped: number;
  total: number;
};

/**
 * Counts today's doses by status:
 * - TAKEN → Taken, SKIPPED → Skipped, PENDING → Not confirmed, MISSED → Missed.
 * PENDING is unconfirmed, not proof of a miss; MISSED is set by the backend after the
 * grace period.
 */
export function calculateTodayDoseCounts(doses: DoseLog[]): DoseSummaryCounts {
  let taken = 0;
  let notConfirmed = 0;
  let missed = 0;
  let skipped = 0;

  for (const dose of doses) {
    if (dose.status === 'TAKEN') {
      taken += 1;
    } else if (dose.status === 'SKIPPED') {
      skipped += 1;
    } else if (dose.status === 'MISSED') {
      missed += 1;
    } else {
      // PENDING is unconfirmed, not proof of a miss.
      notConfirmed += 1;
    }
  }

  return {
    taken,
    notConfirmed,
    missed,
    skipped,
    total: doses.length,
  };
}

/**
 * Helper that builds a DoseHistoryRange covering from 00:00:00.000 to 23:59:59.999
 * of the current local day, matching the contract in doseService and (patient)/index.tsx.
 */
export function getTodayDoseRange(): DoseHistoryRange {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  end.setMilliseconds(-1);
  return { from: start.toISOString(), to: end.toISOString() };
}

export type TodayDoseSummaryProps = {
  doses: DoseLog[];
};

/**
 * Reusable Caregiver component displaying today's dose summary counts:
 * - Taken
 * - Not confirmed
 * - Missed
 * - Skipped
 *
 * Uses React Native Paper MD3 theme colors with high contrast for elderly accessibility.
 */
export function TodayDoseSummary({ doses }: TodayDoseSummaryProps) {
  const theme = useTheme();
  const counts = calculateTodayDoseCounts(doses);

  if (doses.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          No doses scheduled today.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text variant="titleMedium" style={styles.subtitle}>
        {counts.total} {counts.total === 1 ? 'dose' : 'doses'} scheduled today
      </Text>
      <View style={styles.row}>
        {/* Taken count */}
        <View
          style={[styles.statCard, { backgroundColor: theme.colors.primaryContainer }]}
          accessibilityRole="text"
          accessibilityLabel={`Taken: ${counts.taken} doses`}
        >
          <Text
            variant="headlineMedium"
            style={[styles.countText, { color: theme.colors.onPrimaryContainer }]}
          >
            {counts.taken}
          </Text>
          <Text
            variant="labelLarge"
            style={[styles.labelText, { color: theme.colors.onPrimaryContainer }]}
          >
            Taken
          </Text>
        </View>

        {/* Not confirmed count */}
        <View
          style={[styles.statCard, { backgroundColor: theme.colors.surfaceVariant }]}
          accessibilityRole="text"
          accessibilityLabel={`Not confirmed: ${counts.notConfirmed} doses`}
        >
          <Text
            variant="headlineMedium"
            style={[styles.countText, { color: theme.colors.onSurfaceVariant }]}
          >
            {counts.notConfirmed}
          </Text>
          <Text
            variant="labelLarge"
            style={[styles.labelText, { color: theme.colors.onSurfaceVariant }]}
          >
            Not confirmed
          </Text>
        </View>

        {/* Missed count (set by the backend after the grace period) */}
        <View
          style={[styles.statCard, { backgroundColor: theme.colors.errorContainer }]}
          accessibilityRole="text"
          accessibilityLabel={`Missed: ${counts.missed} doses`}
        >
          <Text
            variant="headlineMedium"
            style={[styles.countText, { color: theme.colors.onErrorContainer }]}
          >
            {counts.missed}
          </Text>
          <Text
            variant="labelLarge"
            style={[styles.labelText, { color: theme.colors.onErrorContainer }]}
          >
            Missed
          </Text>
        </View>

        {/* Skipped count */}
        <View
          style={[styles.statCard, { backgroundColor: theme.colors.errorContainer }]}
          accessibilityRole="text"
          accessibilityLabel={`Skipped: ${counts.skipped} doses`}
        >
          <Text
            variant="headlineMedium"
            style={[styles.countText, { color: theme.colors.onErrorContainer }]}
          >
            {counts.skipped}
          </Text>
          <Text
            variant="labelLarge"
            style={[styles.labelText, { color: theme.colors.onErrorContainer }]}
          >
            Skipped
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  subtitle: {
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statCard: {
    // Two cards per line so large-text labels still fit on a narrow phone.
    flexGrow: 1,
    flexBasis: '45%',
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 88,
  },
  countText: {
    fontWeight: '700',
    textAlign: 'center',
  },
  labelText: {
    textAlign: 'center',
    marginTop: 4,
    fontWeight: '600',
  },
  emptyContainer: {
    paddingVertical: 8,
  },
});
