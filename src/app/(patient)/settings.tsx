import {
  ALargeSmall,
  Check,
  ChevronRight,
  Globe,
  LogOut,
  Moon,
  Smartphone,
  Sun,
  UserRound,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Dialog,
  Divider,
  Portal,
  Surface,
  Switch,
  Text,
  TouchableRipple,
  useTheme,
} from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/patient/brand-mark';
import { resolvePatientDisplayName } from '@/components/patient/dashboard-utils';
import { PROFILE_LANGUAGE_OPTIONS } from '@/components/patient/language-selector';
import {
  BRAND_COLORS,
  DECORATIVE_A11Y_PROPS,
  getDashboardPalette,
  type WelcomePalette,
} from '@/components/patient/welcome-theme';
import { useAuth } from '@/context/AuthContext';
import { useAsync } from '@/hooks/use-async';
import { getUserProfile } from '@/services/userService';
import { useAppTheme, type ThemeMode } from '@/theme/app-theme-provider';

// ─── Types ────────────────────────────────────────────────────────────────────

type AppearanceOption = {
  mode: ThemeMode;
  label: string;
  Icon: React.ComponentType<{ size: number; color: string; strokeWidth: number }>;
};

type SectionLabelProps = {
  palette: WelcomePalette;
  children: string;
};

type SettingsRowProps = {
  palette: WelcomePalette;
  icon: React.ReactNode;
  label: string;
  value?: string;
  accessibilityLabel?: string;
  onPress?: () => void;
  right?: React.ReactNode;
};

type AppearancePillProps = {
  palette: WelcomePalette;
  option: AppearanceOption;
  selected: boolean;
  onSelect: (mode: ThemeMode) => void;
};

// ─── Static sub-components ───────────────────────────────────────────────────

function SectionLabel({ palette, children }: SectionLabelProps) {
  return (
    <Text variant="labelMedium" style={[styles.sectionLabel, { color: palette.muted }]}>
      {children}
    </Text>
  );
}

function SettingsRow({
  palette,
  icon,
  label,
  value,
  accessibilityLabel,
  onPress,
  right,
}: SettingsRowProps) {
  return (
    <TouchableRipple
      onPress={onPress}
      disabled={!onPress}
      rippleColor={palette.cardPressedBackground}
      style={styles.rowRipple}
      accessibilityRole={onPress ? 'button' : 'none'}
      accessibilityLabel={accessibilityLabel ?? label}
    >
      <View style={styles.rowInner}>
        <View
          style={[styles.iconBadge, { backgroundColor: palette.iconBadgeBg }]}
          {...DECORATIVE_A11Y_PROPS}
        >
          {icon}
        </View>
        <View style={styles.rowText}>
          <Text variant="bodyLarge" style={{ color: palette.heading, fontWeight: '500' }}>
            {label}
          </Text>
          {value ? (
            <Text variant="bodySmall" style={{ color: palette.muted }} numberOfLines={1}>
              {value}
            </Text>
          ) : null}
        </View>
        {right ??
          (onPress ? <ChevronRight size={18} color={palette.muted} strokeWidth={2} /> : null)}
      </View>
    </TouchableRipple>
  );
}

function AppearancePill({ palette, option, selected, onSelect }: AppearancePillProps) {
  const { Icon } = option;
  return (
    <TouchableRipple
      onPress={() => onSelect(option.mode)}
      rippleColor={palette.cardPressedBackground}
      style={[
        styles.appearancePill,
        {
          backgroundColor: selected ? palette.iconBadgeBg : palette.cardBackground,
          borderColor: selected ? BRAND_COLORS.primaryTeal : palette.cardBorder,
        },
      ]}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`Appearance: ${option.label}`}
    >
      <View style={styles.appearancePillInner}>
        <View {...DECORATIVE_A11Y_PROPS}>
          <Icon
            size={20}
            color={selected ? palette.iconColor : palette.muted}
            strokeWidth={selected ? 2.2 : 1.8}
          />
        </View>
        <Text
          variant="bodyMedium"
          style={{
            color: selected ? palette.heading : palette.muted,
            fontWeight: selected ? '700' : '400',
          }}
        >
          {option.label}
        </Text>
        {selected ? (
          <View
            style={[styles.checkBadge, { backgroundColor: BRAND_COLORS.primaryTeal }]}
            {...DECORATIVE_A11Y_PROPS}
          >
            <Check size={10} color="#FFFFFF" strokeWidth={3} />
          </View>
        ) : null}
      </View>
    </TouchableRipple>
  );
}

