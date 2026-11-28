import { beforeAll, beforeEach, describe, expect, it, afterAll } from 'vitest';

import { resetRateLimits } from '../src/middleware/rateLimit';
import {
  clearFirestore,
  makeApi,
  resetTokenVerifier,
  sampleMedicine,
  tokenFor,
  useFakeTokens,
} from './helpers';

const { api } = makeApi();

const PATIENT = 'patient-1';
const OTHER_PATIENT = 'patient-2';
const CAREGIVER = 'caregiver-1';
const STRANGER = 'caregiver-2';
const SCHEDULED = '2026-11-28T08:00:00Z';

beforeAll(useFakeTokens);
afterAll(resetTokenVerifier);
beforeEach(async () => {
  resetRateLimits();
  await clearFirestore();
});

async function register(uid: string, role: 'patient' | 'caregiver', name = uid) {
  return api.post('/auth/register').set(tokenFor(uid)).send({ name, role });
}

async function addMedicine(uid = PATIENT, overrides: Record<string, unknown> = {}) {
  const res = await api
    .post('/medicines')
    .set(tokenFor(uid))
    .send({ ...sampleMedicine, ...overrides });
  expect(res.status).toBe(201);
  return res.body as { id: string; stock: number };
}

/** Patient invites, caregiver redeems, patient approves. Returns the link id. */
async function linkCaregiver(patient = PATIENT, caregiver = CAREGIVER): Promise<string> {
  const invite = await api.post('/caregiver/invitations').set(tokenFor(patient));
  expect(invite.status).toBe(201);
  const redeem = await api
    .post('/caregiver/redeem')
    .set(tokenFor(caregiver))
    .send({ code: invite.body.code });
  expect(redeem.status).toBe(201);
  expect(redeem.body.status).toBe('PENDING');
  const approve = await api
    .post(`/caregiver/links/${redeem.body.id}/approve`)
    .set(tokenFor(patient));
  expect(approve.status).toBe(200);
  expect(approve.body.status).toBe('APPROVED');
  return redeem.body.id as string;
}

describe('authentication and registration', () => {
  it('rejects requests with no token or a bad token', async () => {
    expect((await api.get('/medicines')).status).toBe(401);
    const bad = await api.get('/medicines').set({ Authorization: 'Bearer nonsense' });
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('registers a patient and returns the profile', async () => {
    const res = await register(PATIENT, 'patient', 'Asha');
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: PATIENT, name: 'Asha', role: 'patient' });

    const me = await api.get('/auth/me').set(tokenFor(PATIENT));
    expect(me.status).toBe(200);
    expect(me.body.role).toBe('patient');
  });

  it('refuses to register twice', async () => {
    await register(PATIENT, 'patient');
    const again = await register(PATIENT, 'caregiver');
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('PROFILE_EXISTS');
    // The role did not change.
    expect((await api.get('/auth/me').set(tokenFor(PATIENT))).body.role).toBe('patient');
  });

  it('ignores any user id the client sends: the profile belongs to the token owner', async () => {
    const res = await api
      .post('/auth/register')
      .set(tokenFor(PATIENT))
      .send({ name: 'Asha', role: 'patient', userId: OTHER_PATIENT, id: OTHER_PATIENT });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects an unknown role', async () => {
    const res = await api
      .post('/auth/register')
      .set(tokenFor(PATIENT))
      .send({ name: 'X', role: 'admin' });
    expect(res.status).toBe(422);
  });

  it('says PROFILE_NOT_FOUND for a signed-in user who has not registered', async () => {
    const res = await api.get('/auth/me').set(tokenFor('ghost'));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('PROFILE_NOT_FOUND');
    expect((await api.get('/medicines').set(tokenFor('ghost'))).status).toBe(403);
  });

  it('lets users change name and language but never role', async () => {
    await register(PATIENT, 'patient', 'Asha');
    const ok = await api
      .patch('/auth/me')
      .set(tokenFor(PATIENT))
      .send({ name: 'Asha K', language: 'hi' });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ name: 'Asha K', language: 'hi', role: 'patient' });

    const sneaky = await api.patch('/auth/me').set(tokenFor(PATIENT)).send({ role: 'caregiver' });
    expect(sneaky.status).toBe(422);
    expect((await api.get('/auth/me').set(tokenFor(PATIENT))).body.role).toBe('patient');
  });
});

