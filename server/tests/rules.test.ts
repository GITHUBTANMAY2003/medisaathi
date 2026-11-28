import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  getDocs,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

import { linkIdFor } from '../../src/types/medisaathi';

/**
 * These tests use the CLIENT SDK against the emulator with the real firestore.rules, the same
 * way the mobile app will. They prove the database itself refuses what the API also refuses.
 */

let env: RulesTestEnvironment;

const [HOST, PORT] = (process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080').split(':');

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-medisaathi',
    firestore: {
      rules: readFileSync(resolve(__dirname, '../firestore.rules'), 'utf8'),
      host: HOST,
      port: Number(PORT),
    },
  });
});

afterAll(async () => {
  await env.cleanup();
});

const medicine = (userId: string) => ({
  userId,
  name: 'Metformin',
  dosage: '500 mg',
  frequency: 'Twice daily',
  prescribedTimes: ['08:00'],
  stock: 10,
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/alice'), { name: 'Alice', role: 'patient' });
    await setDoc(doc(db, 'users/bob'), { name: 'Bob', role: 'patient' });
    await setDoc(doc(db, 'users/carol'), { name: 'Carol', role: 'caregiver' });
    await setDoc(doc(db, 'users/dave'), { name: 'Dave', role: 'caregiver' });
    await setDoc(doc(db, 'medicines/m-alice'), medicine('alice'));
    await setDoc(doc(db, 'medicines/m-bob'), medicine('bob'));
    await setDoc(doc(db, 'doseLogs/l-alice'), {
      userId: 'alice',
      medicineId: 'm-alice',
      scheduledTime: '2026-11-28T08:00:00.000Z',
      status: 'TAKEN',
    });
    await setDoc(doc(db, 'caregiverLinks', linkIdFor('alice', 'carol')), {
      patientId: 'alice',
      caregiverId: 'carol',
      status: 'APPROVED',
      createdAt: '2026-11-28T00:00:00.000Z',
    });
    await setDoc(doc(db, 'caregiverLinks', linkIdFor('alice', 'dave')), {
      patientId: 'alice',
      caregiverId: 'dave',
      status: 'PENDING',
      createdAt: '2026-11-28T00:00:00.000Z',
    });
    await setDoc(doc(db, 'caregiverInvites/123456'), {
      patientId: 'alice',
      createdAt: '2026-11-28T00:00:00.000Z',
      expiresAt: '2026-11-28T00:10:00.000Z',
    });
    await setDoc(doc(db, 'carePlans/p-alice'), {
      userId: 'alice',
      createdAt: '2026-11-28T00:00:00.000Z',
    });
  });
});

const as = (uid: string | null) =>
  uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore();

describe('signed-out users', () => {
  it('can read and write nothing', async () => {
    const db = as(null);
    await assertFails(getDoc(doc(db, 'users/alice')));
    await assertFails(getDoc(doc(db, 'medicines/m-alice')));
    await assertFails(setDoc(doc(db, 'medicines/x'), medicine('alice')));
  });
});

describe('users', () => {
  it('owner can read own profile; strangers cannot', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'users/alice')));
    await assertFails(getDoc(doc(as('bob'), 'users/alice')));
  });

  it('an approved caregiver can read the patient profile; a pending one cannot', async () => {
    await assertSucceeds(getDoc(doc(as('carol'), 'users/alice')));
    await assertFails(getDoc(doc(as('dave'), 'users/alice')));
  });

  it('clients cannot create profiles or change their role', async () => {
    await assertFails(setDoc(doc(as('eve'), 'users/eve'), { name: 'Eve', role: 'patient' }));
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { role: 'caregiver' }));
    await assertFails(updateDoc(doc(as('carol'), 'users/carol'), { linkedPatientId: 'bob' }));
    await assertSucceeds(updateDoc(doc(as('alice'), 'users/alice'), { name: 'Alice K' }));
    await assertFails(deleteDoc(doc(as('alice'), 'users/alice')));
  });
});

