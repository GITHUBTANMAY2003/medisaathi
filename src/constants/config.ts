/**
 * App-wide settings read from environment variables (see .env.example).
 * Use these instead of hardcoding URLs in components (handbook Part 3, section 4).
 */
import { Platform } from 'react-native';

/** 10.0.2.2 only works inside the Android emulator. In a browser it means "this computer". */
function browserHost(): string {
  if (typeof window !== 'undefined' && window.location?.hostname) {
    return window.location.hostname;
  }
  return 'localhost';
}

function fixHostForPlatform(url: string): string {
  const trimmed = url.replace(/\/+$/, '');
  if (Platform.OS === 'web') {
    return trimmed.replace(/\/\/(10\.0\.2\.2)(?=[:/]|$)/, `//${browserHost()}`);
  }
  return trimmed;
}

const defaultApiUrl =
  Platform.OS === 'android' ? 'http://10.0.2.2:5000' : `http://${browserHost()}:5000`;

/** Base URL of the Express backend, for example http://10.0.2.2:5000 on the Android emulator. */
export const API_BASE_URL = fixHostForPlatform(process.env.EXPO_PUBLIC_API_URL || defaultApiUrl);

function hostOf(url: string): string {
  const match = /^https?:\/\/([^/:]+|\[[^\]]+\])/i.exec(url);
  return match?.[1] ?? 'localhost';
}

/**
 * Firebase. By default the app uses the local Auth emulator (npm run emulators in server/),
 * on the same machine as the backend. Set EXPO_PUBLIC_FIREBASE_USE_EMULATOR=false and the
 * EXPO_PUBLIC_FIREBASE_* values to use a real Firebase project instead.
 */
export const FIREBASE_USE_EMULATOR = process.env.EXPO_PUBLIC_FIREBASE_USE_EMULATOR !== 'false';

export const FIREBASE_AUTH_EMULATOR_URL = fixHostForPlatform(
  process.env.EXPO_PUBLIC_FIREBASE_AUTH_EMULATOR_URL || `http://${hostOf(API_BASE_URL)}:9099`,
);

export const FIREBASE_CONFIG = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || 'demo-api-key',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || 'demo-medisaathi.firebaseapp.com',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || 'demo-medisaathi',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '1:000000000000:web:demo',
};