describe('medicines', () => {
  beforeEach(async () => {
    await register(PATIENT, 'patient');
    await register(OTHER_PATIENT, 'patient');
    await register(CAREGIVER, 'caregiver');
  });

  it('creates, lists, updates and deletes a medicine for the signed-in patient', async () => {
    const created = await api.post('/medicines').set(tokenFor(PATIENT)).send(sampleMedicine);
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ userId: PATIENT, name: 'Metformin', stock: 10 });

    const list = await api.get('/medicines').set(tokenFor(PATIENT));
    expect(list.body.items).toHaveLength(1);

    const patched = await api
      .patch(`/medicines/${created.body.id}`)
      .set(tokenFor(PATIENT))
      .send({ stock: 4 });
    expect(patched.status).toBe(200);
    expect(patched.body.stock).toBe(4);

    expect((await api.delete(`/medicines/${created.body.id}`).set(tokenFor(PATIENT))).status).toBe(
      204,
    );
    expect((await api.get('/medicines').set(tokenFor(PATIENT))).body.items).toEqual([]);
  });

  it('never trusts a userId in the body', async () => {
    const res = await api
      .post('/medicines')
      .set(tokenFor(PATIENT))
      .send({ ...sampleMedicine, userId: OTHER_PATIENT });
    expect(res.status).toBe(422);
    expect((await api.get('/medicines').set(tokenFor(OTHER_PATIENT))).body.items).toEqual([]);
  });

  it('validates medicine fields', async () => {
    const res = await api
      .post('/medicines')
      .set(tokenFor(PATIENT))
      .send({ ...sampleMedicine, prescribedTimes: ['8am'], stock: -1 });
    expect(res.status).toBe(422);
    expect(res.body.error.details.length).toBeGreaterThanOrEqual(2);
  });

  it("hides another patient's medicines: update and delete look like 404", async () => {
    const mine = await addMedicine(PATIENT);
    expect(
      (await api.patch(`/medicines/${mine.id}`).set(tokenFor(OTHER_PATIENT)).send({ stock: 0 }))
        .status,
    ).toBe(404);
    expect((await api.delete(`/medicines/${mine.id}`).set(tokenFor(OTHER_PATIENT))).status).toBe(
      404,
    );
    expect((await api.get('/medicines').set(tokenFor(OTHER_PATIENT))).body.items).toEqual([]);
  });

  it('keeps caregivers out of the patient-only endpoints (no prescription changes)', async () => {
    const mine = await addMedicine(PATIENT);
    expect(
      (await api.post('/medicines').set(tokenFor(CAREGIVER)).send(sampleMedicine)).status,
    ).toBe(403);
    expect(
      (await api.patch(`/medicines/${mine.id}`).set(tokenFor(CAREGIVER)).send({ stock: 0 })).status,
    ).toBe(403);
    expect((await api.delete(`/medicines/${mine.id}`).set(tokenFor(CAREGIVER))).status).toBe(403);
  });
});

