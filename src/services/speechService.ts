/**
 * Voice input (speech-to-text). Owner: Member 6.
 * Converts microphone input to editable text using expo-speech-recognition.
 * Never calls Gemini/AI endpoints directly, never executes actions on raw speech,
 * and never persists raw audio recordings.
 * Keep the startSpeechRecognition(options?: SpeechOptions) signature (handbook Part 3).
 */
import {
  ExpoSpeechRecognitionModule,
  type ExpoSpeechRecognitionErrorCode,
  type ExpoSpeechRecognitionErrorEvent,
  type ExpoSpeechRecognitionResultEvent,
} from 'expo-speech-recognition';
import { Platform } from 'react-native';

export type SpeechRecognitionStatus =
  'idle' | 'requesting_permission' | 'listening' | 'processing' | 'success' | 'error' | 'cancelled';

export type MicrophonePermissionStatus = 'granted' | 'denied' | 'undetermined' | 'unavailable';

export type MicrophonePermissionResult = {
  granted: boolean;
  status: MicrophonePermissionStatus;
  canAskAgain: boolean;
  error?: string;
};

export type SpeechOptions = {
  /** BCP-47 language tag, for example "en-IN" or "hi-IN". */
  language?: string;
  /** Optional partial transcript callback while listening. */
  onPartialResult?: (transcript: string) => void;
  /** Optional lifecycle status callback for UI updates. */
  onStateChange?: (status: SpeechRecognitionStatus) => void;
};

export type SpeechResult = {
  success: boolean;
  /** The recognised text; empty if nothing was heard. */
  transcript: string;
  cancelled?: boolean;
  error?: string;
};

const SPEECH_ERROR_MESSAGES: Record<ExpoSpeechRecognitionErrorCode, string> = {
  aborted: 'Voice input was cancelled.',
  'audio-capture':
    'Could not access the microphone. Check if another app is using it, or type instead.',
  interrupted: 'Voice input was interrupted. Please try again or type your message.',
  'bad-grammar': 'Speech recognition configuration error. You can type your message instead.',
  'language-not-supported':
    'This language is not supported by speech recognition on your device. Try English or type instead.',
  network: 'Speech recognition needs a network connection on this device. You can type instead.',
  'no-speech': 'No speech was heard. Tap the microphone and speak clearly, or type your message.',
  'not-allowed':
    'Microphone permission is denied. Enable microphone access in Android settings or type your message.',
  'service-not-allowed':
    'Speech recognition is unavailable on this device. Use the text box to type your message.',
  busy: 'Speech recognition is busy right now. Please wait a moment and try again.',
  client: 'Speech recognition ran into a device error. Please try again or type instead.',
  'speech-timeout':
    'No speech was detected in time. Tap the microphone to try again, or type instead.',
  'too-many-requests': 'Too many voice requests right now. Wait a moment or type your message.',
  unknown: 'Could not recognize speech. Please try again or type your message.',
};

const SESSION_TIMEOUT_MS = 25_000;

/** Browser-specific wording: the generic messages above talk about Android settings. */
const WEB_ERROR_MESSAGES: Partial<Record<ExpoSpeechRecognitionErrorCode, string>> = {
  'not-allowed':
    'The browser blocked the microphone. Click the lock icon in the address bar, allow Microphone, then try again.',
  'service-not-allowed':
    'This browser has no voice input. Use Google Chrome or Microsoft Edge, or type instead.',
  network:
    'The browser could not reach its speech service. Chrome and Edge need internet for voice input (Brave and Firefox do not support it).',
  'audio-capture': 'No microphone was found. Plug one in or check Windows sound settings.',
};

function speechError(code: ExpoSpeechRecognitionErrorCode): string {
  if (Platform.OS === 'web') {
    if (
      (code === 'not-allowed' || code === 'service-not-allowed') &&
      typeof window !== 'undefined' &&
      window.isSecureContext === false
    ) {
      return 'Voice input only works on https or http://localhost. Open the app at http://localhost:8081 instead of an IP address.';
    }
    return WEB_ERROR_MESSAGES[code] ?? SPEECH_ERROR_MESSAGES[code];
  }
  return SPEECH_ERROR_MESSAGES[code];
}

let sessionActive = false;
let activeCancel: (() => void) | null = null;
let stopRequested = false;

function formatError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

/**
 * Checks whether speech recognition is available on the current device/browser.
 * Never throws during web SSR.
 */
