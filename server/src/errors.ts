import type { ErrorRequestHandler, RequestHandler } from 'express';

import type { ApiErrorBody } from '../../src/types/medisaathi';

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const unauthenticated = (message = 'Sign in again.') =>
  new AppError(401, 'UNAUTHENTICATED', message);
export const forbidden = (message = 'You are not allowed to do that.') =>
  new AppError(403, 'FORBIDDEN', message);
export const notFound = (message = 'Not found.', code = 'NOT_FOUND') =>
  new AppError(404, code, message);
export const conflict = (message: string, code = 'CONFLICT') => new AppError(409, code, message);
export const validation = (details: unknown, message = 'Invalid request.') =>
  new AppError(422, 'VALIDATION_ERROR', message, details);

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(notFound('Route not found.', 'ROUTE_NOT_FOUND'));
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    const body: ApiErrorBody = {
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined && { details: err.details }),
      },
    };
    res.status(err.status).json(body);
    return;
  }

  // express.json() throws this for malformed JSON bodies.
  if (err && typeof err === 'object' && (err as { type?: string }).type === 'entity.parse.failed') {
    res
      .status(400)
      .json({ error: { code: 'BAD_JSON', message: 'Request body is not valid JSON.' } });
    return;
  }

  // Never leak internals to the client.
  console.error('Unhandled error:', err);
  res
    .status(500)
    .json({ error: { code: 'INTERNAL', message: 'Something went wrong on our side.' } });
};