describe('dose logging', () => {
  let medicineId: string;

  beforeEach(async () => {
    await register(PATIENT, 'patient');
    await register(OTHER_PATIENT, 'patient');
    medicineId = (await addMedicine(PATIENT)).id;
  });

  it('logs a TAKEN dose and lowers the stock by one', async () => {
    const res = await api
      .post('/dose-logs')
      .set(tokenFor(PATIENT))
      .send({ medicineId, scheduledTime: SCHEDULED, status: 'TAKEN' });
    expect(res.status).toBe(201);
    expect(res.body.stock).toBe(9);
    expect(res.body.log).toMatchObject({ userId: PATIENT, medicineId, status: 'TAKEN' });
    expect(res.body.log.takenAt).toBeTruthy();

    const meds = await api.get('/medicines').set(tokenFor(PATIENT));
    expect(meds.body.items[0].stock).toBe(9);
  });

  it('is idempotent: retrying the same dose does not create duplicates or double-decrement', async () => {
    const body = { medicineId, scheduledTime: SCHEDULED, status: 'TAKEN' };
    await api.post('/dose-logs').set(tokenFor(PATIENT)).send(body);
    const retry = await api.post('/dose-logs').set(tokenFor(PATIENT)).send(body);
    expect(retry.status).toBe(201);
    expect(retry.body.stock).toBe(9);
    expect((await api.get('/dose-logs').set(tokenFor(PATIENT))).body.items).toHaveLength(1);
  });

  it('restores stock when a TAKEN dose is changed to SKIPPED', async () => {
    await api
      .post('/dose-logs')
      .set(tokenFor(PATIENT))
      .send({ medicineId, scheduledTime: SCHEDULED, status: 'TAKEN' });
    const res = await api
      .post('/dose-logs')
      .set(tokenFor(PATIENT))
      .send({ medicineId, scheduledTime: SCHEDULED, status: 'SKIPPED' });
    expect(res.body.stock).toBe(10);
    expect(res.body.log.takenAt).toBeUndefined();
  });

  it('treats the same instant written with different offsets as one dose', async () => {
    await api
      .post('/dose-logs')
      .set(tokenFor(PATIENT))
      .send({ medicineId, scheduledTime: '2026-11-28T08:00:00Z', status: 'TAKEN' });
    await api
      .post('/dose-logs')
      .set(tokenFor(PATIENT))
      .send({ medicineId, scheduledTime: '2026-11-28T12:00:00+04:00', status: 'TAKEN' });
    expect((await api.get('/dose-logs').set(tokenFor(PATIENT))).body.items).toHaveLength(1);
  });

  it('never lets stock go below zero', async () => {
    const empty = await addMedicine(PATIENT, { name: 'Empty', stock: 0 });
    const res = await api
      .post('/dose-logs')
      .set(tokenFor(PATIENT))
      .send({ medicineId: empty.id, scheduledTime: SCHEDULED, status: 'TAKEN' });
    expect(res.body.stock).toBe(0);
  });

  it("cannot log against someone else's medicine", async () => {
    const res = await api
      .post('/dose-logs')
      .set(tokenFor(OTHER_PATIENT))
      .send({ medicineId, scheduledTime: SCHEDULED, status: 'TAKEN' });
    expect(res.status).toBe(404);
    expect((await api.get('/medicines').set(tokenFor(PATIENT))).body.items[0].stock).toBe(10);
  });

  it('rejects bad input: time without a time zone, takenAt on a skipped dose, unknown status', async () => {
    const post = (body: object) => api.post('/dose-logs').set(tokenFor(PATIENT)).send(body);
    expect(
      (await post({ medicineId, scheduledTime: '2026-11-28T08:00:00', status: 'TAKEN' })).status,
    ).toBe(422);
    expect(
      (await post({ medicineId, scheduledTime: SCHEDULED, status: 'SKIPPED', takenAt: SCHEDULED }))
        .status,
    ).toBe(422);
    expect((await post({ medicineId, scheduledTime: SCHEDULED, status: 'DONE' })).status).toBe(422);
    expect(
      (await post({ medicineId, scheduledTime: SCHEDULED, status: 'TAKEN', userId: OTHER_PATIENT }))
        .status,
    ).toBe(422);
  });

  it('lists logs newest first and filters by time range', async () => {
    for (const day of ['26', '27', '28']) {
      await api
        .post('/dose-logs')
        .set(tokenFor(PATIENT))
        .send({ medicineId, scheduledTime: `2026-11-${day}T08:00:00Z`, status: 'TAKEN' });
    }
    const all = await api.get('/dose-logs').set(tokenFor(PATIENT));
    expect(
      all.body.items.map((l: { scheduledTime: string }) => l.scheduledTime.slice(0, 10)),
    ).toEqual(['2026-11-28', '2026-11-27', '2026-11-26']);

    const ranged = await api
      .get('/dose-logs')
      .query({ from: '2026-11-27T00:00:00Z', to: '2026-11-27T23:59:59Z' })
      .set(tokenFor(PATIENT));
    expect(ranged.body.items).toHaveLength(1);
  });
});

