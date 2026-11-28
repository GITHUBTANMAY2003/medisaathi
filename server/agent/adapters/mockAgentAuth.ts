/**
 * ╔══════════════════════════════════════════════════════════════════════════════╗
 * ║  DEVELOPMENT / TEST ONLY — THIS IS NOT AUTHENTICATION.                         ║
 * ║  It trusts a header to pick one of the synthetic fixture identities.          ║
 * ║  It runs ONLY when NODE_ENV is explicitly development/test AND             ║
 * ║  AGENT_AUTH_MODE=mock. Unset NODE_ENV is refused (fail closed).               ║
 * ╚══════════════════════════════════════════════════════════════════════════════╝
 *
 * External Adapter Layer. Replaced at INTEGRATION POINT 2 (routes/agentRoutes.ts) by Member 4's
 * Firebase ID-token middleware plus a mapper that builds the same AuthContext.
 *
 * Identity selection: header `X-Mock-User-Id: <fixture user id>`.
 *  - Only ids from the synthetic fixtures are accepted (allowlist); anything else → 401.
 *  - The request body is never read for identity.
 *  - role comes from the fixture profile; linkedPatientIds only from APPROVED fixture links.
 */
import type { NextFunction, Request, RequestHandler, Response } from 'express';

import '../http/expressAugmentation';
import type { AuthContext } from '../core/agent.types';
import { AgentConfigError, AgentError } from '../core/errors';
import { FIXTURE_IDS, fixtureCaregiverLinks, fixtureUsers } from './mock/fixtures';

export const MOCK_USER_HEADER = 'x-mock-user-id';

/** Deterministic test identities. */
export const MOCK_IDENTITIES = {
  /** Patient with 4 active medicines. */
  patient: FIXTURE_IDS.patientRamesh,
  /** Caregiver with an APPROVED link to Ramesh only. */
  caregiver: FIXTURE_IDS.caregiverPriya,
  /** Patient with no medicines. */
  patientWithoutMedicines: FIXTURE_IDS.patientGopal,
  /** Caregiver with no approved links. */
  unlinkedCaregiver: FIXTURE_IDS.caregiverMeera,
} as const;

const ID_SHAPE = /^[a-z0-9-]{1,64}$/;

export interface MockAuthEnv {
  NODE_ENV?: string | undefined;
  AGENT_AUTH_MODE?: string | undefined;
}

/** Throws unless mock auth is explicitly enabled in development or test. Fail closed. */
export function assertMockAuthAllowed(env: MockAuthEnv): void {
  if (env.NODE_ENV === 'production') {
    throw new AgentConfigError('mockAgentAuth must never run with NODE_ENV=production');
  }
  if (env.NODE_ENV !== 'development' && env.NODE_ENV !== 'test') {
    throw new AgentConfigError(
      'mockAgentAuth requires NODE_ENV=development or NODE_ENV=test to be set explicitly',
    );
  }
  if (env.AGENT_AUTH_MODE !== 'mock') {
    throw new AgentConfigError('mockAgentAuth requires AGENT_AUTH_MODE=mock');
  }
}

/** Builds the AuthContext for a fixture user, or null if the id is not an allowed test identity. */
export function buildMockAuthContext(userId: string): AuthContext | null {
  const user = fixtureUsers.find((u) => u.id === userId);
  if (!user) {
    return null;
  }
  const linkedPatientIds =
    user.role === 'caregiver'
      ? fixtureCaregiverLinks
          .filter((l) => l.caregiverId === user.id && l.status === 'APPROVED')
          .map((l) => l.patientId)
      : [];
  return Object.freeze({
    userId: user.id,
    role: user.role,
    linkedPatientIds: Object.freeze([...linkedPatientIds]),
    authSource: 'mock' as const,
  });
}

export interface MockAgentAuthOptions {
  env: MockAuthEnv;
  /** Optional logger for the startup banner (defaults to console.warn). */
  warn?: (message: string) => void;
}

/** DEVELOPMENT/TEST ONLY middleware that sets req.user from the X-Mock-User-Id header. */
export function createMockAgentAuth(options: MockAgentAuthOptions): RequestHandler {
  assertMockAuthAllowed(options.env); // refuse to even construct in production
  (options.warn ?? console.warn)(
    '[agent] MOCK AUTH ENABLED — DEVELOPMENT/TEST ONLY. Do not deploy.',
  );

  return function mockAgentAuth(req: Request, res: Response, next: NextFunction): void {
    // Re-checked per request so a runtime env change still fails closed.
    try {
      assertMockAuthAllowed(options.env);
    } catch {
      next(new AgentError('MOCK_AUTH_DISABLED', 'mock auth used while disabled'));
      return;
    }

    res.setHeader('X-Agent-Auth-Mode', 'mock');
    delete req.user; // never trust anything set upstream

    const header = req.get(MOCK_USER_HEADER);
    const userId = typeof header === 'string' ? header.trim() : '';
    const auth = ID_SHAPE.test(userId) ? buildMockAuthContext(userId) : null;
    if (!auth) {
      next(new AgentError('UNAUTHENTICATED', 'missing or unknown mock identity'));
      return;
    }

    req.user = auth;
    next();
  };
}
