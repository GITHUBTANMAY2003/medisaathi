import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import { DECORATIVE_A11Y_PROPS, getWelcomePalette } from './welcome-theme';

type OnboardingStepIndicatorProps = {
  step: number;
  total: number;
};

/** Segmented progress indicator showing the current onboarding step. */
export function OnboardingStepIndicator({ step, total }: OnboardingStepIndicatorProps) {
  const theme = useTheme();
  const palette = getWelcomePalette(theme);
  const label = `Step ${step} of ${total}`;

  return (
    <View style={styles.container} accessible accessibilityRole="text" accessibilityLabel={label}>
      <Text variant="labelLarge" style={[styles.label, { color: palette.iconColor }]}>
        {label}
      </Text>
      <View style={styles.trackRow} {...DECORATIVE_A11Y_PROPS}>
        {Array.from({ length: total }, (_, index) => {
          const active = index < step;
          return (
            <View
              key={index}
              style={[
                styles.segment,
                {
                  backgroundColor: active ? palette.progressFill : palette.progressTrack,
                },
              ]}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  label: {
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  trackRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segment: {
    flex: 1,
    height: 6,
    borderRadius: 999,
  },
});