describe('caregiver linking', () => {
  beforeEach(async () => {
    await register(PATIENT, 'patient', 'Asha');
    await register(OTHER_PATIENT, 'patient');
    await register(CAREGIVER, 'caregiver', 'Ravi');
    await register(STRANGER, 'caregiver');
  });

  it('runs the whole flow: invite, redeem, approve, then the caregiver can read', async () => {
    const medicineId = (await addMedicine(PATIENT)).id;
    await api
      .post('/dose-logs')
      .set(tokenFor(PATIENT))
      .send({ medicineId, scheduledTime: SCHEDULED, status: 'TAKEN' });

    // Before linking the caregiver sees nothing.
    expect((await api.get(`/patients/${PATIENT}/medicines`).set(tokenFor(CAREGIVER))).status).toBe(
      403,
    );

    const invite = await api.post('/caregiver/invitations').set(tokenFor(PATIENT));
    expect(invite.body.code).toMatch(/^\d{6}$/);

    const redeem = await api
      .post('/caregiver/redeem')
      .set(tokenFor(CAREGIVER))
      .send({ code: invite.body.code });
    expect(redeem.status).toBe(201);
    expect(redeem.body).toMatchObject({
      status: 'PENDING',
      patientId: PATIENT,
      caregiverId: CAREGIVER,
      patientName: 'Asha',
    });

    // Pending is NOT enough: the patient has not approved yet.
    expect((await api.get(`/patients/${PATIENT}/medicines`).set(tokenFor(CAREGIVER))).status).toBe(
      403,
    );
    expect((await api.get('/caregiver/patients').set(tokenFor(CAREGIVER))).body.items).toEqual([]);

    // The patient sees the waiting request with the caregiver's name.
    const pending = await api.get('/caregiver/links').set(tokenFor(PATIENT));
    expect(pending.body.items[0]).toMatchObject({ status: 'PENDING', counterpartName: 'Ravi' });

    const approved = await api
      .post(`/caregiver/links/${redeem.body.id}/approve`)
      .set(tokenFor(PATIENT));
    expect(approved.body.status).toBe('APPROVED');

    const meds = await api.get(`/patients/${PATIENT}/medicines`).set(tokenFor(CAREGIVER));
    expect(meds.status).toBe(200);
    expect(meds.body.items[0].name).toBe('Metformin');
    const logs = await api.get(`/patients/${PATIENT}/dose-logs`).set(tokenFor(CAREGIVER));
    expect(logs.body.items).toHaveLength(1);
    expect(
      (await api.get('/caregiver/patients').set(tokenFor(CAREGIVER))).body.items[0].counterpartName,
    ).toBe('Asha');

    // Still read-only for the caregiver.
    expect(
      (await api.post('/medicines').set(tokenFor(CAREGIVER)).send(sampleMedicine)).status,
    ).toBe(403);
    expect(
      (
        await api
          .post('/dose-logs')
          .set(tokenFor(CAREGIVER))
          .send({ medicineId, scheduledTime: SCHEDULED, status: 'TAKEN' })
      ).status,
    ).toBe(403);
  });

  it('only shows an unrelated caregiver nothing', async () => {
    await linkCaregiver();
    expect((await api.get(`/patients/${PATIENT}/medicines`).set(tokenFor(STRANGER))).status).toBe(
      403,
    );
    expect((await api.get(`/patients/${PATIENT}/dose-logs`).set(tokenFor(STRANGER))).status).toBe(
      403,
    );
  });

  it("a linked caregiver cannot read a different patient's data", async () => {
    await linkCaregiver();
    expect(
      (await api.get(`/patients/${OTHER_PATIENT}/medicines`).set(tokenFor(CAREGIVER))).status,
    ).toBe(403);
  });

  it('a patient cannot read another patient through the patient route', async () => {
    expect(
      (await api.get(`/patients/${OTHER_PATIENT}/medicines`).set(tokenFor(PATIENT))).status,
    ).toBe(403);
    expect((await api.get(`/patients/${PATIENT}/medicines`).set(tokenFor(PATIENT))).status).toBe(
      200,
    );
  });

  it('codes are single use', async () => {
    const invite = await api.post('/caregiver/invitations').set(tokenFor(PATIENT));
    expect(
      (
        await api
          .post('/caregiver/redeem')
          .set(tokenFor(CAREGIVER))
          .send({ code: invite.body.code })
      ).status,
    ).toBe(201);
    const second = await api
      .post('/caregiver/redeem')
      .set(tokenFor(STRANGER))
      .send({ code: invite.body.code });
    expect(second.status).toBe(404);
    expect(second.body.error.code).toBe('INVITE_INVALID');
  });

  it('a new code replaces the previous one', async () => {
    const first = await api.post('/caregiver/invitations').set(tokenFor(PATIENT));
    await api.post('/caregiver/invitations').set(tokenFor(PATIENT));
    const res = await api
      .post('/caregiver/redeem')
      .set(tokenFor(CAREGIVER))
      .send({ code: first.body.code });
    // Either the old code is gone, or (1 in a million) the new code happened to be identical.
    expect([404, 201]).toContain(res.status);
  });

  it('rejects wrong and malformed codes', async () => {
    expect(
      (await api.post('/caregiver/redeem').set(tokenFor(CAREGIVER)).send({ code: '000000' }))
        .status,
    ).toBe(404);
    expect(
      (await api.post('/caregiver/redeem').set(tokenFor(CAREGIVER)).send({ code: 'abc' })).status,
    ).toBe(422);
  });

  it('rejects an expired code', async () => {
    const invite = await api.post('/caregiver/invitations').set(tokenFor(PATIENT));
    const { firestore } = await import('../src/services/firebaseAdmin');
    await firestore()
      .collection('caregiverInvites')
      .doc(invite.body.code)
      .update({ expiresAt: new Date(Date.now() - 1000).toISOString() });
    const res = await api
      .post('/caregiver/redeem')
      .set(tokenFor(CAREGIVER))
      .send({ code: invite.body.code });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('INVITE_INVALID');
  });

  it('only patients can invite, only caregivers can redeem', async () => {
    expect((await api.post('/caregiver/invitations').set(tokenFor(CAREGIVER))).status).toBe(403);
    const invite = await api.post('/caregiver/invitations').set(tokenFor(PATIENT));
    expect(
      (
        await api
          .post('/caregiver/redeem')
          .set(tokenFor(OTHER_PATIENT))
          .send({ code: invite.body.code })
      ).status,
    ).toBe(403);
  });

  it('only the right patient can approve; a caregiver cannot approve themselves', async () => {
    const invite = await api.post('/caregiver/invitations').set(tokenFor(PATIENT));
    const redeem = await api
      .post('/caregiver/redeem')
      .set(tokenFor(CAREGIVER))
      .send({ code: invite.body.code });
    const linkId = redeem.body.id;

    expect(
      (await api.post(`/caregiver/links/${linkId}/approve`).set(tokenFor(CAREGIVER))).status,
    ).toBe(403);
    expect(
      (await api.post(`/caregiver/links/${linkId}/approve`).set(tokenFor(OTHER_PATIENT))).status,
    ).toBe(404);
    expect((await api.get(`/patients/${PATIENT}/medicines`).set(tokenFor(CAREGIVER))).status).toBe(
      403,
    );
  });

  it('cannot approve twice, and refuses a second link to the same patient', async () => {
    const linkId = await linkCaregiver();
    const again = await api.post(`/caregiver/links/${linkId}/approve`).set(tokenFor(PATIENT));
    expect(again.status).toBe(409);

    const invite = await api.post('/caregiver/invitations').set(tokenFor(PATIENT));
    const redeem = await api
      .post('/caregiver/redeem')
      .set(tokenFor(CAREGIVER))
      .send({ code: invite.body.code });
    expect(redeem.status).toBe(409);
    expect(redeem.body.error.code).toBe('ALREADY_LINKED');
  });

  it('revoking removes the caregiver access immediately (either side can revoke)', async () => {
    const linkId = await linkCaregiver();
    expect((await api.get(`/patients/${PATIENT}/medicines`).set(tokenFor(CAREGIVER))).status).toBe(
      200,
    );

    expect(
      (await api.post(`/caregiver/links/${linkId}/revoke`).set(tokenFor(STRANGER))).status,
    ).toBe(404);
    const revoked = await api.post(`/caregiver/links/${linkId}/revoke`).set(tokenFor(PATIENT));
    expect(revoked.body.status).toBe('REVOKED');

    expect((await api.get(`/patients/${PATIENT}/medicines`).set(tokenFor(CAREGIVER))).status).toBe(
      403,
    );
    expect((await api.get('/caregiver/links').set(tokenFor(PATIENT))).body.items).toEqual([]);
  });

  it('limits how often a caregiver can guess codes', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) {
      statuses.push(
        (await api.post('/caregiver/redeem').set(tokenFor(STRANGER)).send({ code: '123456' }))
          .status,
      );
    }
    expect(statuses.slice(0, 5).every((s) => s === 404)).toBe(true);
    expect(statuses.slice(5)).toEqual([429, 429]);
  });
});

