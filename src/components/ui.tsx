/**
 * Small design kit used by every MediSaathi screen: large touch targets, high contrast,
 * text labels on every action (never colour alone).
 */
import { Moon, Sun, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { useAppTheme } from '@/theme/app-theme-provider';
import { C, themedStyles } from '@/theme/colors';

export { C };

// ---------- layout ----------

export function Screen({
  children,
  refreshing,
  onRefresh,
  maxWidth = 1080,
  contentStyle,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  maxWidth?: number;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.screenContent}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={C.primary} />
        ) : undefined
      }
    >
      <View style={[styles.inner, { maxWidth }, contentStyle]}>{children}</View>
    </ScrollView>
  );
}

export function Row({
  children,
  gap = 12,
  style,
  wrap,
}: {
  children: ReactNode;
  gap?: number;
  style?: StyleProp<ViewStyle>;
  wrap?: boolean;
}) {
  return (
    <View
      style={[
        { flexDirection: 'row', alignItems: 'center', gap },
        wrap ? { flexWrap: 'wrap' } : null,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Card({
  children,
  style,
  borderColor,
  padded = true,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  borderColor?: string;
  padded?: boolean;
}) {
  return (
    <View
      style={[
        styles.card,
        padded && styles.cardPad,
        borderColor ? { borderColor, borderWidth: 3 } : null,
        style,
      ]}
    >
      {children}
    </View>
  );
}

// ---------- text ----------

export function Title({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <Text style={[styles.title, style]} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function H2({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <Text style={[styles.h2, style]} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function Body({
  children,
  style,
  muted,
  bold,
  numberOfLines,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  muted?: boolean;
  bold?: boolean;
  numberOfLines?: number;
}) {
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[styles.body, muted && { color: C.muted }, bold && { fontWeight: '700' }, style]}
    >
      {children}
    </Text>
  );
}

// ---------- controls ----------

type BtnVariant = 'primary' | 'outline' | 'ghost' | 'danger' | 'soft';

export function Btn({
  label,
  onPress,
  variant = 'primary',
  icon: Icon,
  loading,
  disabled,
  small,
  style,
  accessibilityLabel,
}: {
  label: string;
  onPress?: () => void;
  variant?: BtnVariant;
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const palette: Record<BtnVariant, { bg: string; fg: string; border: string }> = {
    primary: { bg: C.primary, fg: C.onPrimary, border: C.primary },
    outline: { bg: 'transparent', fg: C.primary, border: C.primary },
    ghost: { bg: 'transparent', fg: C.primary, border: 'transparent' },
    danger: { bg: 'transparent', fg: C.danger, border: C.danger },
    soft: { bg: C.primarySoft, fg: C.primaryDark, border: C.primarySoft },
  };
  const p = palette[variant];
  const off = disabled || loading;
  return (
    <Pressable
      onPress={off ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        { backgroundColor: p.bg, borderColor: p.border, opacity: off ? 0.5 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={p.fg} />
      ) : Icon ? (
        <Icon size={small ? 18 : 20} color={p.fg} />
      ) : null}
      <Text style={[styles.btnLabel, small && styles.btnLabelSmall, { color: p.fg }]}>{label}</Text>
    </Pressable>
  );
}

export type Tone = 'ok' | 'danger' | 'warn' | 'info' | 'neutral';

const tones = (): Record<Tone, { bg: string; fg: string }> => ({
  ok: { bg: C.primarySoft, fg: C.primaryDark },
  danger: { bg: C.dangerSoft, fg: C.danger },
  warn: { bg: C.warnSoft, fg: C.warnText },
  info: { bg: C.infoSoft, fg: C.info },
  neutral: { bg: C.track, fg: C.muted },
});

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const t = tones()[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      <Text style={[styles.badgeText, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

export function IconBubble({
  icon: Icon,
  tone = 'ok',
  size = 44,
}: {
  icon: LucideIcon;
  tone?: Tone;
  size?: number;
}) {
  const t = tones()[tone];
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 3.2,
        backgroundColor: t.bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon size={size * 0.5} color={t.fg} />
    </View>
  );
}

export function StatCard({
  label,
  value,
  sub,
  tone,
  style,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'danger' | 'warn' | 'ok';
  style?: StyleProp<ViewStyle>;
}) {
  const color = tone === 'danger' ? C.danger : tone === 'warn' ? C.warnText : C.primaryDark;
  const border = tone === 'danger' ? C.danger : tone === 'warn' ? C.warn : undefined;
  return (
    <Card style={[styles.stat, style]} {...(border ? { borderColor: border } : {})}>
      <Body muted style={{ fontSize: 14 }}>
        {label}
      </Body>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      {sub ? (
        <Body muted style={{ fontSize: 13 }}>
          {sub}
        </Body>
      ) : null}
    </Card>
  );
}

export function Field({
  label,
  hint,
  error,
  style,
  ...props
}: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        placeholderTextColor={C.placeholder}
        style={[styles.input, error ? { borderColor: C.danger } : null, style]}
        accessibilityLabel={label}
        {...props}
      />
      {error ? (
        <Text style={{ color: C.danger, fontSize: 14 }}>{error}</Text>
      ) : hint ? (
        <Text style={{ color: C.muted, fontSize: 13 }}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={styles.center} accessibilityLiveRegion="polite">
      <ActivityIndicator size="large" color={C.primary} />
      <Body muted>{label}</Body>
    </View>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card borderColor={C.danger} style={{ gap: 10 }}>
      <Body bold style={{ color: C.danger }}>
        Something went wrong
      </Body>
      <Body>{message}</Body>
      {onRetry ? <Btn label="Try again" variant="outline" small onPress={onRetry} /> : null}
    </Card>
  );
}

export function Notice({ tone = 'info', children }: { tone?: Tone; children: ReactNode }) {
  const t = tones()[tone];
  return (
    <View style={[styles.notice, { backgroundColor: t.bg }]}>
      <Text style={{ color: t.fg, fontSize: 15, lineHeight: 21 }}>{children}</Text>
    </View>
  );
}

/** Switches between light and dark mode (the choice is remembered in the browser). */
export function ThemeToggle({ small = true }: { small?: boolean }) {
  const { isDark, toggle } = useAppTheme();
  return (
    <Btn
      label={isDark ? 'Light mode' : 'Dark mode'}
      icon={isDark ? Sun : Moon}
      variant="ghost"
      small={small}
      onPress={toggle}
      accessibilityLabel={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    />
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: C.border }} />;
}

const styles = themedStyles((C) => ({
  screen: { flex: 1, backgroundColor: C.bg },
  screenContent: { flexGrow: 1, alignItems: 'center', paddingBottom: 40 },
  inner: { width: '100%', padding: 20, gap: 16 },
  card: {
    backgroundColor: C.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
  },
  cardPad: { padding: 16 },
  title: { fontSize: 26, fontWeight: '700', color: C.text },
  h2: { fontSize: 18, fontWeight: '700', color: C.text },
  body: { fontSize: 16, color: C.text, lineHeight: 22 },
  btn: {
    minHeight: 50,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnSmall: { minHeight: 42, paddingHorizontal: 14 },
  btnLabel: { fontSize: 17, fontWeight: '700' },
  btnLabelSmall: { fontSize: 15 },
  badge: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5, alignSelf: 'flex-start' },
  badgeText: { fontSize: 13, fontWeight: '700' },
  stat: { flex: 1, minWidth: 180, gap: 2 },
  statValue: { fontSize: 38, fontWeight: '700', lineHeight: 46 },
  fieldLabel: { fontSize: 15, fontWeight: '700', color: C.text },
  input: {
    minHeight: 52,
    borderWidth: 2,
    borderColor: C.borderStrong,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 17,
    color: C.text,
    backgroundColor: C.white,
  },
  center: { padding: 32, alignItems: 'center', justifyContent: 'center', gap: 12 },
  notice: { borderRadius: 12, padding: 12 },
}));
