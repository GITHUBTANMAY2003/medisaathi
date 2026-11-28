import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Card, Text, useTheme } from 'react-native-paper';

type DataStatusProps = {
  label: string;
  loading: boolean;
  error: Error | null;
  onRetry: () => void;
  children: ReactNode;
};

/** Card showing a loading spinner, an error with "Try again", or the loaded value. */
export function DataStatus({ label, loading, error, onRetry, children }: DataStatusProps) {
  const theme = useTheme();
  return (
    <Card mode="outlined">
      <Card.Content style={styles.content}>
        <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          {label}
        </Text>
        {loading ? (
          <View style={styles.row} accessibilityLabel={`Loading ${label}`}>
            <ActivityIndicator />
            <Text variant="titleLarge">Loading…</Text>
          </View>
        ) : error ? (
          <View style={styles.error}>
            <Text variant="titleLarge" style={{ color: theme.colors.error }}>
              Could not load: {error.message}
            </Text>
            <Button mode="outlined" onPress={onRetry} labelStyle={styles.buttonLabel}>
              Try again
            </Button>
          </View>
        ) : (
          children
        )}
      </Card.Content>
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  error: { gap: 12, alignItems: 'flex-start' },
  buttonLabel: { fontSize: 18 },
});
