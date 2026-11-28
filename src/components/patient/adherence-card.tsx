import { CircleCheck, CircleMinus, CircleX, Clock } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import type { TodayProgressSummary } from './dashboard-utils';
import { DECORATIVE_A11Y_PROPS, getDashboardPalette } from './welcome-theme';

type AdherenceCardProps = {
  progress: TodayProgressSummary;
};

/**
 * Displays today's dose completion progress and status breakdown using
 * both icons and readable counts.
 */
export function AdherenceCard({ progress }: AdherenceCardProps) {
  const theme = useTheme();
  const palette = getDashboardPalette(theme);
  const { total, taken, pending, missed, skipped, completionRatio } = progress;
  const fillPercent = `${Math.round(completionRatio * 100)}%` as const;
  const summaryLine = total > 0 ? `${taken} of ${total} taken` : 'No doses scheduled today';

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: palette.cardBackground,
          borderColor: palette.cardBorder,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <Text
          variant="titleLarge"
          accessibilityRole="header"
          style={[styles.title, { color: palette.heading }]}
        >
          {"Today's progress"}
        </Text>
        <Text variant="titleMedium" style={[styles.countText, { color: palette.iconColor }]}>
          {summaryLine}
        </Text>
      </View>

      <View
        style={[styles.track, { backgroundColor: palette.progressTrack }]}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`Today's progress: ${summaryLine}`}
        accessibilityValue={{
          min: 0,
          max: Math.max(total, 1),
          now: taken,
          text: summaryLine,
        }}
      >
        <View
          style={[
            styles.fill,
            {
              width: total > 0 ? fillPercent : '0%',
              backgroundColor: palette.progressFill,
            },
          ]}
        />
      </View>

      {total > 0 ? (
        <View style={styles.statsGrid}>
          <View
            style={[
              styles.statChip,
              {
                backgroundColor: palette.statusTaken.background,
                borderColor: palette.statusTaken.border,
              },
            ]}
          >
            <CircleCheck
              size={18}
              color={palette.statusTaken.foreground}
              strokeWidth={2.1}
              {...DECORATIVE_A11Y_PROPS}
            />
            <Text
              variant="bodyMedium"
              style={[styles.statText, { color: palette.statusTaken.foreground }]}
            >
              {taken} Taken
            </Text>
          </View>

          <View
            style={[
              styles.statChip,
              {
                backgroundColor: palette.statusPending.background,
                borderColor: palette.statusPending.border,
              },
            ]}
          >
            <Clock
              size={18}
              color={palette.statusPending.foreground}
              strokeWidth={2.1}
              {...DECORATIVE_A11Y_PROPS}
            />
            <Text
              variant="bodyMedium"
              style={[styles.statText, { color: palette.statusPending.foreground }]}
            >
              {pending} Pending
            </Text>
          </View>

          {missed > 0 ? (
            <View
              style={[
                styles.statChip,
                {
                  backgroundColor: palette.statusMissed.background,
                  borderColor: palette.statusMissed.border,
                },
              ]}
            >
              <CircleX
                size={18}
                color={palette.statusMissed.foreground}
                strokeWidth={2.1}
                {...DECORATIVE_A11Y_PROPS}
              />
              <Text
                variant="bodyMedium"
                style={[styles.statText, { color: palette.statusMissed.foreground }]}
              >
                {missed} Missed
              </Text>
            </View>
          ) : null}

          {skipped > 0 ? (
            <View
              style={[
                styles.statChip,
                {
                  backgroundColor: palette.statusSkipped.background,
                  borderColor: palette.statusSkipped.border,
                },
              ]}
            >
              <CircleMinus
                size={18}
                color={palette.statusSkipped.foreground}
                strokeWidth={2.1}
                {...DECORATIVE_A11Y_PROPS}
              />
              <Text
                variant="bodyMedium"
                style={[styles.statText, { color: palette.statusSkipped.foreground }]}
              >
                {skipped} Skipped
              </Text>
            </View>
          ) : null}
        </View>
      ) : (
        <Text variant="bodyMedium" style={{ color: palette.muted }}>
          Scheduled doses for today will appear here once medicines with daily timings are added.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  title: {
    fontWeight: '700',
  },
  countText: {
    fontWeight: '700',
  },
  track: {
    height: 12,
    borderRadius: 999,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  statText: {
    fontWeight: '600',
  },
});
