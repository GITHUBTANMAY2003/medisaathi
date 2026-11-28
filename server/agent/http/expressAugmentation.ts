/**
 * Adds the verified identity to Express requests: `req.user` is an AuthContext.
 *
 * Set ONLY by an auth middleware (mockAgentAuth now, Member 4's middleware + mapper later).
 * Integration note: if Member 4 also augments `req.user`, agree on one owner (INTEGRATION_NOTES.md).
 */
import type { AuthContext } from '../core/agent.types';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthContext;
    }
  }
}

export {};
