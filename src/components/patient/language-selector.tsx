import { StyleSheet, View } from 'react-native';
import { RadioButton, Surface, Text, TouchableRipple, useTheme } from 'react-native-paper';

import { BRAND_COLORS, DECORATIVE_A11Y_PROPS, getWelcomePalette } from './welcome-theme';

export type LanguageOption = {
  code: string;
  label: string;
};

export const PROFILE_LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi — हिन्दी' },
  { code: 'bn', label: 'Bengali — বাংলা' },
  { code: 'ta', label: 'Tamil — தமிழ்' },
  { code: 'te', label: 'Telugu — తెలుగు' },
  { code: 'mr', label: 'Marathi — मराठी' },
] as const;

type LanguageSelectorProps = {
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
};

/**
 * Accessible preference selector built with React Native Paper components.
 */
export function LanguageSelector({ value, onChange, disabled = false }: LanguageSelectorProps) {
  const theme = useTheme();
  const palette = getWelcomePalette(theme);

  return (
    <View
      style={styles.grid}
      accessibilityRole="radiogroup"
      accessibilityLabel="Preferred language"
    >
      {PROFILE_LANGUAGE_OPTIONS.map((option) => {
        const selected = value === option.code;
        return (
          <Surface
            key={option.code}
            elevation={0}
            style={[
              styles.optionSurface,
              {
                backgroundColor: selected ? palette.iconBadgeBg : palette.cardBackground,
                borderColor: selected ? BRAND_COLORS.primaryTeal : palette.cardBorder,
              },
            ]}
          >
            <TouchableRipple
              onPress={() => onChange(option.code)}
              disabled={disabled}
              rippleColor={palette.cardPressedBackground}
              style={styles.optionRipple}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled }}
              accessibilityLabel={option.label}
            >
              <View style={styles.optionRow}>
                <View style={styles.radioWrap} {...DECORATIVE_A11Y_PROPS}>
                  <RadioButton
                    value={option.code}
                    status={selected ? 'checked' : 'unchecked'}
                    onPress={() => onChange(option.code)}
                    disabled={disabled}
                    color={palette.iconColor}
                    uncheckedColor={palette.muted}
                  />
                </View>
                <Text
                  variant="bodyLarge"
                  style={[
                    styles.optionLabel,
                    { color: palette.heading, fontWeight: selected ? '700' : '500' },
                  ]}
                >
                  {option.label}
                </Text>
              </View>
            </TouchableRipple>
          </Surface>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  optionSurface: {
    flexGrow: 1,
    flexBasis: '47%',
    minWidth: 148,
    minHeight: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  optionRipple: {
    flex: 1,
    minHeight: 56,
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  radioWrap: {
    marginLeft: -4,
    flexShrink: 0,
  },
  optionLabel: {
    flex: 1,
    flexShrink: 1,
  },
});
