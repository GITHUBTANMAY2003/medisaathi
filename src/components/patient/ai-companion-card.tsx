import { ArrowRight, Sparkles } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';

import { DECORATIVE_A11Y_PROPS, getDashboardPalette } from './welcome-theme';

type AiCompanionCardProps = {
  onOpenAssistant: () => void;
};

/** Entry card navigating to the MediSaathi AI assistant. */
export function AiCompanionCard({ onOpenAssistant }: AiCompanionCardProps) {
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
        <View
          style={[styles.iconWrap, { backgroundColor: palette.iconBadgeBg }]}
          {...DECORATIVE_A11Y_PROPS}
        >
          <Sparkles size={24} color={palette.iconColor} strokeWidth={2.1} />
        </View>
        <View style={styles.textGroup}>
          <Text
            variant="titleLarge"
            accessibilityRole="header"
            style={[styles.title, { color: palette.heading }]}
          >
            Your AI companion
          </Text>
          <Text variant="bodyLarge" style={{ color: palette.body }}>
            Need help organizing your medicine schedule?
          </Text>
        </View>
      </View>

      <Button
        mode="contained"
        onPress={onOpenAssistant}
        buttonColor={palette.ctaBackground}
        textColor={palette.ctaText}
        style={styles.button}
        contentStyle={styles.buttonContent}
        labelStyle={[
          styles.buttonLabel,
          { fontSize: buttonFontSize, lineHeight: buttonLineHeight },
        ]}
        icon={({ size, color }) => (
          <ArrowRight size={Math.max(size, 20)} color={color} strokeWidth={2.2} />
        )}
        accessibilityLabel="Ask MediSaathi"
      >
        Ask MediSaathi
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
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
    gap: 4,
  },
  title: {
    fontWeight: '700',
  },
  button: {
    borderRadius: 14,
  },
  buttonContent: {
    minHeight: 56,
    flexDirection: 'row-reverse',
    paddingHorizontal: 14,
  },
  buttonLabel: {
    fontWeight: '700',
  },
});
