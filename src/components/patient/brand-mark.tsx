import { HeartPulse } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import { BRAND_COLORS, DECORATIVE_A11Y_PROPS, getWelcomePalette } from './welcome-theme';

type BrandMarkProps = {
  subtitle?: string;
};

/** Clean healthcare brand header displaying the MediSaathi mark and wordmark. */
export function BrandMark({ subtitle }: BrandMarkProps) {
  const theme = useTheme();
  const palette = getWelcomePalette(theme);

  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="text"
      accessibilityLabel={subtitle ? `MediSaathi, ${subtitle}` : 'MediSaathi'}
    >
      <View style={styles.badge} {...DECORATIVE_A11Y_PROPS}>
        <HeartPulse size={24} color="#FFFFFF" strokeWidth={2.2} />
      </View>
      <View style={styles.textGroup}>
        <Text
          variant="headlineSmall"
          style={[styles.wordmark, { color: palette.heading }]}
          numberOfLines={1}
        >
          MediSaathi
        </Text>
        {subtitle ? (
          <Text variant="bodyMedium" style={{ color: palette.muted }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  badge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: BRAND_COLORS.primaryTeal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textGroup: {
    flexShrink: 1,
  },
  wordmark: {
    fontWeight: '700',
    letterSpacing: -0.3,
  },
});
