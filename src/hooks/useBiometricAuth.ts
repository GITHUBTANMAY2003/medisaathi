import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import {
  authenticateCaregiver,
  cancelCaregiverAuthentication,
  isBiometricAvailable,
  type BiometricAvailability,
  type BiometricOutcome,
  type BiometricResult,
} from '@/services/biometricService';

/** Default background duration (60 seconds) after which caregiver area locks again. */
export const DEFAULT_REAUTH_TIMEOUT_MS = 60_000;

export type UseBiometricAuthOptions = {
  /** Milliseconds in background before requiring biometric re-authentication. */
  reauthTimeoutMs?: number;
  /** Optional callback fired when background timeout expires and lock resets. */
  onRequireReauth?: () => void;
};

export type UseBiometricAuthResult = {
  isAvailable: boolean;
  isEnrolled: boolean;
  hardwareAvailable: boolean;
  isChecking: boolean;
  isAuthenticating: boolean;
  isAuthenticated: boolean;
  availability: BiometricAvailability | null;
  lastOutcome: BiometricOutcome | null;
  error: string | null;
  authenticate: () => Promise<BiometricResult>;
  refreshAvailability: () => Promise<BiometricAvailability>;
  reset: () => void;
};

function normalizeAppState(state: string | null | undefined): AppStateStatus {
  if (
    state === 'active' ||
    state === 'background' ||
    state === 'inactive' ||
    state === 'extension'
  ) {
    return state;
  }
  return 'unknown';
}

/**
 * Reusable biometric hook for caregiver protection. Owner: Member 6.
 * Exposes availability/enrolment state, temporary authentication status,
 * and automatic lock reset after backgrounding beyond `reauthTimeoutMs`.
 */
export function useBiometricAuth(options: UseBiometricAuthOptions = {}): UseBiometricAuthResult {
  const { reauthTimeoutMs = DEFAULT_REAUTH_TIMEOUT_MS, onRequireReauth } = options;

  const [availability, setAvailability] = useState<BiometricAvailability | null>(null);
  const [isChecking, setIsChecking] = useState(true);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<BiometricOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const authenticatedRef = useRef(false);
  const backgroundedAtRef = useRef<number | null>(null);
  const appStateRef = useRef<AppStateStatus>(normalizeAppState(AppState.currentState));
  const onRequireReauthRef = useRef(onRequireReauth);

  useEffect(() => {
    onRequireReauthRef.current = onRequireReauth;
  }, [onRequireReauth]);

  const refreshAvailability = useCallback(async (): Promise<BiometricAvailability> => {
    setIsChecking(true);
    const next = await isBiometricAvailable();
    if (mountedRef.current) {
      setAvailability(next);
      setIsChecking(false);
    }
    return next;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    isBiometricAvailable().then((next) => {
      if (!cancelled && mountedRef.current) {
        setAvailability(next);
        setIsChecking(false);
      }
    });

    return () => {
      cancelled = true;
      mountedRef.current = false;
      if (inFlightRef.current) {
        void cancelCaregiverAuthentication();
      }
    };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const previousState = appStateRef.current;
      appStateRef.current = nextState;

      // Ignore transient focus changes while the system biometric dialog itself is open.
      if (inFlightRef.current) {
        return;
      }

      if (nextState === 'background') {
        backgroundedAtRef.current = Date.now();
        return;
      }

      if (previousState !== 'active' && nextState === 'active') {
        const backgroundedAt = backgroundedAtRef.current;
        backgroundedAtRef.current = null;
        if (
          authenticatedRef.current &&
          backgroundedAt !== null &&
          Date.now() - backgroundedAt >= reauthTimeoutMs
        ) {
          authenticatedRef.current = false;
          setIsAuthenticated(false);
          setLastOutcome(null);
          onRequireReauthRef.current?.();
        }
      }
    });

    return () => subscription.remove();
  }, [reauthTimeoutMs]);

  const authenticate = useCallback(async (): Promise<BiometricResult> => {
    if (inFlightRef.current) {
      return {
        success: false,
        outcome: 'system_error',
        cancelled: false,
        error: 'Biometric verification is already in progress.',
      };
    }

    inFlightRef.current = true;
    if (mountedRef.current) {
      setIsAuthenticating(true);
      setError(null);
    }

    try {
      const result = await authenticateCaregiver();
      if (mountedRef.current) {
        authenticatedRef.current = result.success;
        setIsAuthenticated(result.success);
        setLastOutcome(result.outcome ?? (result.success ? 'success' : 'failed'));
        setError(result.success ? null : (result.error ?? 'Biometric verification failed.'));
      }
      return result;
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setIsAuthenticating(false);
      }
    }
  }, []);

  const reset = useCallback(() => {
    authenticatedRef.current = false;
    backgroundedAtRef.current = null;
    setIsAuthenticated(false);
    setLastOutcome(null);
    setError(null);
  }, []);

  return {
    isAvailable: availability?.available ?? false,
    isEnrolled: availability?.enrolled ?? false,
    hardwareAvailable: availability?.hardwareAvailable ?? false,
    isChecking,
    isAuthenticating,
    isAuthenticated,
    availability,
    lastOutcome,
    error,
    authenticate,
    refreshAvailability,
    reset,
  };
}
