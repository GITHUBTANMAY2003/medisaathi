import {
  CircleCheck,
  CircleMinus,
  CircleX,
  Clock,
  Pill,
  type LucideIcon,
} from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';

import { formatLocalTime, type TodayDoseItem } from './dashboard-utils';
import {
  DECORATIVE_A11Y_PROPS,
  getDashboardPalette,
  type DashboardPalette,
  type StatusColorSet,
} from './welcome-theme';

type TodayDoseCardProps = {
  items: readonly TodayDoseItem[];
  hasMedicines: boolean;
  onManageMedicines: () => void;
};

type StatusDisplay = {
  label: string;
  helper?: string;
  Icon: LucideIcon;
  colors: StatusColorSet;
};

function getStatusDisplay(item: TodayDoseItem, palette: DashboardPalette): StatusDisplay {
  switch (item.status) {
    case 'TAKEN':
      return { label: 'Taken', Icon: CircleCheck, colors: palette.statusTaken };
    case 'MISSED':
      return { label: 'Missed', Icon: CircleX, colors: palette.statusMissed };
    case 'SKIPPED':
      return { label: 'Skipped', Icon: CircleMinus, colors: palette.statusSkipped };
    case 'PENDING':
      if (item.isPastUnconfirmed) {
        return {
          label: 'Not confirmed',
          helper: 'Time passed · not confirmed yet',
          Icon: Clock,
          colors: palette.statusUnconfirmed,
        };
      }
      return { label: 'Pending', Icon: Clock, colors: palette.statusPending };
  }
}

/**
 * Displays today's chronological medicine schedule with icon+text status badges
 * and clear empty states when no medicines or doses are scheduled.
 */
export function TodayDoseCard({ items, hasMedicines, onManageMedicines }: TodayDoseCardProps) {
  const theme = useTheme();
  const palette = getDashboardPalette(theme);
  const textScale = theme.fonts.bodyLarge.fontSize / 16;
  const buttonFontSize = Math.round(17 * textScale);
  const buttonLineHeight = Math.round(24 * textScale);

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
          {"Today's schedule"}
        </Text>
      </View>

      {!hasMedicines && items.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text variant="titleMedium" style={[styles.emptyTitle, { color: palette.heading }]}>
            No medicines added yet
          </Text>
          <Text variant="bodyLarge" style={{ color: palette.body }}>
            Add your prescribed medicines so MediSaathi can show your daily schedule here.
          </Text>
          <Button
            mode="contained"
            onPress={onManageMedicines}
            buttonColor={palette.ctaBackground}
            textColor={palette.ctaText}
            style={styles.emptyButton}
            contentStyle={styles.emptyButtonContent}
            labelStyle={[
              styles.emptyButtonLabel,
              { fontSize: buttonFontSize, lineHeight: buttonLineHeight },
            ]}
          >
            Add Medicine
          </Button>
        </View>
      ) : items.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text variant="titleMedium" style={[styles.emptyTitle, { color: palette.heading }]}>
            No scheduled doses today
          </Text>
          <Text variant="bodyLarge" style={{ color: palette.body }}>
            No doses are scheduled for today from your active medicines.
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {items.map((item) => {
            const status = getStatusDisplay(item, palette);
            const timeLabel = formatLocalTime(item.scheduledTime);
            const StatusIcon = status.Icon;

            return (
              <View
                key={item.key}
                style={[
                  styles.doseRow,
                  {
                    borderColor: palette.cardBorder,
                    backgroundColor: palette.background,
                  },
                ]}
                accessible
                accessibilityLabel={`${item.medicineName}${item.dosage ? `, ${item.dosage}` : ''}, scheduled at ${timeLabel}, status ${status.label}${status.helper ? `, ${status.helper}` : ''}`}
              >
                <View style={styles.rowTop}>
                  <View
                    style={[styles.medicineIconWrap, { backgroundColor: palette.iconBadgeBg }]}
                    {...DECORATIVE_A11Y_PROPS}
                  >
                    <Pill size={20} color={palette.iconColor} strokeWidth={2.1} />
                  </View>

                  <View style={styles.medicineDetails}>
                    <Text
                      variant="titleMedium"
                      style={[styles.medicineName, { color: palette.heading }]}
                    >
                      {item.medicineName}
                    </Text>
                    <Text variant="bodyMedium" style={{ color: palette.body }}>
                      {item.dosage ? `${timeLabel} · ${item.dosage}` : timeLabel}
                    </Text>
                  </View>
                </View>

                <View style={styles.statusRow}>
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: status.colors.background,
                        borderColor: status.colors.border,
                      },
                    ]}
                  >
                    <StatusIcon
                      size={16}
                      color={status.colors.foreground}
                      strokeWidth={2.2}
                      {...DECORATIVE_A11Y_PROPS}
                    />
                    <Text
                      variant="labelLarge"
                      style={[styles.statusLabel, { color: status.colors.foreground }]}
                    >
                      {status.label}
                    </Text>
                  </View>

                  {status.helper ? (
                    <Text variant="bodyMedium" style={{ color: palette.muted, flexShrink: 1 }}>
                      {status.helper}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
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
  },
  title: {
    fontWeight: '700',
  },
  emptyBox: {
    gap: 10,
  },
  emptyTitle: {
    fontWeight: '700',
  },
  emptyButton: {
    borderRadius: 14,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  emptyButtonContent: {
    minHeight: 56,
    paddingHorizontal: 16,
  },
  emptyButtonLabel: {
    fontWeight: '700',
  },
  list: {
    gap: 12,
  },
  doseRow: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  medicineIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  medicineDetails: {
    flex: 1,
    flexShrink: 1,
    gap: 2,
  },
  medicineName: {
    fontWeight: '700',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusLabel: {
    fontWeight: '700',
  },
});