describe('medicines', () => {
  it('a patient reads and manages only their own medicines', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'medicines/m-alice')));
    await assertFails(getDoc(doc(as('alice'), 'medicines/m-bob')));
    await assertSucceeds(setDoc(doc(as('alice'), 'medicines/new'), medicine('alice')));
    await assertFails(setDoc(doc(as('alice'), 'medicines/forged'), medicine('bob')));
    await assertFails(updateDoc(doc(as('alice'), 'medicines/m-bob'), { stock: 0 }));
    await assertFails(deleteDoc(doc(as('alice'), 'medicines/m-bob')));
    await assertSucceeds(updateDoc(doc(as('alice'), 'medicines/m-alice'), { stock: 5 }));
  });

  it('a patient cannot hand a medicine to someone else by changing userId', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'medicines/m-alice'), { userId: 'bob' }));
  });

  it('rejects malformed medicines', async () => {
    await assertFails(
      setDoc(doc(as('alice'), 'medicines/bad'), { ...medicine('alice'), stock: -1 }),
    );
    await assertFails(setDoc(doc(as('alice'), 'medicines/bad2'), { userId: 'alice', name: 'x' }));
  });

  it('an approved caregiver can read but never write', async () => {
    await assertSucceeds(getDoc(doc(as('carol'), 'medicines/m-alice')));
    await assertFails(getDoc(doc(as('carol'), 'medicines/m-bob')));
    await assertFails(updateDoc(doc(as('carol'), 'medicines/m-alice'), { stock: 0 }));
    await assertFails(deleteDoc(doc(as('carol'), 'medicines/m-alice')));
    await assertFails(setDoc(doc(as('carol'), 'medicines/new'), medicine('alice')));
  });

  it('a pending caregiver and a stranger cannot read', async () => {
    await assertFails(getDoc(doc(as('dave'), 'medicines/m-alice')));
    await assertFails(getDoc(doc(as('bob'), 'medicines/m-alice')));
  });

  it('listing is limited to what you may read: no "read all medicines"', async () => {
    const all = collection(as('bob'), 'medicines');
    await assertFails(getDocs(all));
    await assertSucceeds(
      getDocs(query(collection(as('bob'), 'medicines'), where('userId', '==', 'bob'))),
    );
    await assertFails(
      getDocs(query(collection(as('bob'), 'medicines'), where('userId', '==', 'alice'))),
    );
    await assertSucceeds(
      getDocs(query(collection(as('carol'), 'medicines'), where('userId', '==', 'alice'))),
    );
  });
});

describe('dose logs', () => {
  it('owner and approved caregiver can read; everyone else cannot', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'doseLogs/l-alice')));
    await assertSucceeds(getDoc(doc(as('carol'), 'doseLogs/l-alice')));
    await assertFails(getDoc(doc(as('dave'), 'doseLogs/l-alice')));
    await assertFails(getDoc(doc(as('bob'), 'doseLogs/l-alice')));
  });

  it('nobody can write dose logs from a client (the backend keeps stock consistent)', async () => {
    await assertFails(
      setDoc(doc(as('alice'), 'doseLogs/new'), { userId: 'alice', status: 'TAKEN' }),
    );
    await assertFails(updateDoc(doc(as('alice'), 'doseLogs/l-alice'), { status: 'MISSED' }));
    await assertFails(deleteDoc(doc(as('alice'), 'doseLogs/l-alice')));
    await assertFails(updateDoc(doc(as('carol'), 'doseLogs/l-alice'), { status: 'MISSED' }));
  });
});

describe('caregiver links, invites and care plans', () => {
  it('only the two people in a link can read it; nobody can write it', async () => {
    const id = linkIdFor('alice', 'carol');
    await assertSucceeds(getDoc(doc(as('alice'), `caregiverLinks/${id}`)));
    await assertSucceeds(getDoc(doc(as('carol'), `caregiverLinks/${id}`)));
    await assertFails(getDoc(doc(as('bob'), `caregiverLinks/${id}`)));
    await assertFails(getDoc(doc(as('dave'), `caregiverLinks/${id}`)));
    // A caregiver cannot approve their own pending request.
    await assertFails(
      updateDoc(doc(as('dave'), `caregiverLinks/${linkIdFor('alice', 'dave')}`), {
        status: 'APPROVED',
      }),
    );
    await assertFails(
      setDoc(doc(as('dave'), `caregiverLinks/${linkIdFor('bob', 'dave')}`), {
        patientId: 'bob',
        caregiverId: 'dave',
        status: 'APPROVED',
      }),
    );
    await assertFails(updateDoc(doc(as('alice'), `caregiverLinks/${id}`), { status: 'REVOKED' }));
  });

  it('invitation codes are invisible to every client', async () => {
    await assertFails(getDoc(doc(as('alice'), 'caregiverInvites/123456')));
    await assertFails(getDoc(doc(as('carol'), 'caregiverInvites/123456')));
    await assertFails(setDoc(doc(as('carol'), 'caregiverInvites/999999'), { patientId: 'alice' }));
  });

  it('care plans are readable by owner and approved caregiver, writable by nobody', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'carePlans/p-alice')));
    await assertSucceeds(getDoc(doc(as('carol'), 'carePlans/p-alice')));
    await assertFails(getDoc(doc(as('dave'), 'carePlans/p-alice')));
    await assertFails(setDoc(doc(as('alice'), 'carePlans/new'), { userId: 'alice' }));
  });

  it('unknown collections are denied by default', async () => {
    await assertFails(getDoc(doc(as('alice'), 'secrets/anything')));
    await assertFails(setDoc(doc(as('alice'), 'secrets/anything'), { a: 1 }));
  });
});
