import { History, Pill, Settings, Sparkles, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import { BRAND_COLORS, DECORATIVE_A11Y_PROPS, getDashboardPalette } from './welcome-theme';

export type QuickActionDestination = 'medicines' | 'history' | 'settings' | 'assistant';

type QuickActionsProps = {
  onNavigate: (destination: QuickActionDestination) => void;
};

const QUICK_ACTION_ITEMS: readonly {
  id: QuickActionDestination;
  label: string;
  icon: LucideIcon;
}[] = [
  { id: 'medicines', label: 'Medicines', icon: Pill },
  { id: 'history', label: 'Dose History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'assistant', label: 'AI Assistant', icon: Sparkles },
] as const;

/** Large accessible navigation tiles for the patient's core destinations. */
export function QuickActions({ onNavigate }: QuickActionsProps) {
  const theme = useTheme();
  const palette = getDashboardPalette(theme);

  return (
    <View style={styles.section}>
      <Text
        variant="titleLarge"
        accessibilityRole="header"
        style={[styles.heading, { color: palette.heading }]}
      >
        Quick actions
      </Text>

      <View style={styles.grid}>
        {QUICK_ACTION_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <Pressable
              key={item.id}
              onPress={() => onNavigate(item.id)}
              android_ripple={{ color: palette.cardPressedBackground }}
              style={({ pressed }) => [
                styles.tile,
                {
                  backgroundColor: pressed ? palette.cardPressedBackground : palette.cardBackground,
                  borderColor: pressed ? BRAND_COLORS.primaryTeal : palette.cardBorder,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Open ${item.label}`}
            >
              <View
                style={[styles.iconWrap, { backgroundColor: palette.iconBadgeBg }]}
                {...DECORATIVE_A11Y_PROPS}
              >
                <Icon size={22} color={palette.iconColor} strokeWidth={2.1} />
              </View>
              <Text variant="titleMedium" style={[styles.tileLabel, { color: palette.heading }]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 12,
  },
  heading: {
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  tile: {
    flexGrow: 1,
    flexBasis: '47%',
    minWidth: 148,
    minHeight: 56,
    borderRadius: 18,
    borderWidth: 1.5,
    paddingVertical: 14,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  tileLabel: {
    flex: 1,
    flexShrink: 1,
    fontWeight: '700',
  },
});
