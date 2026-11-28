import { Calendar, RefreshCw, Settings } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import { BrandMark } from './brand-mark';
import { DECORATIVE_A11Y_PROPS, getDashboardPalette } from './welcome-theme';

type GreetingCardProps = {
  dateLabel: string;
  greeting: string;
  patientName: string | null;
  refreshing: boolean;
  onRefresh: () => void;
  onOpenSettings: () => void;
};

/**
 * Dashboard header with MediSaathi branding, refresh & settings actions,
 * local date, and dynamic time-of-day greeting.
 */
export function GreetingCard({
  dateLabel,
  greeting,
  patientName,
  refreshing,
  onRefresh,
  onOpenSettings,
}: GreetingCardProps) {
  const theme = useTheme();
  const palette = getDashboardPalette(theme);
  const greetingText = patientName ? `${greeting}, ${patientName}` : greeting;

  return (
    <View style={styles.wrapper}>
      <View style={styles.topBar}>
        <View style={styles.brandWrap}>
          <BrandMark />
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={onRefresh}
            disabled={refreshing}
            android_ripple={{ color: palette.cardPressedBackground }}
            style={({ pressed }) => [
              styles.iconButton,
              {
                backgroundColor: pressed ? palette.cardPressedBackground : palette.cardBackground,
                borderColor: palette.cardBorder,
                opacity: refreshing ? 0.6 : 1,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={refreshing ? 'Refreshing dashboard' : 'Refresh dashboard'}
            accessibilityState={{ disabled: refreshing, busy: refreshing }}
          >
            <RefreshCw
              size={22}
              color={palette.iconColor}
              strokeWidth={2.1}
              {...DECORATIVE_A11Y_PROPS}
            />
          </Pressable>

          <Pressable
            onPress={onOpenSettings}
            android_ripple={{ color: palette.cardPressedBackground }}
            style={({ pressed }) => [
              styles.iconButton,
              {
                backgroundColor: pressed ? palette.cardPressedBackground : palette.cardBackground,
                borderColor: palette.cardBorder,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Open settings"
          >
            <Settings
              size={22}
              color={palette.iconColor}
              strokeWidth={2.1}
              {...DECORATIVE_A11Y_PROPS}
            />
          </Pressable>
        </View>
      </View>

      <View
        style={[
          styles.greetingCard,
          {
            backgroundColor: palette.cardBackground,
            borderColor: palette.cardBorder,
          },
        ]}
      >
        <View style={styles.dateRow}>
          <Calendar
            size={16}
            color={palette.iconColor}
            strokeWidth={2}
            {...DECORATIVE_A11Y_PROPS}
          />
          <Text variant="labelLarge" style={[styles.dateText, { color: palette.iconColor }]}>
            {dateLabel}
          </Text>
        </View>

        <Text
          variant="headlineMedium"
          accessibilityRole="header"
          style={[styles.greetingHeading, { color: palette.heading }]}
        >
          {greetingText}
        </Text>

        <Text variant="bodyLarge" style={{ color: palette.body }}>
          {"Let's stay on track with your medicines."}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 16,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  brandWrap: {
    flexShrink: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconButton: {
    minWidth: 56,
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greetingCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    gap: 8,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateText: {
    fontWeight: '600',
    flexShrink: 1,
  },
  greetingHeading: {
    fontWeight: '700',
    letterSpacing: -0.3,
  },
});
