import type { Request, RequestHandler } from 'express';

import type { UserRole } from '../../../src/types/medisaathi';
import { forbidden, unauthenticated } from '../errors';
import { adminAuth } from '../services/firebaseAdmin';
import { getUserProfile } from '../services/firestoreService';

export interface AuthContext {
  uid: string;
  email?: string;
}

export interface CallerProfile {
  uid: string;
  role: UserRole;
  name: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by requireAuth: the identity proven by a valid Firebase ID token. */
      auth?: AuthContext;
      /** Set by requireProfile: the caller's role and name, read from Firestore (never from the client). */
      profile?: CallerProfile;
    }
  }
}

type TokenVerifier = (idToken: string) => Promise<AuthContext>;

const verifyWithFirebase: TokenVerifier = async (idToken) => {
  const decoded = await adminAuth().verifyIdToken(idToken);
  return { uid: decoded.uid, ...(decoded.email ? { email: decoded.email } : {}) };
};

let verifier: TokenVerifier = verifyWithFirebase;

/** Tests only. */
export function setTokenVerifier(custom: TokenVerifier | null): void {
  verifier = custom ?? verifyWithFirebase;
}

async function authenticate(req: Request): Promise<AuthContext> {
  const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') ?? '');
  if (!match?.[1]) throw unauthenticated('Missing sign-in token.');
  try {
    return await verifier(match[1].trim());
  } catch (err) {
    // The client only sees a generic message. The real reason goes to the server log (never the token).
    console.warn(`[auth] token rejected: ${err instanceof Error ? err.message : String(err)}`);
    throw unauthenticated('Your sign-in has expired. Please sign in again.');
  }
}

/** Requires a valid Firebase ID token: "Authorization: Bearer <idToken>". */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    req.auth = await authenticate(req);
    next();
  } catch (err) {
    next(err);
  }
};

/** requireAuth plus a profile: loads the caller's role from Firestore. */
export const requireProfile: RequestHandler = async (req, _res, next) => {
  try {
    req.auth = await authenticate(req);
    const profile = await getUserProfile(req.auth.uid);
    if (!profile) throw forbidden('Finish registration first: POST /auth/register.');
    req.profile = { uid: req.auth.uid, role: profile.role, name: profile.name };
    next();
  } catch (err) {
    next(err);
  }
};

/** Use after requireProfile. The role always comes from Firestore, never from the request. */
export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.profile || !roles.includes(req.profile.role)) {
      next(forbidden(`This action is for ${roles.join(' or ')} accounts only.`));
      return;
    }
    next();
  };
}
