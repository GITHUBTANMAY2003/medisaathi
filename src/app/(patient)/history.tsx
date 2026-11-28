import Constants from 'expo-constants';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Text, useTheme } from 'react-native-paper';
import { WebView } from 'react-native-webview';

import { PlaceholderButton } from '@/components/placeholder-screen';
import { useAuth } from '@/context/AuthContext';

/**
 * Patient History (Member 1): shows the web History page inside a WebView.
 * On web, history.web.tsx renders the page directly instead.
 */

/** Tunnel hosts are served over https without a port; LAN hosts are http with a port. */
const TUNNEL_HOST_PATTERN = /\.(exp\.direct|on\.expo\.app)$/i;

const HISTORY_URL = getHistoryUrl();

/**
 * Picks the page the WebView opens.
 * - Development: the dev server this app is connected to (Constants.expoConfig.hostUri), so the
 *   URL follows the tunnel/LAN address of each `npx expo start` and never goes stale.
 * - Preview/production builds: EXPO_PUBLIC_WEB_URL, the hosted web export.
 * Returns null when neither is available.
 */
function getHistoryUrl(): string | null {
  const base = __DEV__ ? getDevServerBaseUrl() : null;
  const fallback = process.env.EXPO_PUBLIC_WEB_URL?.trim();
  const origin = base ?? (fallback ? fallback.replace(/\/+$/, '') : null);
  return origin ? `${origin}/web/history` : null;
}

function getDevServerBaseUrl(): string | null {
  // hostUri looks like "192.168.1.5:8081" (LAN) or "abc-anonymous-8081.exp.direct" (tunnel).
  const hostUri = Constants.expoConfig?.hostUri?.split('/')[0]?.trim();
  if (!hostUri) {
    return null;
  }
  const portMatch = hostUri.match(/:(\d+)$/);
  const host = portMatch ? hostUri.slice(0, -portMatch[0].length) : hostUri;
  if (TUNNEL_HOST_PATTERN.test(host) || !portMatch) {
    return `https://${host}`;
  }
  return `http://${hostUri}`;
}

/**
 * The WebView has no app login, so the signed-in user is handed to the page before it loads
 * (read by src/components/history/web-history-screen.tsx).
 * Mock-phase only. When Firebase login lands, Member 4 replaces this with a short-lived
 * Firebase custom token; never trust a client-supplied id on the backend.
 */
function buildInjectedUserScript(user: { id: string; role: string; name: string } | null) {
  if (!user) {
    return undefined;
  }
  const payload = JSON.stringify({ id: user.id, role: user.role, name: user.name });
  // `true;` at the end is required by react-native-webview.
  return `window.__MEDISAATHI_USER__ = ${payload};\ntrue;`;
}

export default function PatientHistoryScreen() {
  const theme = useTheme();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  if (!HISTORY_URL) {
    return (
      <Message
        title="History is not set up"
        body="Set EXPO_PUBLIC_WEB_URL to the hosted web URL for preview builds."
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
        injectedJavaScriptBeforeContentLoaded={buildInjectedUserScript(user)}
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