export function isSpeechRecognitionAvailable(): boolean {
  if (Platform.OS === 'web' && typeof window === 'undefined') {
    return false;
  }
  try {
    return ExpoSpeechRecognitionModule.isRecognitionAvailable();
  } catch {
    return false;
  }
}

/**
 * Checks current microphone / speech-recognition permission without prompting.
 */
export async function getMicrophonePermissionStatus(): Promise<MicrophonePermissionResult> {
  if (!isSpeechRecognitionAvailable()) {
    return {
      granted: false,
      status: 'unavailable',
      canAskAgain: false,
      error: speechError('service-not-allowed'),
    };
  }

  if (Platform.OS === 'web') {
    // Browsers prompt when SpeechRecognition.start() runs; report available so user can try or type.
    return {
      granted: true,
      status: 'granted',
      canAskAgain: false,
    };
  }

  try {
    const current = await ExpoSpeechRecognitionModule.getPermissionsAsync();
    const status: MicrophonePermissionStatus = current.granted
      ? 'granted'
      : current.status === 'denied'
        ? 'denied'
        : 'undetermined';

    return {
      granted: status === 'granted',
      status,
      canAskAgain: current.canAskAgain ?? status !== 'denied',
      error: status === 'denied' ? SPEECH_ERROR_MESSAGES['not-allowed'] : undefined,
    };
  } catch (error: unknown) {
    return {
      granted: false,
      status: 'unavailable',
      canAskAgain: false,
      error: formatError(error, SPEECH_ERROR_MESSAGES['service-not-allowed']),
    };
  }
}

/**
 * Requests microphone and speech recognition permissions when needed.
 * Handles granted, denied, and revoked states without crashing.
 */
export async function requestMicrophonePermission(): Promise<MicrophonePermissionResult> {
  const current = await getMicrophonePermissionStatus();
  if (current.granted || current.status === 'unavailable') {
    return current;
  }
  if (current.status === 'denied' && !current.canAskAgain) {
    return current;
  }

  try {
    const requested = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    const status: MicrophonePermissionStatus = requested.granted
      ? 'granted'
      : requested.status === 'denied'
        ? 'denied'
        : 'undetermined';

    return {
      granted: status === 'granted',
      status,
      canAskAgain: requested.canAskAgain ?? status !== 'denied',
      error: status === 'denied' ? SPEECH_ERROR_MESSAGES['not-allowed'] : undefined,
    };
  } catch (error: unknown) {
    return {
      granted: false,
      status: 'unavailable',
      canAskAgain: false,
      error: formatError(error, SPEECH_ERROR_MESSAGES['not-allowed']),
    };
  }
}

/**
 * Stops the active speech recognition session and allows Android to emit a final transcript.
 */
export function stopSpeechRecognition(): void {
  if (!sessionActive) {
    return;
  }
  stopRequested = true;
  try {
    ExpoSpeechRecognitionModule.stop();
  } catch {
    // Ignore stop errors if recognizer already finished.
  }
}

/**
 * Immediately aborts an active speech recognition session (for example on screen unmount).
 */
export function cancelSpeechRecognition(): void {
  if (!sessionActive) {
    return;
  }
  activeCancel?.();
}

/**
 * Owner: Member 6. Requests microphone permission if needed, listens to one spoken
 * phrase via Android speech recognition, and resolves with editable text.
 * Never sends recognized text directly to the AI backend.
 */
