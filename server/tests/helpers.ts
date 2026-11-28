import type { Express } from 'express';
import request from 'supertest';

import { createApp } from '../src/app';
import { setTokenVerifier } from '../src/middleware/authMiddleware';

export const PROJECT_ID = 'demo-medisaathi';

const FIRESTORE_HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';

/** Wipes every document in the Firestore emulator. Only ever talks to the local emulator. */
export async function clearFirestore(): Promise<void> {
  const res = await fetch(
    `http://${FIRESTORE_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`,
    { method: 'DELETE' },
  );
  if (!res.ok) throw new Error(`Could not clear the Firestore emulator (HTTP ${res.status}).`);
}

/**
 * Fake sign-in for API tests: the token "test:<uid>" proves the caller is <uid>. The real
 * Firebase verification (verifyIdToken) is covered separately in auth.emulator.test.ts.
 */
export function useFakeTokens(): void {
  setTokenVerifier(async (token) => {
    if (!token.startsWith('test:')) throw new Error('bad token');
    return { uid: token.slice('test:'.length) };
  });
}

export function resetTokenVerifier(): void {
  setTokenVerifier(null);
}

export const tokenFor = (uid: string) => ({ Authorization: `Bearer test:${uid}` });

export function makeApi(): { app: Express; api: ReturnType<typeof request> } {
  const app = createApp();
  return { app, api: request(app) };
}

export const sampleMedicine = {
  name: 'Metformin',
  dosage: '500 mg',
  frequency: 'Twice daily',
  prescribedTimes: ['08:00', '20:00'],
  stock: 10,
  instructions: 'Take after food',
};
