import { router } from 'expo-router';
import { HeartHandshake, UserRound } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/patient/brand-mark';
import { OnboardingStepIndicator } from '@/components/patient/onboarding-step-indicator';
import { RoleSelectionCard } from '@/components/patient/role-selection-card';
import { getWelcomePalette } from '@/components/patient/welcome-theme';
import type { UserRole } from '@/types';

const ROLE_OPTIONS = [
  {
    role: 'patient',
    title: 'I am a Patient',
    description: 'Manage my medicines, daily schedule and reminders.',
    icon: UserRound,
  },
  {
    role: 'caregiver',
    title: 'I am a Caregiver',
    description: 'Help my loved ones manage their medicines and monitor their progress.',
    icon: HeartHandshake,
  },
] as const;

export default function RoleScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const palette = getWelcomePalette(theme);

  const handleSelectRole = (role: UserRole) => {
    router.push({ pathname: '/profile', params: { role } });
  };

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
        <BrandMark />

        <OnboardingStepIndicator step={1} total={2} />

        <View style={styles.headerSection}>
          <Text
            variant="headlineMedium"
            accessibilityRole="header"
            style={[styles.heading, { color: palette.heading }]}
          >
            How will you use MediSaathi?
          </Text>
          <Text variant="bodyLarge" style={{ color: palette.body }}>
            Choose the option that best describes you.
          </Text>
        </View>

        <View style={styles.cardsList}>
          {ROLE_OPTIONS.map((option) => (
            <RoleSelectionCard
              key={option.role}
              role={option.role}
              title={option.title}
              description={option.description}
              icon={option.icon}
              onSelect={handleSelectRole}
            />
          ))}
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
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    gap: 22,
  },
  headerSection: {
    gap: 8,
  },
  heading: {
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  cardsList: {
    gap: 16,
    marginTop: 4,
  },
});
