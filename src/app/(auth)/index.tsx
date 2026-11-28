import { router } from 'expo-router';
import { ArrowRight, Pill, Sparkles, Users } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/patient/brand-mark';
import { FeatureHighlightItem } from '@/components/patient/feature-highlight-item';
import { WelcomeHero } from '@/components/patient/welcome-hero';
import { getWelcomePalette } from '@/components/patient/welcome-theme';

const FEATURE_HIGHLIGHTS = [
  { icon: Pill, title: 'Helpful medicine reminders' },
  { icon: Users, title: 'Stay connected with caregivers' },
  { icon: Sparkles, title: 'Your personal AI companion' },
] as const;

export default function WelcomeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const palette = getWelcomePalette(theme);

  // Scale the CTA label proportionally when the app's large-text setting is active.
  const textScale = theme.fonts.bodyLarge.fontSize / 16;
  const ctaFontSize = Math.round(19 * textScale);
  const ctaLineHeight = Math.round(26 * textScale);

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: palette.background }]}
      contentContainerStyle={[
        styles.scrollContent,
        {
          paddingTop: 20,
          paddingBottom: Math.max(insets.bottom, 24),
          paddingLeft: Math.max(insets.left, 20),
          paddingRight: Math.max(insets.right, 20),
        },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.innerContainer}>
        <View style={styles.topSection}>
          <BrandMark />

          <WelcomeHero />

          <View style={styles.copySection}>
            <Text
              variant="headlineMedium"
              accessibilityRole="header"
              style={[styles.headline, { color: palette.heading }]}
            >
              {'Your health.\nOur companionship.'}
            </Text>
            <Text variant="bodyLarge" style={{ color: palette.body }}>
              A simpler way to manage medicines and stay connected with your loved ones.
            </Text>
          </View>

          <View style={styles.featuresList}>
            {FEATURE_HIGHLIGHTS.map((item) => (
              <FeatureHighlightItem key={item.title} icon={item.icon} title={item.title} />
            ))}
          </View>
        </View>

        <View style={styles.bottomSection}>
          <Button
            mode="contained"
            onPress={() => router.push('/role')}
            buttonColor={palette.ctaBackground}
            textColor={palette.ctaText}
            style={styles.ctaButton}
            contentStyle={styles.ctaContent}
            labelStyle={[styles.ctaLabel, { fontSize: ctaFontSize, lineHeight: ctaLineHeight }]}
            icon={({ size, color }) => (
              <ArrowRight size={Math.max(size, 22)} color={color} strokeWidth={2.2} />
            )}
            accessibilityLabel="Get Started"
            accessibilityHint="Continue to select whether you are a patient or caregiver"
          >
            Get Started
          </Button>

          <Text variant="bodyMedium" style={[styles.footer, { color: palette.muted }]}>
            Designed with care. Built for simplicity.
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  innerContainer: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    justifyContent: 'space-between',
    gap: 28,
  },
  topSection: {
    gap: 20,
  },
  copySection: {
    gap: 10,
  },
  headline: {
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  featuresList: {
    gap: 12,
  },
  bottomSection: {
    gap: 14,
  },
  ctaButton: {
    borderRadius: 16,
  },
  ctaContent: {
    minHeight: 58,
    flexDirection: 'row-reverse',
    paddingHorizontal: 16,
  },
  ctaLabel: {
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  footer: {
    textAlign: 'center',
  },
});
