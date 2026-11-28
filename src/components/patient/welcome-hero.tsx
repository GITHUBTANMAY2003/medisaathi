import { HeartHandshake, HeartPulse, Pill } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTheme } from 'react-native-paper';
import Svg, { Circle, Path } from 'react-native-svg';

import { BRAND_COLORS, DECORATIVE_A11Y_PROPS, getWelcomePalette } from './welcome-theme';

/**
 * Healthcare-themed vector illustration combining medicine, heart health, and
 * family companionship elements without external image dependencies.
 */
export function WelcomeHero() {
  const theme = useTheme();
  const palette = getWelcomePalette(theme);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: palette.heroBackground,
          borderColor: palette.cardBorder,
        },
      ]}
      accessible
      accessibilityRole="image"
      accessibilityLabel="MediSaathi healthcare illustration featuring medicine reminders, heart care, and caregiver connection"
    >
      <View style={StyleSheet.absoluteFill} {...DECORATIVE_A11Y_PROPS}>
        <Svg width="100%" height="100%" viewBox="0 0 360 168" preserveAspectRatio="xMidYMid slice">
          <Circle cx="52" cy="34" r="54" fill={palette.heroWavePrimary} opacity={0.85} />
          <Circle cx="312" cy="138" r="64" fill={palette.heroWavePrimary} opacity={0.85} />
          <Path
            d="M 0 132 Q 95 104 180 124 T 360 116 L 360 168 L 0 168 Z"
            fill={palette.heroWaveSecondary}
            opacity={0.7}
          />
          <Path
            d="M 78 86 Q 180 28 282 86"
            fill="none"
            stroke={palette.heroArc}
            strokeWidth={2}
            strokeDasharray="5 6"
            strokeLinecap="round"
            opacity={0.55}
          />
          <Path
            d="M 28 142 L 122 142 L 134 128 L 146 152 L 158 134 L 168 142 L 332 142"
            fill="none"
            stroke={palette.heroArc}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.45}
          />
        </Svg>
      </View>

      <View style={styles.emblemsRow} {...DECORATIVE_A11Y_PROPS}>
        <View
          style={[
            styles.sideBadge,
            {
              backgroundColor: palette.floatingBadgeBg,
              borderColor: palette.floatingBadgeBorder,
            },
          ]}
        >
          <Pill size={26} color={palette.iconColor} strokeWidth={2} />
        </View>

        <View
          style={[
            styles.centerOuterRing,
            {
              backgroundColor: palette.floatingBadgeBg,
              borderColor: palette.floatingBadgeBorder,
            },
          ]}
        >
          <View style={styles.centerInnerCircle}>
            <HeartPulse size={36} color="#FFFFFF" strokeWidth={2.2} />
          </View>
        </View>

        <View
          style={[
            styles.sideBadge,
            {
              backgroundColor: palette.floatingBadgeBg,
              borderColor: palette.floatingBadgeBorder,
            },
          ]}
        >
          <HeartHandshake size={26} color={palette.iconColor} strokeWidth={2} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 168,
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  emblemsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    paddingHorizontal: 16,
  },
  sideBadge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerOuterRing: {
    width: 84,
    height: 84,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerInnerCircle: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: BRAND_COLORS.primaryTeal,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
