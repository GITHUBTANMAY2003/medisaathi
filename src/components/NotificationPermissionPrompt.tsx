import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Button, Card, Text, useTheme } from 'react-native-paper';

import type {
  NotificationPermissionResult,
  NotificationPermissionStatus,
} from '@/services/notificationService';

export type NotificationPermissionPromptProps = {
  status: NotificationPermissionStatus;
  canAskAgain: boolean;
  onRequestPermission: () => Promise<NotificationPermissionResult>;
  hideWhenGranted?: boolean;
};

/**
 * Elderly-friendly permission prompt card for medicine reminders. Owner: Member 6.
 * Gracefully displays granted, denied, undetermined, and unavailable states without
 * repeatedly prompting the OS dialog.
 */
export function NotificationPermissionPrompt({
  status,
  canAskAgain,
  onRequestPermission,
  hideWhenGranted = true,
}: NotificationPermissionPromptProps) {
  const theme = useTheme();
  const [requesting, setRequesting] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  if (dismissed || (hideWhenGranted && status === 'granted')) {
    return null;
  }

  async function handleEnable() {
    setRequesting(true);
    try {
      await onRequestPermission();
    } finally {
      setRequesting(false);
    }
  }

  async function handleOpenSettings() {
    try {
      await Linking.openSettings();
    } catch {
      // Ignore if settings intent cannot be opened.
    }
  }

  return (
    <Card mode="outlined">
      <Card.Content style={styles.content}>
        <Text variant="headlineSmall" style={styles.title} accessibilityRole="header">
          Medicine Reminders
        </Text>

        {status === 'granted' ? (
          <Text variant="titleMedium" style={{ color: theme.colors.primary }}>
            Reminders are turned on for your scheduled medicines.
          </Text>
        ) : status === 'unavailable' ? (
          <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            Reminder notifications are not available here. Check your daily schedule directly inside
            MediSaathi on your Android phone.
          </Text>
        ) : status === 'denied' ? (
          <View style={styles.actions}>
            <Text variant="titleMedium" style={{ color: theme.colors.error }}>
              Reminder notifications are turned off.
            </Text>
            <Text variant="bodyLarge" style={{ color: theme.colors.onSurfaceVariant }}>
              {canAskAgain
                ? 'Allow notifications so MediSaathi can remind you when a scheduled dose is due.'
                : 'Open Android Settings and enable Notifications for MediSaathi to receive reminders.'}
            </Text>
            <Button
              mode="contained"
              onPress={canAskAgain ? handleEnable : handleOpenSettings}
              loading={requesting}
              disabled={requesting}
              contentStyle={styles.buttonContent}
              labelStyle={styles.buttonLabel}
            >
              {canAskAgain ? 'Turn On Reminders' : 'Open App Settings'}
            </Button>
            <Button
              mode="text"
              onPress={() => setDismissed(true)}
              contentStyle={styles.buttonContent}
              labelStyle={styles.secondaryLabel}
            >
              Not now
            </Button>
          </View>
        ) : (
          <View style={styles.actions}>
            <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              Turn on reminders so MediSaathi can alert you at your prescribed medicine times.
            </Text>
            <Button
              mode="contained"
              onPress={handleEnable}
              loading={requesting}
              disabled={requesting}
              contentStyle={styles.buttonContent}
              labelStyle={styles.buttonLabel}
            >
              Allow Medicine Reminders
            </Button>
            <Button
              mode="text"
              onPress={() => setDismissed(true)}
              contentStyle={styles.buttonContent}
              labelStyle={styles.secondaryLabel}
            >
              Maybe later
            </Button>
          </View>
        )}
      </Card.Content>
    </Card>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: 12,
  },
  title: {
    fontWeight: '700',
  },
  actions: {
    gap: 12,
  },
  buttonContent: {
    minHeight: 56,
  },
  buttonLabel: {
    fontSize: 18,
    lineHeight: 26,
  },
  secondaryLabel: {
    fontSize: 16,
  },
});
