import { applicationDefault, cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

/**
 * The ONE place the Firebase Admin SDK is initialised. Import `firestore()` and `adminAuth()`
 * from here; never call initializeApp anywhere else.
 *
 * Credentials come from the environment, never from source code:
 * - FIREBASE_SERVICE_ACCOUNT_JSON: the whole key file as one line of JSON, or
 * - GOOGLE_APPLICATION_CREDENTIALS: path to the key file, or
 * - the Firebase emulators (FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST), which need no credentials.
 */

let app: App | undefined;
let db: Firestore | undefined;

function initApp(): App {
  const existing = getApps()[0];
  if (existing) return existing;

  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || undefined;
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const usingEmulator = Boolean(
    process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST,
  );

  if (serviceAccountJson) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(serviceAccountJson);
    } catch {
      throw new Error(
        'FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON. Paste the whole key file on one line.',
      );
    }
    return initializeApp({ credential: cert(parsed as Parameters<typeof cert>[0]), projectId });
  }

  if (usingEmulator) {
    return initializeApp({ projectId: projectId ?? 'demo-medisaathi' });
  }

  if (!projectId) {
    throw new Error(
      'Set FIREBASE_PROJECT_ID (and a service account) in server/.env. See server/.env.example.',
    );
  }
  return initializeApp({ credential: applicationDefault(), projectId });
}

export function getAdminApp(): App {
  app ??= initApp();
  return app;
}

export function firestore(): Firestore {
  if (!db) {
    db = getFirestore(getAdminApp());
    db.settings({ ignoreUndefinedProperties: true });
  }
  return db;
}

export function adminAuth(): Auth {
  return getAuth(getAdminApp());
}
