import { ArrowRight, BellRing, Clock, Pill } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';

import { formatLocalTime, type NextDoseResult } from './dashboard-utils';
import { DECORATIVE_A11Y_PROPS, getDashboardPalette } from './welcome-theme';

type NextDoseCardProps = {
  nextDose: NextDoseResult;
  onViewMedicines: () => void;
};

/**
 * Prominent deep-teal hero card surfacing the next upcoming dose or an honest
 * status when no upcoming dose can be confirmed.
 */
export function NextDoseCard({ nextDose, onViewMedicines }: NextDoseCardProps) {
  const theme = useTheme();
  const palette = getDashboardPalette(theme);
  const textScale = theme.fonts.bodyLarge.fontSize / 16;
  const buttonFontSize = Math.round(17 * textScale);
  const buttonLineHeight = Math.round(24 * textScale);

  const isNoMedicines = nextDose.state === 'no-medicines';
  const buttonLabel = isNoMedicines ? 'Add Medicine' : 'View medicines';

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: palette.heroCardBg,
          borderColor: palette.heroCardBorder,
        },
      ]}
    >
      <View style={styles.badgeRow}>
        <View style={[styles.eyebrowBadge, { backgroundColor: palette.heroCardBadgeBg }]}>
          <BellRing
            size={16}
            color={palette.heroCardSubtitle}
            strokeWidth={2.2}
            {...DECORATIVE_A11Y_PROPS}
          />
          <Text
            variant="labelLarge"
            style={[styles.eyebrowText, { color: palette.heroCardSubtitle }]}
          >
            Next scheduled dose
          </Text>
        </View>
      </View>

      {nextDose.state === 'upcoming' ? (
        <View style={styles.content}>
          <View style={styles.medicineRow}>
            <View
              style={[styles.pillCircle, { backgroundColor: palette.heroCardBadgeBg }]}
              {...DECORATIVE_A11Y_PROPS}
            >
              <Pill size={24} color={palette.heroCardTitle} strokeWidth={2.1} />
            </View>
            <View style={styles.medicineText}>
              <Text
                variant="headlineSmall"
                style={[styles.medicineName, { color: palette.heroCardTitle }]}
              >
                {nextDose.item.medicineName}
              </Text>
              {nextDose.item.dosage ? (
                <Text variant="bodyLarge" style={{ color: palette.heroCardSubtitle }}>
                  {nextDose.item.dosage}
                </Text>
              ) : null}
            </View>
          </View>

          <View style={[styles.timeBox, { backgroundColor: palette.heroCardBadgeBg }]}>
            <Clock
              size={20}
              color={palette.heroCardTitle}
              strokeWidth={2.1}
              {...DECORATIVE_A11Y_PROPS}
            />
            <Text variant="titleLarge" style={[styles.timeText, { color: palette.heroCardTitle }]}>
              {formatLocalTime(nextDose.item.scheduledTime)}
            </Text>
          </View>

          {nextDose.item.instructions ? (
            <Text variant="bodyLarge" style={{ color: palette.heroCardSubtitle }}>
              Instructions: {nextDose.item.instructions}
            </Text>
          ) : null}
        </View>
      ) : nextDose.state === 'none-remaining' ? (
        <View style={styles.content}>
          <Text
            variant="headlineSmall"
            style={[styles.medicineName, { color: palette.heroCardTitle }]}
          >
            No more scheduled doses today
          </Text>
          <Text variant="bodyLarge" style={{ color: palette.heroCardSubtitle }}>
            All of your scheduled doses for today have passed or been recorded.
          </Text>
        </View>
      ) : nextDose.state === 'no-medicines' ? (
        <View style={styles.content}>
          <Text
            variant="headlineSmall"
            style={[styles.medicineName, { color: palette.heroCardTitle }]}
          >
            No medicines added yet
          </Text>
          <Text variant="bodyLarge" style={{ color: palette.heroCardSubtitle }}>
            Add your prescribed medicines to view your daily reminders and upcoming doses.
          </Text>
        </View>
      ) : (
        <View style={styles.content}>
          <Text
            variant="headlineSmall"
            style={[styles.medicineName, { color: palette.heroCardTitle }]}
          >
            Upcoming schedule unavailable
          </Text>
          <Text variant="bodyLarge" style={{ color: palette.heroCardSubtitle }}>
            Some active medicines do not have daily timing details yet. Open Medicines to review
            your schedule.
          </Text>
        </View>
      )}

      <Button
        mode="contained"
        onPress={onViewMedicines}
        buttonColor={palette.heroCardButtonBg}
        textColor={palette.heroCardButtonText}
        style={styles.button}
        contentStyle={styles.buttonContent}
        labelStyle={[
          styles.buttonLabel,
          { fontSize: buttonFontSize, lineHeight: buttonLineHeight },
        ]}
        icon={({ size, color }) => (
          <ArrowRight size={Math.max(size, 20)} color={color} strokeWidth={2.2} />
        )}
        accessibilityLabel={buttonLabel}
      >
        {buttonLabel}
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 20,
    gap: 16,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  eyebrowBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  eyebrowText: {
    fontWeight: '700',
  },
  content: {
    gap: 12,
  },
  medicineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  pillCircle: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  medicineText: {
    flex: 1,
    flexShrink: 1,
    gap: 2,
  },
  medicineName: {
    fontWeight: '700',
  },
  timeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  timeText: {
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
