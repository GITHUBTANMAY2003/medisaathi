import type { RequestHandler } from 'express';

import { AppError } from '../errors';

/**
 * Tiny in-memory limiter keyed by the signed-in user. Good enough for the demo (one server
 * process). For real deployments use a shared store such as Redis.
 */
const allLimiters: Map<string, number[]>[] = [];

/** Tests only: forget all recorded attempts. */
export function resetRateLimits(): void {
  allLimiters.forEach((hits) => hits.clear());
}

export function rateLimitPerUser(maxRequests: number, windowMs: number): RequestHandler {
  const hits = new Map<string, number[]>();
  allLimiters.push(hits);

  return (req, _res, next) => {
    const key = req.auth?.uid ?? req.ip ?? 'anonymous';
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((time) => now - time < windowMs);
    if (recent.length >= maxRequests) {
      next(new AppError(429, 'RATE_LIMITED', 'Too many tries. Please wait a few minutes.'));
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}
