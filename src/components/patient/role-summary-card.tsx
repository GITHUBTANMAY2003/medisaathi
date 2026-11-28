import { HeartHandshake, UserRound } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import type { UserRole } from '@/types';

import { DECORATIVE_A11Y_PROPS, getWelcomePalette } from './welcome-theme';

type RoleSummaryCardProps = {
  role: UserRole;
};

const ROLE_SUMMARY_COPY: Record<
  UserRole,
  { title: string; description: string; Icon: typeof UserRound }
> = {
  patient: {
    title: 'Patient profile',
    description: 'Managing my own medicines',
    Icon: UserRound,
  },
  caregiver: {
    title: 'Caregiver profile',
    description: 'Helping a loved one manage their medicines',
    Icon: HeartHandshake,
  },
};

/** Displays a read-only summary card for the selected onboarding role. */
export function RoleSummaryCard({ role }: RoleSummaryCardProps) {
  const theme = useTheme();
  const palette = getWelcomePalette(theme);
  const { title, description, Icon } = ROLE_SUMMARY_COPY[role];

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: palette.cardBackground,
          borderColor: palette.cardBorder,
        },
      ]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={`Selected role: ${title}. ${description}`}
    >
      <View
        style={[styles.iconWrap, { backgroundColor: palette.iconBadgeBg }]}
        {...DECORATIVE_A11Y_PROPS}
      >
        <Icon size={24} color={palette.iconColor} strokeWidth={2} />
      </View>

      <View style={styles.textGroup}>
        <Text variant="titleMedium" style={[styles.title, { color: palette.heading }]}>
          {title}
        </Text>
        <Text variant="bodyMedium" style={{ color: palette.body }}>
          {description}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  textGroup: {
    flex: 1,
    flexShrink: 1,
    gap: 2,
  },
  title: {
    fontWeight: '700',
  },
});
