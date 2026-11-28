import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { clearFirestore, makeApi, resetTokenVerifier } from './helpers';

/**
 * No fake tokens here: this signs a user up in the Firebase Auth emulator, gets a real ID token,
 * and sends it through the real verifyIdToken path.
 */

const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099';
const { api } = makeApi();

async function signUp(email: string): Promise<{ idToken: string; localId: string }> {
  const res = await fetch(
    `http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'correct-horse-battery', returnSecureToken: true }),
    },
  );
  if (!res.ok) throw new Error(`Auth emulator sign-up failed (${res.status}).`);
  return (await res.json()) as { idToken: string; localId: string };
}

beforeAll(resetTokenVerifier);
beforeEach(clearFirestore);

describe('real Firebase ID tokens', () => {
  it('registers with a genuine token and uses the uid from the token', async () => {
    const { idToken, localId } = await signUp('asha@example.com');

    const reg = await api
      .post('/auth/register')
      .set('Authorization', `Bearer ${idToken}`)
      .send({ name: 'Asha', role: 'patient' });
    expect(reg.status).toBe(201);
    expect(reg.body.id).toBe(localId);

    const med = await api
      .post('/medicines')
      .set('Authorization', `Bearer ${idToken}`)
      .send({
        name: 'Metformin',
        dosage: '500 mg',
        frequency: 'Daily',
        prescribedTimes: ['08:00'],
        stock: 5,
      });
    expect(med.status).toBe(201);
    expect(med.body.userId).toBe(localId);
  });

  it('rejects a tampered token', async () => {
    const { idToken } = await signUp('tamper@example.com');
    const tampered = `${idToken.slice(0, -4)}AAAA`;
    const res = await api.get('/auth/me').set('Authorization', `Bearer ${tampered}`);
    expect(res.status).toBe(401);
  });
});
