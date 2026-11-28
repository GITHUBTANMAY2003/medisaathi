/**
 * Caregiver biometric check. Owner: Member 6.
 * Uses expo-local-authentication as an additional local security layer.
 * Biometric success does NOT replace Firebase Authentication and does NOT prove
 * caregiver-patient authorization.
 * Keep the authenticateCaregiver function name and signature (handbook Part 3).
 */
import type {
  AuthenticationType,
  LocalAuthenticationError,
  LocalAuthenticationOptions,
  SecurityLevel,
} from 'expo-local-authentication';
import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

export type BiometricOutcome =
  'success' | 'cancelled' | 'failed' | 'hardware_unavailable' | 'not_enrolled' | 'system_error';

export type BiometricResult = {
  success: boolean;
  outcome?: BiometricOutcome;
  cancelled?: boolean;
  error?: string;
};

export type BiometricAvailability = {
  available: boolean;
  hardwareAvailable: boolean;
  enrolled: boolean;
  authenticationTypes: AuthenticationType[];
  securityLevel: SecurityLevel;
  reason?: string;
};

const NOT_SET_UP_MESSAGE = 'Set up a fingerprint or screen lock on this phone.';
const NOT_SET_UP_DETAIL = `Fingerprint or screen lock is not set up. ${NOT_SET_UP_MESSAGE}`;

const BIOMETRIC_ERROR_MESSAGES: Record<LocalAuthenticationError, string> = {
  not_enrolled: NOT_SET_UP_MESSAGE,
  user_cancel: 'Biometric verification was cancelled.',
  app_cancel: 'Biometric verification was cancelled by the app.',
  system_cancel: 'Biometric verification was interrupted by the system. Please try again.',
  not_available: 'Biometric authentication is not available on this device.',
  lockout:
    'Too many failed attempts. Biometrics are temporarily locked; wait a moment or use your device screen lock.',
  no_space: 'Unable to start biometric verification due to low device memory.',
  timeout: 'Biometric verification timed out. Please try again.',
  unable_to_process: 'Could not read your biometric input. Please try again.',
  user_fallback: 'Switched to fallback authentication.',
  invalid_context: 'Biometric prompt could not be displayed right now. Please try again.',
  passcode_not_set: NOT_SET_UP_MESSAGE,
  authentication_failed: 'Biometric verification did not match. Please try again.',
  unknown: 'Biometric verification failed. Please try again.',
};

const CANCELLED_ERRORS = new Set<LocalAuthenticationError>([
  'user_cancel',
  'app_cancel',
  'system_cancel',
  'user_fallback',
]);

const SYSTEM_ERRORS = new Set<LocalAuthenticationError>([
  'lockout',
  'no_space',
  'timeout',
  'invalid_context',
  'unknown',
]);

function mapOutcome(errorCode: LocalAuthenticationError): BiometricOutcome {
  if (CANCELLED_ERRORS.has(errorCode)) {
    return 'cancelled';
  }
  if (errorCode === 'not_enrolled' || errorCode === 'passcode_not_set') {
    return 'not_enrolled';
  }
  if (errorCode === 'not_available') {
    return 'hardware_unavailable';
  }
  if (SYSTEM_ERRORS.has(errorCode)) {
    return 'system_error';
  }
  return 'failed';
}

function formatError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

/**
 * Checks device authentication capability via getEnrolledLevelAsync().
 * Reports available: true whenever biometrics OR a device screen lock (PIN/pattern/password,
 * SecurityLevel.SECRET) is configured, and distinguishes NONE vs SECRET vs BIOMETRIC.
 */
export async function isBiometricAvailable(): Promise<BiometricAvailability> {
  if (Platform.OS === 'web') {
    return {
      available: false,
      hardwareAvailable: false,
      enrolled: false,
      authenticationTypes: [],
      securityLevel: LocalAuthentication.SecurityLevel.NONE,
      reason:
        'Biometric authentication is not available in a web browser. Use your caregiver account sign-in.',
    };
  }

  try {
    const [hardwareAvailable, securityLevel, enrolled, authenticationTypes] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.getEnrolledLevelAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);

    if (securityLevel === LocalAuthentication.SecurityLevel.NONE) {
      return {
        available: false,
        hardwareAvailable,
        enrolled: false,
        authenticationTypes,
        securityLevel,
        reason: NOT_SET_UP_DETAIL,
      };
    }

    return {
      available: true,
      hardwareAvailable,
      enrolled,
      authenticationTypes,
      securityLevel,
    };
  } catch (error: unknown) {
    return {
      available: false,
      hardwareAvailable: false,
      enrolled: false,
      authenticationTypes: [],
      securityLevel: LocalAuthentication.SecurityLevel.NONE,
      reason: formatError(error, 'Could not check biometric availability.'),
    };
  }
}

/**
 * Owner: Member 6. Uses getEnrolledLevelAsync() to verify a fingerprint, face unlock,
 * or device PIN/pattern/password is set, then calls authenticateAsync with
 * disableDeviceFallback: false. Returns 'not_enrolled' only when level is SecurityLevel.NONE.
 * Never stores biometric data and never treats success as proof of caregiver authorization.
 */
export async function authenticateCaregiver(
  options: LocalAuthenticationOptions = {},
): Promise<BiometricResult> {
  if (Platform.OS === 'web') {
    return {
      success: false,
      outcome: 'hardware_unavailable',
      cancelled: false,
      error:
        'Biometric authentication is not available in a web browser. Use your caregiver account sign-in.',
    };
  }

  try {
    const securityLevel = await LocalAuthentication.getEnrolledLevelAsync();
    if (securityLevel === LocalAuthentication.SecurityLevel.NONE) {
      return {
        success: false,
        outcome: 'not_enrolled',
        cancelled: false,
        error: NOT_SET_UP_DETAIL,
      };
    }

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: options.promptMessage ?? 'Unlock Caregiver Dashboard',
      promptSubtitle: options.promptSubtitle ?? 'Verify your identity on this device',
      promptDescription:
        options.promptDescription ??
        'Use your fingerprint, face, or device screen lock to view patient records.',
      cancelLabel: options.cancelLabel ?? 'Cancel',
      disableDeviceFallback: options.disableDeviceFallback ?? false,
      requireConfirmation: options.requireConfirmation ?? true,
      biometricsSecurityLevel: options.biometricsSecurityLevel,
      fallbackLabel: options.fallbackLabel,
    });

    if (result.success) {
      return { success: true, outcome: 'success', cancelled: false };
    }

    const outcome = mapOutcome(result.error);
    return {
      success: false,
      outcome,
      cancelled: outcome === 'cancelled',
      error:
        BIOMETRIC_ERROR_MESSAGES[result.error] ??
        result.warning ??
        BIOMETRIC_ERROR_MESSAGES.unknown,
    };
  } catch (error: unknown) {
    return {
      success: false,
      outcome: 'system_error',
      cancelled: false,
      error: formatError(error, BIOMETRIC_ERROR_MESSAGES.unknown),
    };
  }
}

/**
 * Cancels an in-progress Android biometric prompt if the caller unmounts.
 */
export async function cancelCaregiverAuthentication(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }
  try {
    await LocalAuthentication.cancelAuthenticate();
  } catch {
    // Ignore cancellation errors when no prompt is active.
  }
}
