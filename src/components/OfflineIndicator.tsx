import { WifiOff } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Text, useTheme } from 'react-native-paper';

import { useNetworkStatus } from '@/hooks/useNetworkStatus';

export type OfflineIndicatorProps = {
  /** Also mention that AI Assistant requires an internet connection while offline. */
  showAiOfflineNote?: boolean;
  /** Keep showing a compact status card while online if pending items or sync errors exist. */
  showWhenOnlineWithPending?: boolean;
};

/**
 * Calm, elderly-friendly banner indicating offline mode and pending dose sync status.
 * Owner: Member 6.
 */
export function OfflineIndicator({
  showAiOfflineNote = false,
  showWhenOnlineWithPending = true,
}: OfflineIndicatorProps) {
  const theme = useTheme();
  const { isOffline, isChecking, pendingSyncCount, isSyncing, syncError, syncNow } =
    useNetworkStatus();

  if (isChecking) {
    return null;
  }

  if (
    !isOffline &&
    (!showWhenOnlineWithPending || (pendingSyncCount === 0 && !isSyncing && !syncError))
  ) {
    return null;
  }

  return (
    <Card
      mode="outlined"
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.surfaceVariant,
          borderColor: theme.colors.outline,
        },
      ]}
      accessibilityLiveRegion="polite"
    >
      <Card.Content style={styles.content}>
        <View style={styles.headerRow}>
          {isOffline ? <WifiOff size={22} color={theme.colors.onSurfaceVariant} /> : null}
          <Text variant="titleMedium" style={styles.title}>
            {isOffline
              ? "You're offline. Your changes will sync when you're back online."
              : isSyncing
                ? 'Syncing your saved doses…'
                : pendingSyncCount > 0
                  ? `${pendingSyncCount} saved ${pendingSyncCount === 1 ? 'dose is' : 'doses are'} waiting to sync.`
                  : 'Sync update'}
          </Text>
        </View>

        {isOffline && pendingSyncCount > 0 ? (
          <Text variant="bodyLarge" style={{ color: theme.colors.onSurfaceVariant }}>
            {pendingSyncCount}{' '}
            {pendingSyncCount === 1 ? 'dose confirmation is' : 'dose confirmations are'} safely
            saved on this phone.
          </Text>
        ) : null}

        {isOffline && showAiOfflineNote ? (
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            AI assistant needs an internet connection. Your saved medicines, dose tracking, and
            scheduled reminders still work offline.
          </Text>
        ) : null}

        {syncError ? (
          <Text variant="bodyMedium" style={{ color: theme.colors.error }}>
            {syncError}
          </Text>
        ) : null}

        {!isOffline && pendingSyncCount > 0 ? (
          <Button
            mode="outlined"
            onPress={() => void syncNow()}
            loading={isSyncing}
            disabled={isSyncing}
            contentStyle={styles.buttonContent}
            labelStyle={styles.buttonLabel}
          >
            {isSyncing ? 'Syncing…' : 'Sync now'}
          </Button>
        ) : null}
      </Card.Content>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    marginVertical: 4,
  },
  content: {
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    flex: 1,
    fontWeight: '600',
  },
  buttonContent: {
    minHeight: 48,
  },
  buttonLabel: {
    fontSize: 16,
  },
});
