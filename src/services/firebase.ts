// Owner: Member 4 — the only place Firebase is initialised.
// Never initialise Firebase anywhere else (handbook Part 3, section 3).
// The app only uses Firebase Authentication. All data goes through the backend API.
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  initializeAuth,
  inMemoryPersistence,
  type Auth,
} from 'firebase/auth';
import { Platform } from 'react-native';

import {
  FIREBASE_AUTH_EMULATOR_URL,
  FIREBASE_CONFIG,
  FIREBASE_USE_EMULATOR,
} from '@/constants/config';

let cachedAuth: Auth | null = null;

function firebaseApp(): FirebaseApp {
  return getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
}

/** Lazily creates Firebase Auth (never during server rendering of the web build). */
export function getFirebaseAuth(): Auth {
  if (cachedAuth) {
    return cachedAuth;
  }
  const app = firebaseApp();
  let auth: Auth;
  if (Platform.OS === 'web') {
    auth = getAuth(app); // browser: stays signed in across page reloads
  } else {
    try {
      // Native: no AsyncStorage package installed, so the session lasts while the app is open.
      auth = initializeAuth(app, { persistence: inMemoryPersistence });
    } catch {
      auth = getAuth(app); // already initialised (fast refresh)
    }
  }
  if (FIREBASE_USE_EMULATOR && !(auth as { emulatorConfig?: unknown }).emulatorConfig) {
    connectAuthEmulator(auth, FIREBASE_AUTH_EMULATOR_URL, { disableWarnings: true });
  }
  cachedAuth = auth;
  return auth;
}

/** The signed-in user's Firebase ID token, for "Authorization: Bearer <token>". */
export async function getIdToken(): Promise<string | null> {
  const user = getFirebaseAuth().currentUser;
  return user ? user.getIdToken() : null;
}
