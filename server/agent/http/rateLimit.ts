/**
 * HTTP layer — per-identity fixed-window rate limiting (runs AFTER auth, keyed by req.user.userId).
 *
 * Protects Gemini cost and the action store from one account flooding the API.
 * In-memory: per process only, reset on restart. Behind several instances the effective limit is
 * multiplied by the instance count; use a shared limiter (e.g. Redis) or gateway limits in production.
 */
import type { NextFunction, Request, RequestHandler, Response } from 'express';

import '../http/expressAugmentation';
import { AgentError } from '../core/errors';

export interface RateLimitOptions {
  /** Requests allowed per window per user. 0 disables the limiter. */
  max: number;
  windowMs: number;
  now?: () => number;
  /** Upper bound on tracked users; oldest windows are dropped first. */
  maxTrackedKeys?: number;
}

export function createRateLimiter(options: RateLimitOptions): RequestHandler {
  const now = options.now ?? Date.now;
  const maxKeys = options.maxTrackedKeys ?? 10_000;
  const windows = new Map<string, { start: number; count: number }>();

  return function agentRateLimit(req: Request, res: Response, next: NextFunction): void {
    if (options.max <= 0) {
      next();
      return;
    }
    const key = req.user?.userId;
    if (!key) {
      next(new AgentError('UNAUTHENTICATED', 'rate limiter reached without identity'));
      return;
    }

    const t = now();
    let entry = windows.get(key);
    if (!entry || t - entry.start >= options.windowMs) {
      windows.delete(key);
      entry = { start: t, count: 0 };
      windows.set(key, entry);
      while (windows.size > maxKeys) {
        windows.delete(windows.keys().next().value as string);
      }
    }

    entry.count += 1;
    if (entry.count > options.max) {
      res.setHeader(
        'Retry-After',
        String(Math.max(1, Math.ceil((entry.start + options.windowMs - t) / 1000))),
      );
      next(new AgentError('RATE_LIMITED', 'per-user request limit reached'));
      return;
    }
    next();
  };
}
