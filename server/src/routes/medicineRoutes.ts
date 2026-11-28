import { Router } from 'express';

import { requireProfile, requireRole } from '../middleware/authMiddleware';
import {
  authorizePatientAccess,
  createMedicine,
  deleteMedicine,
  listDoseLogs,
  listMedicines,
  logDose,
  updateMedicine,
} from '../services/firestoreService';
import {
  doseLogQuerySchema,
  doseLogSchema,
  idParam,
  medicineCreateSchema,
  medicinePatchSchema,
  parse,
} from '../validation';

export const medicineRouter = Router();

// ---- A patient's own medicines. The patient id is ALWAYS the token's uid, never a request value. ----

medicineRouter.get('/medicines', requireProfile, requireRole('patient'), async (req, res) => {
  res.json({ items: await listMedicines(req.profile!.uid) });
});

medicineRouter.post('/medicines', requireProfile, requireRole('patient'), async (req, res) => {
  const input = parse(medicineCreateSchema, req.body);
  res.status(201).json(await createMedicine(req.profile!.uid, input));
});

medicineRouter.patch(
  '/medicines/:medicineId',
  requireProfile,
  requireRole('patient'),
  async (req, res) => {
    const patch = parse(medicinePatchSchema, req.body);
    res.json(await updateMedicine(req.profile!.uid, parse(idParam, req.params.medicineId), patch));
  },
);

medicineRouter.delete(
  '/medicines/:medicineId',
  requireProfile,
  requireRole('patient'),
  async (req, res) => {
    await deleteMedicine(req.profile!.uid, parse(idParam, req.params.medicineId));
    res.status(204).end();
  },
);

// ---- Dose logs ----

medicineRouter.post('/dose-logs', requireProfile, requireRole('patient'), async (req, res) => {
  const input = parse(doseLogSchema, req.body);
  res.status(201).json(await logDose(req.profile!.uid, input));
});

medicineRouter.get('/dose-logs', requireProfile, requireRole('patient'), async (req, res) => {
  const query = parse(doseLogQuerySchema, req.query);
  res.json({ items: await listDoseLogs(req.profile!.uid, query) });
});

// ---- Read access to a specific patient: the patient themself or an APPROVED caregiver ----

medicineRouter.get('/patients/:patientId/medicines', requireProfile, async (req, res) => {
  const patientId = parse(idParam, req.params.patientId);
  await authorizePatientAccess(req.profile!, patientId);
  res.json({ items: await listMedicines(patientId) });
});

medicineRouter.get('/patients/:patientId/dose-logs', requireProfile, async (req, res) => {
  const patientId = parse(idParam, req.params.patientId);
  await authorizePatientAccess(req.profile!, patientId);
  const query = parse(doseLogQuerySchema, req.query);
  res.json({ items: await listDoseLogs(patientId, query) });
});
