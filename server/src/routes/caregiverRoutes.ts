import { Router } from 'express';

import { requireProfile, requireRole } from '../middleware/authMiddleware';
import { rateLimitPerUser } from '../middleware/rateLimit';
import {
  approveLink,
  createInvitation,
  listLinksForUser,
  redeemInvitation,
  revokeLink,
} from '../services/firestoreService';
import { idParam, parse, redeemSchema } from '../validation';

export const caregiverRouter = Router();

// Linking flow:
// 1. Patient:   POST /caregiver/invitations         -> 6-digit code, valid for a few minutes, single use
// 2. Caregiver: POST /caregiver/redeem {code}       -> link is PENDING
// 3. Patient:   POST /caregiver/links/:id/approve   -> link is APPROVED (caregiver can now read)
// Either side: POST /caregiver/links/:id/revoke     -> link is REVOKED

caregiverRouter.post(
  '/invitations',
  requireProfile,
  requireRole('patient'),
  rateLimitPerUser(10, 60 * 60_000),
  async (req, res) => {
    res.status(201).json(await createInvitation(req.profile!.uid));
  },
);

caregiverRouter.post(
  '/redeem',
  requireProfile,
  requireRole('caregiver'),
  rateLimitPerUser(5, 10 * 60_000),
  async (req, res) => {
    const { code } = parse(redeemSchema, req.body);
    res.status(201).json(await redeemInvitation(req.profile!.uid, code));
  },
);

/** Links of the signed-in user (patient: their caregivers, caregiver: their patients). */
caregiverRouter.get('/links', requireProfile, async (req, res) => {
  res.json({ items: await listLinksForUser(req.profile!.uid, req.profile!.role) });
});

/** Caregiver home: the patients this caregiver may see. */
caregiverRouter.get('/patients', requireProfile, requireRole('caregiver'), async (req, res) => {
  const items = await listLinksForUser(req.profile!.uid, 'caregiver');
  res.json({ items: items.filter((link) => link.status === 'APPROVED') });
});

caregiverRouter.post(
  '/links/:linkId/approve',
  requireProfile,
  requireRole('patient'),
  async (req, res) => {
    res.json(await approveLink(req.profile!.uid, parse(idParam, req.params.linkId)));
  },
);

caregiverRouter.post('/links/:linkId/revoke', requireProfile, async (req, res) => {
  res.json(await revokeLink(req.profile!.uid, parse(idParam, req.params.linkId)));
});