// ─── Constants ────────────────────────────────────────────────────────────────

const APPEARANCE_OPTIONS: AppearanceOption[] = [
  { mode: 'light', label: 'Light', Icon: Sun },
  { mode: 'dark', label: 'Dark', Icon: Moon },
  { mode: 'system', label: 'Follow phone', Icon: Smartphone },
];

// ─── Settings screen ─────────────────────────────────────────────────────────

export default function SettingsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const palette = getDashboardPalette(theme);
  const { mode, setMode, largeText, setLargeText } = useAppTheme();
  const { user, logout } = useAuth();

  const userId = user?.id ?? '';

  // Load saved profile for display name, language, and age
  const profileState = useAsync(
    useCallback(async () => {
      if (!userId) return null;
      return getUserProfile(userId);
    }, [userId]),
    [userId],
  );

  // Scoped per authenticated user so temporary selections never leak across accounts
  const [selectedLanguageState, setSelectedLanguageState] = useState<{
    userId: string;
    code: string;
  } | null>(null);
  const selectedLanguage =
    selectedLanguageState?.userId === userId ? selectedLanguageState.code : null;
  const localLanguage = selectedLanguage ?? profileState.data?.language ?? 'en';
  const [languagePickerOpen, setLanguagePickerOpen] = useState(false);

  // Logout confirmation dialog
  const [logoutDialogVisible, setLogoutDialogVisible] = useState(false);

  const displayName = resolvePatientDisplayName(user, profileState.data ?? null) ?? 'Patient';
  const currentLanguageLabel =
    PROFILE_LANGUAGE_OPTIONS.find((o) => o.code === localLanguage)?.label ?? 'English';
  const destructiveColors = palette.statusMissed;

  return (
    <View style={[styles.root, { backgroundColor: palette.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          {
            paddingBottom: Math.max(insets.bottom, 24) + 8,
            paddingLeft: Math.max(insets.left, 16),
            paddingRight: Math.max(insets.right, 16),
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Branding ── */}
        <View style={styles.brandRow}>
          <BrandMark subtitle="Your preferences" />
        </View>

        {/* ── Account card ── */}
        <Surface
          elevation={0}
          style={[
            styles.card,
            { backgroundColor: palette.cardBackground, borderColor: palette.cardBorder },
          ]}
        >
          <View style={styles.accountRow}>
            <View
              style={[
                styles.avatarCircle,
                { backgroundColor: palette.iconBadgeBg, borderColor: palette.cardBorder },
              ]}
              {...DECORATIVE_A11Y_PROPS}
            >
              <UserRound size={30} color={palette.iconColor} strokeWidth={1.8} />
            </View>
            <View style={styles.accountText}>
              <Text
                variant="titleMedium"
                style={{ color: palette.heading, fontWeight: '700' }}
                numberOfLines={1}
              >
                {displayName}
              </Text>
              <Text variant="bodySmall" style={{ color: palette.muted }}>
                Patient account
              </Text>
              {profileState.loading ? (
                <Text variant="bodySmall" style={{ color: palette.muted }}>
                  Loading profile details…
                </Text>
              ) : profileState.error ? (
                <View style={styles.profileErrorRow}>
                  <Text variant="bodySmall" style={{ color: palette.muted, flexShrink: 1 }}>
                    Couldn&apos;t load profile details.
                  </Text>
                  <Button
                    mode="text"
                    compact
                    onPress={profileState.reload}
                    textColor={palette.iconColor}
                    accessibilityLabel="Retry loading profile details"
                  >
                    Retry
                  </Button>
                </View>
              ) : profileState.data?.age ? (
                <Text variant="bodySmall" style={{ color: palette.muted }}>
                  Age {profileState.data.age}
                </Text>
              ) : null}
            </View>
          </View>
        </Surface>

        {/* ── Accessibility ── */}
        <SectionLabel palette={palette}>Accessibility</SectionLabel>

        <Surface
          elevation={0}
          style={[
            styles.card,
            { backgroundColor: palette.cardBackground, borderColor: palette.cardBorder },
          ]}
        >
          <View style={styles.switchRow}>
            <View
              style={[styles.iconBadge, { backgroundColor: palette.iconBadgeBg }]}
              {...DECORATIVE_A11Y_PROPS}
            >
              <ALargeSmall size={20} color={palette.iconColor} strokeWidth={2} />
            </View>
            <View style={styles.switchText}>
              <Text variant="bodyLarge" style={{ color: palette.heading, fontWeight: '500' }}>
                Large text
              </Text>
              <Text variant="bodySmall" style={{ color: palette.muted }}>
                Make text easier to read
              </Text>
            </View>
            <Switch
              value={largeText}
              onValueChange={setLargeText}
              color={BRAND_COLORS.primaryTeal}
              accessibilityLabel="Large text"
              accessibilityRole="switch"
              accessibilityState={{ checked: largeText }}
            />
          </View>
        </Surface>

        {/* ── Appearance ── */}
        <SectionLabel palette={palette}>Appearance</SectionLabel>

        <Surface
          elevation={0}
          style={[
            styles.card,
            styles.cardPadded,
            { backgroundColor: palette.cardBackground, borderColor: palette.cardBorder },
          ]}
        >
          <Text variant="bodySmall" style={[styles.cardHint, { color: palette.muted }]}>
            Choose how MediSaathi looks on your device.
          </Text>
          <View
            style={styles.appearanceRow}
            accessibilityRole="radiogroup"
            accessibilityLabel="Appearance"
          >
            {APPEARANCE_OPTIONS.map((opt) => (
              <AppearancePill
                key={opt.mode}
                palette={palette}
                option={opt}
                selected={mode === opt.mode}
                onSelect={setMode}
              />
            ))}
          </View>
        </Surface>

        {/* ── Language ── */}
        <SectionLabel palette={palette}>Language</SectionLabel>

        <Surface
          elevation={0}
          style={[
            styles.card,
            { backgroundColor: palette.cardBackground, borderColor: palette.cardBorder },
          ]}
        >
          <SettingsRow
            palette={palette}
            icon={<Globe size={20} color={palette.iconColor} strokeWidth={2} />}
            label="Preferred language"
            value={currentLanguageLabel}
            accessibilityLabel={`Preferred language, currently ${currentLanguageLabel}. Tap to change.`}
            onPress={() => setLanguagePickerOpen(true)}
          />

          <Divider style={{ marginHorizontal: 16 }} />

          <View style={styles.noticeRow}>
            <Text variant="bodySmall" style={{ color: palette.muted }}>
              Language changes apply to this session. Saving your preference will be available after
              the profile update service is ready.
            </Text>
          </View>
        </Surface>

        {/* ── Account actions ── */}
        <SectionLabel palette={palette}>Account</SectionLabel>

        <Surface
          elevation={0}
          style={[
            styles.card,
            { backgroundColor: palette.cardBackground, borderColor: palette.cardBorder },
          ]}
        >
          <TouchableRipple
            onPress={() => setLogoutDialogVisible(true)}
            rippleColor={destructiveColors.background}
            style={styles.rowRipple}
            accessibilityRole="button"
            accessibilityLabel="Log out of MediSaathi"
          >
            <View style={styles.rowInner}>
              <View
                style={[styles.iconBadge, { backgroundColor: destructiveColors.background }]}
                {...DECORATIVE_A11Y_PROPS}
              >
                <LogOut size={20} color={destructiveColors.foreground} strokeWidth={2} />
              </View>
              <View style={styles.rowText}>
                <Text
                  variant="bodyLarge"
                  style={{ color: destructiveColors.foreground, fontWeight: '500' }}
                >
                  Log out
                </Text>
              </View>
            </View>
          </TouchableRipple>
        </Surface>

        {/* ── Footer ── */}
        <Text
          variant="bodySmall"
          style={[styles.footer, { color: palette.muted }]}
          accessible
          accessibilityRole="text"
        >
          MediSaathi · Designed with care
        </Text>
      </ScrollView>

      {/* ── Language picker dialog ── */}
      <Portal>
        <Dialog
          visible={languagePickerOpen}
          onDismiss={() => setLanguagePickerOpen(false)}
          style={{ backgroundColor: palette.cardBackground }}
        >
          <Dialog.Title>
            <Text variant="titleMedium" style={{ color: palette.heading, fontWeight: '700' }}>
              Preferred language
            </Text>
          </Dialog.Title>
          <Dialog.Content>
            <View accessibilityRole="radiogroup" accessibilityLabel="Choose a language">
              {PROFILE_LANGUAGE_OPTIONS.map((option) => {
                const selected = localLanguage === option.code;
                return (
                  <TouchableRipple
                    key={option.code}
                    onPress={() => setSelectedLanguageState({ userId, code: option.code })}
                    rippleColor={palette.cardPressedBackground}
                    style={[
                      styles.langOption,
                      {
                        backgroundColor: selected ? palette.iconBadgeBg : 'transparent',
                        borderColor: selected ? BRAND_COLORS.primaryTeal : 'transparent',
                      },
                    ]}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={option.label}
                  >
                    <View style={styles.langOptionInner}>
                      <Text
                        variant="bodyLarge"
                        style={{
                          color: palette.heading,
                          fontWeight: selected ? '700' : '400',
                          flex: 1,
                        }}
                      >
                        {option.label}
                      </Text>
                      {selected ? (
                        <View {...DECORATIVE_A11Y_PROPS}>
                          <Check size={18} color={palette.iconColor} strokeWidth={2.5} />
                        </View>
                      ) : null}
                    </View>
                  </TouchableRipple>
                );
              })}
            </View>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setLanguagePickerOpen(false)} textColor={palette.iconColor}>
              Done
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      {/* ── Logout confirmation dialog ── */}
      <Portal>
        <Dialog
          visible={logoutDialogVisible}
          onDismiss={() => setLogoutDialogVisible(false)}
          style={{ backgroundColor: palette.cardBackground }}
        >
          <Dialog.Title>
            <Text variant="titleMedium" style={{ color: palette.heading, fontWeight: '700' }}>
              Log out?
            </Text>
          </Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium" style={{ color: palette.body }}>
              You will return to the Welcome screen. Any unsaved preferences will be lost.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setLogoutDialogVisible(false)} textColor={palette.muted}>
              Cancel
            </Button>
            <Button
              onPress={() => {
                setLogoutDialogVisible(false);
                logout();
              }}
              textColor={destructiveColors.foreground}
            >
              Log out
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scroll: {
    paddingTop: 20,
    maxWidth: 500,
    alignSelf: 'center',
    width: '100%',
  },
  brandRow: {
    marginBottom: 24,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    marginBottom: 12,
  },
  cardPadded: {
    padding: 16,
  },
  sectionLabel: {
    marginBottom: 8,
    marginTop: 4,
    marginLeft: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    fontWeight: '600',
  },
  // Account card
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 14,
  },
  avatarCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  accountText: {
    flex: 1,
    gap: 2,
  },
  profileErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 2,
  },
  // Generic row
  rowRipple: {
    minHeight: 56,
    justifyContent: 'center',
  },
  rowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowText: {
    flex: 1,
  },
  // Switch row
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  switchText: {
    flex: 1,
  },
  // Appearance
  cardHint: {
    marginBottom: 12,
  },
  appearanceRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  appearancePill: {
    flex: 1,
    minWidth: 92,
    minHeight: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  appearancePillInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    padding: 10,
  },
  checkBadge: {
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'absolute',
    top: 6,
    right: 6,
  },
  // Language picker
  noticeRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  langOption: {
    borderRadius: 10,
    borderWidth: 1.5,
    marginBottom: 4,
    overflow: 'hidden',
  },
  langOptionInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 52,
  },
  // Footer
  footer: {
    textAlign: 'center',
    marginTop: 24,
    letterSpacing: 0.3,
  },
});
