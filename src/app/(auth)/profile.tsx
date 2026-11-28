import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check, CircleAlert, ShieldCheck } from 'lucide-react-native';
import { useRef, useState, type ComponentRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput as NativeTextInput,
  View,
} from 'react-native';
import { Button, HelperText, Text, TextInput, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/patient/brand-mark';
import { LanguageSelector } from '@/components/patient/language-selector';
import { OnboardingStepIndicator } from '@/components/patient/onboarding-step-indicator';
import { RoleSummaryCard } from '@/components/patient/role-summary-card';
import {
  BRAND_COLORS,
  DECORATIVE_A11Y_PROPS,
  getWelcomePalette,
} from '@/components/patient/welcome-theme';
import { useAuth } from '@/context/AuthContext';
import { createUserProfile } from '@/services/userService';
import type { UserProfile, UserRole } from '@/types';

const MIN_AGE = 1;
const MAX_AGE = 120;

function parseRoleParam(param: string | string[] | undefined): UserRole | null {
  const raw = Array.isArray(param) ? param[0] : param;
  if (raw === 'patient' || raw === 'caregiver') {
    return raw;
  }
  return null;
}

function validateName(value: string): { trimmed: string; error: string | null } {
  const trimmed = value.trim();
  if (!trimmed) {
    return { trimmed, error: 'Please enter your full name.' };
  }
  return { trimmed, error: null };
}

function validateAge(value: string): { parsedAge: number | undefined; error: string | null } {
  const trimmed = value.trim();
  if (!trimmed) {
    return { parsedAge: undefined, error: null };
  }
  if (!/^\d+$/.test(trimmed)) {
    return { parsedAge: undefined, error: 'Enter a whole number between 1 and 120.' };
  }
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < MIN_AGE || parsed > MAX_AGE) {
    return { parsedAge: undefined, error: 'Age must be between 1 and 120.' };
  }
  return { parsedAge: parsed, error: null };
}

