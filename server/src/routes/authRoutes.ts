import { Router } from 'express';

import { notFound } from '../errors';
import { requireAuth, requireProfile } from '../middleware/authMiddleware';
import { createUserProfile, getUserProfile, updateUserProfile } from '../services/firestoreService';
import { parse, profilePatchSchema, registerSchema } from '../validation';

export const authRouter = Router();

/**
 * Call once right after Firebase sign-up. The user id comes from the verified token, so
 * nobody can create a profile for someone else. `role` only chooses which kind of account
 * this is; it never grants access to anyone's data (caregiver links do that).
 */
authRouter.post('/register', requireAuth, async (req, res) => {
  const body = parse(registerSchema, req.body);
  const profile = await createUserProfile(req.auth!.uid, body);
  res.status(201).json(profile);
});

/** 404 PROFILE_NOT_FOUND means "signed in but not registered yet": call POST /auth/register. */
authRouter.get('/me', requireAuth, async (req, res) => {
  const profile = await getUserProfile(req.auth!.uid);
  if (!profile) throw notFound('No profile yet. Register first.', 'PROFILE_NOT_FOUND');
  res.json(profile);
});

/** Only name and language can change. Role and linked patient are never editable here. */
authRouter.patch('/me', requireProfile, async (req, res) => {
  const patch = parse(profilePatchSchema, req.body);
  res.json(await updateUserProfile(req.profile!.uid, patch));
});
