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

const BIOMETRIC_ERROR_MESSAGES: Record<LocalAuthenticationError, string> = {
  not_enrolled:
    'No fingerprint or face unlock is enrolled on this device. Set up biometrics in device settings or use your caregiver account fallback.',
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
  passcode_not_set: 'Set a device screen lock (PIN, pattern, or biometrics) in settings first.',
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
 * Checks device biometric capability, distinguishing between unavailable hardware,
 * hardware present without enrolled biometrics, and ready-to-use biometrics.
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
    const hardwareAvailable = await LocalAuthentication.hasHardwareAsync();
    if (!hardwareAvailable) {
      return {
        available: false,
        hardwareAvailable: false,
        enrolled: false,
        authenticationTypes: [],
        securityLevel: LocalAuthentication.SecurityLevel.NONE,
        reason:
          'This device does not have biometric hardware. Use your caregiver account fallback instead.',
      };
    }

    const [enrolled, securityLevel, authenticationTypes] = await Promise.all([
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.getEnrolledLevelAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);

    if (!enrolled) {
      return {
        available: false,
        hardwareAvailable: true,
        enrolled: false,
        authenticationTypes,
        securityLevel,
        reason: BIOMETRIC_ERROR_MESSAGES.not_enrolled,
      };
    }

    return {
      available: true,
      hardwareAvailable: true,
      enrolled: true,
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
 * Owner: Member 6. Checks hardware and enrolment, then invokes Android's native
 * biometric prompt. Returns a temporary local result; never stores fingerprints
 * or treats biometric success as proof of caregiver-patient authorization.
 */
export async function authenticateCaregiver(
  options: LocalAuthenticationOptions = {},
): Promise<BiometricResult> {
  const availability = await isBiometricAvailable();
  if (!availability.available) {
    const outcome: BiometricOutcome = availability.hardwareAvailable
      ? 'not_enrolled'
      : 'hardware_unavailable';
    return {
      success: false,
      outcome,
      cancelled: false,
      error: availability.reason ?? BIOMETRIC_ERROR_MESSAGES.not_available,
    };
  }

  try {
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