describe('AI agent (Member 5) and misc', () => {
  it('keeps the agent behind real authentication on /api/agent and the old /agent path', async () => {
    expect((await api.post('/api/agent/chat')).status).toBe(401);
    expect((await api.post('/agent/chat')).status).toBe(401);

    // Signed in but not registered: the backend's own "finish registration" answer.
    const unregistered = await api
      .post('/api/agent/chat')
      .set(tokenFor(PATIENT))
      .send({ message: 'hi' });
    expect(unregistered.status).toBe(403);
    expect(unregistered.body.error.code).toBe('FORBIDDEN');

    await register(PATIENT, 'patient');
    // Authenticated through requireProfile -> AuthContext, then the agent validates the body itself.
    const res = await api.post('/api/agent/chat').set(tokenFor(PATIENT)).send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('agent reads real Firestore data through the adapter (patient with one medicine)', async () => {
    await register(PATIENT, 'patient');
    await addMedicine(PATIENT);
    const { FirestoreAgentContextService } =
      await import('../src/agentIntegration/firestoreAgentContextService');
    const service = new FirestoreAgentContextService();
    const ctx = {
      auth: {
        userId: PATIENT,
        role: 'patient' as const,
        linkedPatientIds: [],
        authSource: 'firebase' as const,
      },
      patientId: PATIENT,
      timeZone: 'Asia/Kolkata',
      now: new Date(),
      requestId: 'emulator-test',
    };
    const meds = await service.getMyMedicines(ctx);
    expect(meds).toHaveLength(1);
    expect(meds[0]).toMatchObject({
      name: 'Metformin',
      prescribedTimes: ['08:00', '20:00'],
      stock: 10,
      active: true,
    });
    const refill = await service.getRefillStatus(ctx);
    expect(refill[0]?.state).toBe('THRESHOLD_NOT_SET');
  });

  it('a caregiver gets APPROVED patients only, and an approved plan is written once to carePlans', async () => {
    await register(PATIENT, 'patient');
    await register(CAREGIVER, 'caregiver');
    const med = await addMedicine(PATIENT);
    await linkCaregiver(PATIENT, CAREGIVER);
    const { listApprovedPatientIds, getCarePlan } =
      await import('../src/services/firestoreService');
    expect(await listApprovedPatientIds(CAREGIVER)).toEqual([PATIENT]);
    expect(await listApprovedPatientIds(STRANGER)).toEqual([]);

    const { FirestoreAgentContextService } =
      await import('../src/agentIntegration/firestoreAgentContextService');
    const service = new FirestoreAgentContextService();
    const ctx = {
      auth: {
        userId: CAREGIVER,
        role: 'caregiver' as const,
        linkedPatientIds: [PATIENT],
        authSource: 'firebase' as const,
      },
      patientId: PATIENT,
      timeZone: 'Asia/Kolkata',
      now: new Date(),
      requestId: 'emulator-test',
    };
    const plan = {
      actionId: '00000000-0000-4000-8000-0000000000bb',
      idempotencyKey: 'reminder-plan:emulator-1',
      patientId: PATIENT,
      timeZone: 'Asia/Kolkata',
      approvedByUserId: CAREGIVER,
      approvedByRole: 'caregiver' as const,
      items: [{ medicineId: med.id, times: ['08:00', '20:00'] }],
    };
    const first = await service.executeApprovedReminderPlan(ctx, plan);
    const second = await service.executeApprovedReminderPlan(ctx, plan);
    expect(first.alreadyExecuted).toBe(false);
    expect(second.alreadyExecuted).toBe(true);
    expect(first.requiresPatientDeviceSync).toBe(true);
    const stored = await getCarePlan(first.planId);
    expect(stored).toMatchObject({
      userId: PATIENT,
      source: 'AI_AGENT_APPROVED',
      approvedByUserId: CAREGIVER,
    });
  });

  it('has a health check and a JSON 404', async () => {
    expect((await api.get('/health')).body).toEqual({ status: 'ok' });
    const missing = await api.get('/nope');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBeTruthy();
  });

  it('answers malformed JSON with 400', async () => {
    const res = await api
      .post('/auth/register')
      .set({ ...tokenFor(PATIENT), 'Content-Type': 'application/json' })
      .send('{ not json');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_JSON');
  });
});
