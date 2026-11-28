import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Text, useTheme } from 'react-native-paper';
import { WebView } from 'react-native-webview';

import { PlaceholderButton } from '@/components/placeholder-screen';

/**
 * Patient History (Member 1): shows the web History page inside a WebView.
 * On web, history.web.tsx renders the page directly instead.
 */
const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL;
const HISTORY_URL = WEB_URL ? `${WEB_URL.replace(/\/+$/, '')}/web/history` : null;

export default function PatientHistoryScreen() {
  const theme = useTheme();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  if (!HISTORY_URL) {
    return (
      <Message
        title="History is not set up"
        body="EXPO_PUBLIC_WEB_URL is not set. Add it to .env.local (see .env.example) and restart Expo."
      />
    );
  }

  if (error) {
    return (
      <Message title="Could not load history" body={error}>
        <PlaceholderButton
          label="Try again"
          onPress={() => {
            setError(null);
            setLoading(true);
            setReloadKey((key) => key + 1);
          }}
        />
      </Message>
    );
  }

  return (
    <View style={[styles.fill, { backgroundColor: theme.colors.background }]}>
      <WebView
        key={reloadKey}
        source={{ uri: HISTORY_URL }}
        style={styles.fill}
        onLoadStart={() => setLoading(true)}
        onLoadEnd={() => setLoading(false)}
        onError={({ nativeEvent }) => setError(nativeEvent.description || 'Network error.')}
        onHttpError={({ nativeEvent }) =>
          setError(`The server replied with status ${nativeEvent.statusCode}.`)
        }
      />
      {loading ? (
        <View style={[styles.overlay, { backgroundColor: theme.colors.background }]}>
          <ActivityIndicator size="large" />
          <Text variant="titleLarge">Loading history…</Text>
        </View>
      ) : null}
    </View>
  );
}

function Message({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.message, { backgroundColor: theme.colors.background }]}>
      <Text variant="headlineSmall" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="titleMedium">{body}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  message: {
    flex: 1,
    padding: 24,
    gap: 16,
    justifyContent: 'center',
  },
});
