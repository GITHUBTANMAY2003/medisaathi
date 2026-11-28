import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import type { UserRole } from '@/types';

import { BRAND_COLORS, DECORATIVE_A11Y_PROPS, getWelcomePalette } from './welcome-theme';

type RoleSelectionCardProps = {
  role: UserRole;
  title: string;
  description: string;
  icon: LucideIcon;
  onSelect: (role: UserRole) => void;
};

/**
 * Large, accessible onboarding role card that navigates when pressed.
 */
export function RoleSelectionCard({
  role,
  title,
  description,
  icon: Icon,
  onSelect,
}: RoleSelectionCardProps) {
  const theme = useTheme();
  const palette = getWelcomePalette(theme);

  return (
    <Pressable
      onPress={() => onSelect(role)}
      android_ripple={{ color: palette.cardPressedBackground }}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: pressed ? palette.cardPressedBackground : palette.cardBackground,
          borderColor: pressed ? BRAND_COLORS.primaryTeal : palette.cardBorder,
        },
      ]}
      accessible
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${description}`}
      accessibilityHint={`Select ${title} and continue to profile setup`}
    >
      <View
        style={[styles.iconWrap, { backgroundColor: palette.iconBadgeBg }]}
        {...DECORATIVE_A11Y_PROPS}
      >
        <Icon size={26} color={palette.iconColor} strokeWidth={2} />
      </View>

      <View style={styles.textColumn}>
        <Text variant="titleLarge" style={[styles.title, { color: palette.heading }]}>
          {title}
        </Text>
        <Text variant="bodyLarge" style={[styles.description, { color: palette.body }]}>
          {description}
        </Text>
      </View>

      <View style={styles.chevronWrap} {...DECORATIVE_A11Y_PROPS}>
        <ChevronRight size={24} color={palette.iconColor} strokeWidth={2.2} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 18,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  textColumn: {
    flex: 1,
    flexShrink: 1,
    gap: 4,
  },
  title: {
    fontWeight: '700',
  },
  description: {
    flexShrink: 1,
  },
  chevronWrap: {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