export async function startSpeechRecognition(options: SpeechOptions = {}): Promise<SpeechResult> {
  if (sessionActive) {
    return {
      success: false,
      transcript: '',
      error: 'Voice input is already listening.',
    };
  }

  if (!isSpeechRecognitionAvailable()) {
    options.onStateChange?.('error');
    return {
      success: false,
      transcript: '',
      error: speechError('service-not-allowed'),
    };
  }

  options.onStateChange?.('requesting_permission');
  const permission = await requestMicrophonePermission();
  if (!permission.granted) {
    options.onStateChange?.('error');
    return {
      success: false,
      transcript: '',
      error: permission.error ?? SPEECH_ERROR_MESSAGES['not-allowed'],
    };
  }

  sessionActive = true;
  stopRequested = false;

  return new Promise<SpeechResult>((resolve) => {
    let settled = false;
    let cancelledByCaller = false;
    let latestTranscript = '';
    let hasFinalResult = false;

    const subscriptions: { remove: () => void }[] = [];
    const timeoutId = setTimeout(() => {
      if (settled) {
        return;
      }
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {
        // Ignore abort error on timeout.
      }
      if (latestTranscript.trim().length > 0) {
        finish('success', { success: true, transcript: latestTranscript.trim() });
      } else {
        finish('error', {
          success: false,
          transcript: '',
          error: SPEECH_ERROR_MESSAGES['speech-timeout'],
        });
      }
    }, SESSION_TIMEOUT_MS);

    function cleanup() {
      clearTimeout(timeoutId);
      for (const sub of subscriptions) {
        try {
          sub.remove();
        } catch {
          // Ignore listener removal errors.
        }
      }
      subscriptions.length = 0;
      sessionActive = false;
      stopRequested = false;
      activeCancel = null;
    }

    function finish(state: SpeechRecognitionStatus, result: SpeechResult) {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      options.onStateChange?.(state);
      resolve(result);
    }

    activeCancel = () => {
      if (settled) {
        return;
      }
      cancelledByCaller = true;
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {
        // Ignore abort errors.
      }
      finish('cancelled', {
        success: false,
        transcript: '',
        cancelled: true,
        error: SPEECH_ERROR_MESSAGES.aborted,
      });
    };

    try {
      subscriptions.push(
        ExpoSpeechRecognitionModule.addListener('start', () => {
          if (!settled) {
            options.onStateChange?.('listening');
          }
        }),
      );

      subscriptions.push(
        ExpoSpeechRecognitionModule.addListener('speechend', () => {
          if (!settled && !hasFinalResult) {
            options.onStateChange?.('processing');
          }
        }),
      );

      subscriptions.push(
        ExpoSpeechRecognitionModule.addListener(
          'result',
          (event: ExpoSpeechRecognitionResultEvent) => {
            if (settled) {
              return;
            }
            const topTranscript = event.results[0]?.transcript?.trim() ?? '';
            if (topTranscript.length > 0) {
              latestTranscript = topTranscript;
              options.onPartialResult?.(topTranscript);
            }

            if (event.isFinal) {
              hasFinalResult = true;
              if (latestTranscript.length > 0) {
                finish('success', { success: true, transcript: latestTranscript });
              } else {
                finish('error', {
                  success: false,
                  transcript: '',
                  error: SPEECH_ERROR_MESSAGES['no-speech'],
                });
              }
            }
          },
        ),
      );

      subscriptions.push(
        ExpoSpeechRecognitionModule.addListener('nomatch', () => {
          if (settled) {
            return;
          }
          if (latestTranscript.length > 0 && stopRequested) {
            finish('success', { success: true, transcript: latestTranscript });
            return;
          }
          finish('error', {
            success: false,
            transcript: '',
            error: 'Could not clearly understand what was said. Please try again or type instead.',
          });
        }),
      );

      subscriptions.push(
        ExpoSpeechRecognitionModule.addListener(
          'error',
          (event: ExpoSpeechRecognitionErrorEvent) => {
            if (settled) {
              return;
            }
            if (cancelledByCaller || event.error === 'aborted') {
              finish('cancelled', {
                success: false,
                transcript: '',
                cancelled: true,
                error: SPEECH_ERROR_MESSAGES.aborted,
              });
              return;
            }
            if (stopRequested && latestTranscript.length > 0) {
              finish('success', { success: true, transcript: latestTranscript });
              return;
            }
            finish('error', {
              success: false,
              transcript: '',
              error: speechError(event.error) ?? (event.message || SPEECH_ERROR_MESSAGES.unknown),
            });
          },
        ),
      );

      subscriptions.push(
        ExpoSpeechRecognitionModule.addListener('end', () => {
          if (settled) {
            return;
          }
          if (cancelledByCaller) {
            finish('cancelled', {
              success: false,
              transcript: '',
              cancelled: true,
              error: SPEECH_ERROR_MESSAGES.aborted,
            });
            return;
          }
          if (latestTranscript.length > 0) {
            finish('success', { success: true, transcript: latestTranscript });
          } else {
            finish('error', {
              success: false,
              transcript: '',
              error: SPEECH_ERROR_MESSAGES['no-speech'],
            });
          }
        }),
      );

      options.onStateChange?.('listening');
      ExpoSpeechRecognitionModule.start({
        lang: options.language ?? 'en-IN',
        interimResults: true,
        maxAlternatives: 1,
        continuous: false,
        addsPunctuation: true,
      });
    } catch (error: unknown) {
      finish('error', {
        success: false,
        transcript: '',
        error: formatError(error, SPEECH_ERROR_MESSAGES.unknown),
      });
    }
  });
}