export default function ProfileScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const palette = getWelcomePalette(theme);
  const { login } = useAuth();
  const params = useLocalSearchParams<{ role?: string | string[] }>();
  const role = parseRoleParam(params.role);

  const ageInputRef = useRef<ComponentRef<typeof NativeTextInput>>(null);
  const isSubmittingRef = useRef(false);

  const [fullName, setFullName] = useState('');
  const [ageInput, setAgeInput] = useState('');
  const [language, setLanguage] = useState('en');
  const [nameError, setNameError] = useState<string | null>(null);
  const [ageError, setAgeError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Scale custom sizing proportionally with the Paper theme's large-text setting.
  const textScale = theme.fonts.bodyLarge.fontSize / 16;
  const inputFontSize = Math.round(17 * textScale);
  const helperFontSize = Math.round(15 * textScale);
  const ctaFontSize = Math.round(19 * textScale);
  const ctaLineHeight = Math.round(26 * textScale);

  const handleNameChange = (text: string) => {
    setFullName(text);
    if (nameError && text.trim()) {
      setNameError(null);
    }
    if (submitError) {
      setSubmitError(null);
    }
  };

  const handleAgeChange = (text: string) => {
    setAgeInput(text);
    if (ageError) {
      const check = validateAge(text);
      if (!check.error) {
        setAgeError(null);
      }
    }
    if (submitError) {
      setSubmitError(null);
    }
  };

  const handleCompleteSetup = async () => {
    if (!role || isSubmittingRef.current || submitting) {
      return;
    }

    const nameResult = validateName(fullName);
    const ageResult = validateAge(ageInput);

    setNameError(nameResult.error);
    setAgeError(ageResult.error);
    setSubmitError(null);

    if (nameResult.error || ageResult.error) {
      return;
    }

    isSubmittingRef.current = true;
    setSubmitting(true);

    const profilePayload: Omit<UserProfile, 'id'> = {
      name: nameResult.trimmed,
      role,
      language,
      ...(ageResult.parsedAge !== undefined ? { age: ageResult.parsedAge } : {}),
    };

    try {
      await createUserProfile(profilePayload);
      login(role);
    } catch {
      setSubmitError("We couldn't save your profile right now. Please try again.");
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (!role) {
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
          <View
            style={[
              styles.card,
              {
                backgroundColor: palette.cardBackground,
                borderColor: palette.cardBorder,
              },
            ]}
            accessible
            accessibilityRole="alert"
          >
            <View style={styles.alertRow}>
              <CircleAlert size={24} color={theme.colors.error} strokeWidth={2.1} />
              <Text
                variant="titleLarge"
                accessibilityRole="header"
                style={[styles.heading, { color: palette.heading, flexShrink: 1 }]}
              >
                Please choose a role first
              </Text>
            </View>
            <Text variant="bodyLarge" style={{ color: palette.body }}>
              We need to know whether you are setting up a Patient or Caregiver profile before
              continuing.
            </Text>
            <Button
              mode="contained"
              onPress={() => router.replace('/role')}
              buttonColor={palette.ctaBackground}
              textColor={palette.ctaText}
              style={styles.ctaButton}
              contentStyle={styles.ctaContent}
              labelStyle={[styles.ctaLabel, { fontSize: ctaFontSize, lineHeight: ctaLineHeight }]}
              icon={({ size, color }) => (
                <ArrowLeft size={Math.max(size, 22)} color={color} strokeWidth={2.2} />
              )}
              accessibilityLabel="Return to role selection"
            >
              Back to Role Selection
            </Button>
          </View>
        </View>
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.keyboardContainer}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      enabled={Platform.OS !== 'web'}
    >
      <ScrollView
        style={[styles.scroll, { backgroundColor: palette.background }]}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: 20,
            paddingBottom: Math.max(insets.bottom, 28),
            paddingLeft: Math.max(insets.left, 20),
            paddingRight: Math.max(insets.right, 20),
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.innerContainer}>
          <BrandMark />

          <OnboardingStepIndicator step={2} total={2} />

          <View style={styles.headerSection}>
            <Text
              variant="headlineMedium"
              accessibilityRole="header"
              style={[styles.heading, { color: palette.heading }]}
            >
              {"Let's get to know you"}
            </Text>
            <Text variant="bodyLarge" style={{ color: palette.body }}>
              A few details to personalize your experience.
            </Text>
          </View>

          <RoleSummaryCard role={role} />

          <View
            style={[
              styles.card,
              {
                backgroundColor: palette.cardBackground,
                borderColor: palette.cardBorder,
              },
            ]}
          >
            <View style={styles.fieldGroup}>
              <Text variant="titleMedium" style={[styles.fieldLabel, { color: palette.heading }]}>
                Full name *
              </Text>
              <TextInput
                mode="outlined"
                value={fullName}
                onChangeText={handleNameChange}
                placeholder="Enter your full name"
                autoCapitalize="words"
                autoComplete="name"
                returnKeyType="next"
                onSubmitEditing={() => ageInputRef.current?.focus()}
                blurOnSubmit={false}
                disabled={submitting}
                error={Boolean(nameError)}
                outlineColor={palette.cardBorder}
                activeOutlineColor={BRAND_COLORS.primaryTeal}
                textColor={palette.heading}
                placeholderTextColor={palette.muted}
                outlineStyle={styles.inputOutline}
                contentStyle={[styles.inputContent, { fontSize: inputFontSize }]}
                accessibilityLabel="Full name, required"
              />
              {nameError ? (
                <HelperText
                  type="error"
                  visible
                  style={[styles.helperText, { fontSize: helperFontSize }]}
                >
                  {nameError}
                </HelperText>
              ) : null}
            </View>

            <View style={styles.fieldGroup}>
              <Text variant="titleMedium" style={[styles.fieldLabel, { color: palette.heading }]}>
                Age (optional)
              </Text>
              <TextInput
                ref={ageInputRef}
                mode="outlined"
                value={ageInput}
                onChangeText={handleAgeChange}
                placeholder="Enter your age (1–120)"
                keyboardType="number-pad"
                returnKeyType="done"
                maxLength={3}
                disabled={submitting}
                error={Boolean(ageError)}
                outlineColor={palette.cardBorder}
                activeOutlineColor={BRAND_COLORS.primaryTeal}
                textColor={palette.heading}
                placeholderTextColor={palette.muted}
                outlineStyle={styles.inputOutline}
                contentStyle={[styles.inputContent, { fontSize: inputFontSize }]}
                accessibilityLabel="Age, optional"
              />
              {ageError ? (
                <HelperText
                  type="error"
                  visible
                  style={[styles.helperText, { fontSize: helperFontSize }]}
                >
                  {ageError}
                </HelperText>
              ) : null}
            </View>

            <View style={styles.fieldGroup}>
              <Text variant="titleMedium" style={[styles.fieldLabel, { color: palette.heading }]}>
                Preferred language (optional)
              </Text>
              <LanguageSelector value={language} onChange={setLanguage} disabled={submitting} />
              <Text variant="bodyMedium" style={{ color: palette.muted }}>
                Saves your language preference for your profile.
              </Text>
            </View>
          </View>

          {submitError ? (
            <View
              style={[
                styles.errorBanner,
                {
                  backgroundColor: theme.colors.errorContainer,
                  borderColor: theme.colors.error,
                },
              ]}
              accessible
              accessibilityRole="alert"
            >
              <CircleAlert size={22} color={theme.colors.onErrorContainer} strokeWidth={2.1} />
              <Text
                variant="bodyLarge"
                style={[styles.errorBannerText, { color: theme.colors.onErrorContainer }]}
              >
                {submitError}
              </Text>
            </View>
          ) : null}

          <View style={styles.bottomSection}>
            <Button
              mode="contained"
              onPress={handleCompleteSetup}
              loading={submitting}
              disabled={submitting}
              buttonColor={palette.ctaBackground}
              textColor={palette.ctaText}
              style={styles.ctaButton}
              contentStyle={styles.ctaContent}
              labelStyle={[styles.ctaLabel, { fontSize: ctaFontSize, lineHeight: ctaLineHeight }]}
              icon={
                submitting
                  ? undefined
                  : ({ size, color }) => (
                      <Check size={Math.max(size, 22)} color={color} strokeWidth={2.4} />
                    )
              }
              accessibilityLabel="Complete Setup"
              accessibilityState={{ busy: submitting, disabled: submitting }}
            >
              {submitting ? 'Saving Profile...' : 'Complete Setup'}
            </Button>

            <View style={styles.privacyRow} accessible accessibilityRole="text">
              <ShieldCheck
                size={18}
                color={palette.muted}
                strokeWidth={2}
                {...DECORATIVE_A11Y_PROPS}
              />
              <Text variant="bodyMedium" style={[styles.privacyText, { color: palette.muted }]}>
                Your profile details stay private and are only used to personalize your care.
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
  },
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
    gap: 20,
  },
  headerSection: {
    gap: 8,
  },
  heading: {
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    gap: 18,
  },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  fieldGroup: {
    gap: 8,
  },
  fieldLabel: {
    fontWeight: '600',
  },
  inputOutline: {
    borderRadius: 14,
  },
  inputContent: {
    minHeight: 56,
  },
  helperText: {
    paddingHorizontal: 0,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  errorBannerText: {
    flex: 1,
    flexShrink: 1,
    fontWeight: '500',
  },
  bottomSection: {
    gap: 14,
  },
  ctaButton: {
    borderRadius: 16,
  },
  ctaContent: {
    minHeight: 58,
    paddingHorizontal: 16,
  },
  ctaLabel: {
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 8,
  },
  privacyText: {
    flexShrink: 1,
    textAlign: 'center',
  },
});
