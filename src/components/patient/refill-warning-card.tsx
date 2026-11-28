import { ArrowRight, CircleAlert, PackageCheck } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';

import type { RefillSummary } from './dashboard-utils';
import { DECORATIVE_A11Y_PROPS, getDashboardPalette } from './welcome-theme';

type RefillWarningCardProps = {
  refillSummary: RefillSummary;
  onManageMedicines: () => void;
};

/**
 * Displays low-stock refill warnings when `stock <= refillThreshold`, or a concise
 * reassuring card when stock tracking data is present and sufficient.
 */
export function RefillWarningCard({ refillSummary, onManageMedicines }: RefillWarningCardProps) {
  const theme = useTheme();
  const palette = getDashboardPalette(theme);
  const { warnings, hasTrackableStock } = refillSummary;
  const textScale = theme.fonts.bodyLarge.fontSize / 16;
  const buttonFontSize = Math.round(16 * textScale);
  const buttonLineHeight = Math.round(22 * textScale);

  if (warnings.length === 0 && !hasTrackableStock) {
    return null;
  }

  if (warnings.length === 0) {
    return (
      <View
        style={[
          styles.reassuringCard,
          {
            backgroundColor: palette.cardBackground,
            borderColor: palette.cardBorder,
          },
        ]}
        accessible
        accessibilityRole="text"
      >
        <View
          style={[styles.iconWrap, { backgroundColor: palette.iconBadgeBg }]}
          {...DECORATIVE_A11Y_PROPS}
        >
          <PackageCheck size={22} color={palette.iconColor} strokeWidth={2.1} />
        </View>
        <View style={styles.reassuringText}>
          <Text variant="titleMedium" style={[styles.title, { color: palette.heading }]}>
            Refill status
          </Text>
          <Text variant="bodyMedium" style={{ color: palette.body }}>
            Tracked medicine stock levels are above their refill thresholds.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.warningCard,
        {
          backgroundColor: palette.warningBg,
          borderColor: palette.warningBorder,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <View
          style={[styles.iconWrap, { backgroundColor: palette.warningBadgeBg }]}
          {...DECORATIVE_A11Y_PROPS}
        >
          <CircleAlert size={22} color={palette.warningHeading} strokeWidth={2.2} />
        </View>
        <View style={styles.headerText}>
          <Text
            variant="titleLarge"
            accessibilityRole="header"
            style={[styles.title, { color: palette.warningHeading }]}
          >
            Refill reminder
          </Text>
          <Text variant="bodyMedium" style={{ color: palette.warningBody }}>
            Low stock detected for the following medicine{warnings.length > 1 ? 's' : ''}:
          </Text>
        </View>
      </View>

      <View style={styles.warningsList}>
        {warnings.map((item) => (
          <View
            key={item.medicineId}
            style={[styles.warningRow, { borderColor: palette.warningBorder }]}
            accessible
            accessibilityLabel={`${item.name}, low stock warning, remaining stock ${item.stock}`}
          >
            <Text
              variant="titleMedium"
              style={[styles.medicineName, { color: palette.warningHeading }]}
            >
              {item.name}
            </Text>
            <Text variant="bodyLarge" style={[styles.stockText, { color: palette.warningBody }]}>
              Remaining stock: {item.stock} (low stock — refill soon)
            </Text>
          </View>
        ))}
      </View>

      <Button
        mode="outlined"
        onPress={onManageMedicines}
        textColor={palette.warningHeading}
        style={[styles.manageButton, { borderColor: palette.warningHeading }]}
        contentStyle={styles.manageButtonContent}
        labelStyle={[
          styles.manageButtonLabel,
          { fontSize: buttonFontSize, lineHeight: buttonLineHeight },
        ]}
        icon={({ size, color }) => (
          <ArrowRight size={Math.max(size, 18)} color={color} strokeWidth={2.2} />
        )}
        accessibilityLabel="Manage medicines for refills"
      >
        Manage medicines
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  reassuringCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  reassuringText: {
    flex: 1,
    flexShrink: 1,
    gap: 2,
  },
  warningCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 18,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerText: {
    flex: 1,
    flexShrink: 1,
    gap: 2,
  },
  title: {
    fontWeight: '700',
  },
  warningsList: {
    gap: 10,
  },
  warningRow: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  medicineName: {
    fontWeight: '700',
  },
  stockText: {
    fontWeight: '500',
  },
  manageButton: {
    borderRadius: 14,
    borderWidth: 1.5,
  },
  manageButtonContent: {
    minHeight: 56,
    flexDirection: 'row-reverse',
    paddingHorizontal: 14,
  },
  manageButtonLabel: {
    fontWeight: '700',
  },
});
