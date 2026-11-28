/**
 * INTEGRATION POINT 2 (real implementation): turns the backend's verified Firebase identity into the
 * AI agent's AuthContext on req.user.
 *
 * 1. requireProfile verifies "Authorization: Bearer <Firebase ID token>" and loads the role from
 *    Firestore (users/{uid}.role), never from the request.
 * 2. Caregivers get linkedPatientIds = patients with an APPROVED link. Patients get [].
 * 3. req.user = { userId, role, linkedPatientIds, authSource: 'firebase' }.
 *
 * Ownership: the backend keeps req.auth and req.profile; the agent owns req.user. Nothing collides.
 * Errors keep the backend's meaning: 401 UNAUTHENTICATED, 403 FORBIDDEN ("finish registration first").
 */
import type { NextFunction, Request, RequestHandler, Response } from 'express';

import '../../agent/http/expressAugmentation';
import type { AuthContext } from '../../agent/core/agent.types';
import { AgentError } from '../../agent/core/errors';
import { AppError } from '../errors';
import { requireProfile } from '../middleware/authMiddleware';
import { listApprovedPatientIds } from '../services/firestoreService';

export interface AgentAuthDeps {
  /** Sets req.profile from a verified token. Defaults to the backend's requireProfile. */
  authenticateProfile?: RequestHandler;
  /** APPROVED patient ids for a caregiver. Defaults to firestoreService.listApprovedPatientIds. */
  listApprovedPatientIds?: (caregiverId: string) => Promise<string[]>;
}

export function createAgentAuthMiddleware(deps: AgentAuthDeps = {}): RequestHandler {
  const authenticate = deps.authenticateProfile ?? requireProfile;
  const approvedPatients = deps.listApprovedPatientIds ?? listApprovedPatientIds;

  return (req: Request, res: Response, next: NextFunction) => {
    const afterProfile = (err?: unknown): void => {
      if (err !== undefined && err !== null) {
        forwardAuthError(err, res, next);
        return;
      }
      void buildAuthContext(req, approvedPatients).then(
        (user) => {
          req.user = user;
          next();
        },
        (error: unknown) => next(error),
      );
    };
    Promise.resolve(authenticate(req, res, afterProfile)).catch(afterProfile);
  };
}

async function buildAuthContext(
  req: Request,
  approvedPatients: (caregiverId: string) => Promise<string[]>,
): Promise<AuthContext> {
  const profile = req.profile;
  if (!profile) throw new AgentError('UNAUTHENTICATED', 'profile missing after requireProfile');
  let linkedPatientIds: string[] = [];
  if (profile.role === 'caregiver') {
    try {
      linkedPatientIds = await approvedPatients(profile.uid);
    } catch (error) {
      console.error(
        `[agent-auth] approved links lookup failed: ${error instanceof Error ? error.name : typeof error}`,
      );
      throw new AgentError('DATA_SOURCE_UNAVAILABLE', 'could not load caregiver links');
    }
  }
  return { userId: profile.uid, role: profile.role, linkedPatientIds, authSource: 'firebase' };
}

/**
 * The agent router's error handler only understands AgentError. Backend auth errors are translated
 * so the client sees the same codes it already handles for the rest of the API.
 */
function forwardAuthError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof AppError) {
    if (err.status === 401) {
      next(new AgentError('UNAUTHENTICATED', 'token missing or rejected'));
      return;
    }
    // e.g. 403 "Finish registration first: POST /auth/register." Keep the backend's code and message.
    const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : undefined;
    res.status(err.status).json({
      error: { code: err.code, message: err.message, ...(requestId ? { requestId } : {}) },
    });
    return;
  }
  // Firestore unreachable while loading the profile, etc.
  console.error(
    `[agent-auth] profile lookup failed: ${err instanceof Error ? err.name : typeof err}`,
  );
  next(new AgentError('DATA_SOURCE_UNAVAILABLE', 'could not load the caller profile'));
}
