/**
 * Turns the result of Member 6's authenticateCaregiver() into what the caregiver gate shows.
 * Owner: Member 1. Kept separate from the layout so it can be tested without the native prompt.
 */

export const NOT_SET_UP_MESSAGE =
  'Set up a fingerprint or screen lock on this phone to open the caregiver area.';
export const DEFAULT_FAILURE_MESSAGE = "We couldn't confirm it's you.";

export type GateFailure = {
  kind: 'failed' | 'not-set-up';
  message: string;
};

// Words that mean the phone has no fingerprint/face or screen lock set up. Includes
// expo-local-authentication's error codes (not_enrolled, passcode_not_set, not_available).
const NOT_SET_UP_PATTERN =
  /not[\s_-]?enrol|not[\s_-]?set[\s_-]?up|passcode[\s_-]?not[\s_-]?set|not[\s_-]?available|unavailable|no (biometric|fingerprint|hardware|screen lock|passcode)|screen lock|device lock/i;

// A bare code such as "user_cancel" or "lockout" is not a sentence a person can understand.
const ERROR_CODE_PATTERN = /^[a-z0-9_]+$/i;

/**
 * Message for a failed check: the "set up a lock" text, the service's own error if it is a
 * readable sentence, or a default.
 */
export function describeGateFailure(error: string | undefined): GateFailure {
  const text = error?.trim();
  if (text && NOT_SET_UP_PATTERN.test(text)) {
    return { kind: 'not-set-up', message: NOT_SET_UP_MESSAGE };
  }
  if (!text || ERROR_CODE_PATTERN.test(text)) {
    return { kind: 'failed', message: DEFAULT_FAILURE_MESSAGE };
  }
  return { kind: 'failed', message: text };
}
