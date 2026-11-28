/**
 * Core AI Engine — deadline helpers.
 *
 * Bounds waiting on work the server cannot cancel (SDK calls, adapter calls), so one hung
 * dependency can never hang a request forever.
 */
import { AgentError } from './errors';

/** Rejects with signal.reason as soon as `signal` aborts, even if `promise` ignores the signal. */
export function raceAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    return Promise.reject(signal.reason);
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

const DEADLINE_MESSAGE = 'deadline exceeded';

/** True for errors produced by withTimeout (the operation's real outcome is unknown). */
export const isDeadlineError = (error: unknown): boolean =>
  error instanceof AgentError && error.message === DEADLINE_MESSAGE;

/** Rejects with AgentError(code) if `promise` has not settled within `ms`. */
export function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  code: 'DATA_SOURCE_UNAVAILABLE' | 'LLM_TIMEOUT',
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new AgentError(code, DEADLINE_MESSAGE)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
