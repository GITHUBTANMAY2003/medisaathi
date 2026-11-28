import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import { DECORATIVE_A11Y_PROPS, getWelcomePalette } from './welcome-theme';

type FeatureHighlightItemProps = {
  icon: LucideIcon;
  title: string;
};

/**
 * Accessible feature highlight card with an icon badge and large-text-safe label.
 */
export function FeatureHighlightItem({ icon: Icon, title }: FeatureHighlightItemProps) {
  const theme = useTheme();
  const palette = getWelcomePalette(theme);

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
      accessibilityLabel={title}
    >
      <View
        style={[styles.iconWrap, { backgroundColor: palette.iconBadgeBg }]}
        {...DECORATIVE_A11Y_PROPS}
      >
        <Icon size={22} color={palette.iconColor} strokeWidth={2.1} />
      </View>
      <Text variant="titleMedium" style={[styles.label, { color: palette.heading }]}>
        {title}
      </Text>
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
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  label: {
    flex: 1,
    flexShrink: 1,
    fontWeight: '600',
  },
});
