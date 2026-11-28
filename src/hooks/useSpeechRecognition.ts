import { useCallback, useEffect, useRef, useState } from 'react';

import {
  cancelSpeechRecognition,
  getMicrophonePermissionStatus,
  isSpeechRecognitionAvailable,
  requestMicrophonePermission,
  startSpeechRecognition,
  stopSpeechRecognition,
  type MicrophonePermissionResult,
  type MicrophonePermissionStatus,
  type SpeechOptions,
  type SpeechRecognitionStatus,
  type SpeechResult,
} from '@/services/speechService';

export type UseSpeechRecognitionResult = {
  status: SpeechRecognitionStatus;
  transcript: string;
  partialTranscript: string;
  error: string | null;
  permissionStatus: MicrophonePermissionStatus;
  canAskAgain: boolean;
  isAvailable: boolean;
  isListening: boolean;
  isProcessing: boolean;
  startListening: (options?: SpeechOptions) => Promise<SpeechResult>;
  stopListening: () => void;
  cancelListening: () => void;
  requestPermission: () => Promise<MicrophonePermissionResult>;
  reset: () => void;
};

/**
 * Reusable speech-to-text hook for MediSaathi. Owner: Member 6.
 * Turns voice into editable text only; cancels automatically if the user
 * navigates away while listening.
 */
export function useSpeechRecognition(): UseSpeechRecognitionResult {
  const [status, setStatus] = useState<SpeechRecognitionStatus>('idle');
  const [transcript, setTranscript] = useState('');
  const [partialTranscript, setPartialTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [permissionStatus, setPermissionStatus] =
    useState<MicrophonePermissionStatus>('undetermined');
  const [canAskAgain, setCanAskAgain] = useState(true);
  const [isAvailable, setIsAvailable] = useState(true);

  const mountedRef = useRef(true);
  const ownedActiveSessionRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    const available = isSpeechRecognitionAvailable();
    getMicrophonePermissionStatus().then((permission) => {
      if (!cancelled && mountedRef.current) {
        setIsAvailable(available);
        setPermissionStatus(permission.status);
        setCanAskAgain(permission.canAskAgain);
      }
    });

    return () => {
      cancelled = true;
      mountedRef.current = false;
      if (ownedActiveSessionRef.current) {
        cancelSpeechRecognition();
      }
    };
  }, []);

  const requestPermission = useCallback(async (): Promise<MicrophonePermissionResult> => {
    setStatus('requesting_permission');
    const permission = await requestMicrophonePermission();
    if (mountedRef.current) {
      setPermissionStatus(permission.status);
      setCanAskAgain(permission.canAskAgain);
      setIsAvailable(permission.status !== 'unavailable');
      if (!permission.granted) {
        setStatus('error');
        setError(permission.error ?? 'Microphone permission is required for voice input.');
      } else {
        setStatus('idle');
        setError(null);
      }
    }
    return permission;
  }, []);

  const startListening = useCallback(async (options: SpeechOptions = {}): Promise<SpeechResult> => {
    if (ownedActiveSessionRef.current) {
      return {
        success: false,
        transcript: '',
        error: 'Voice input is already listening.',
      };
    }

    ownedActiveSessionRef.current = true;
    if (mountedRef.current) {
      setError(null);
      setPartialTranscript('');
    }

    try {
      const result = await startSpeechRecognition({
        language: options.language,
        onPartialResult: (partial) => {
          if (mountedRef.current) {
            setPartialTranscript(partial);
          }
          options.onPartialResult?.(partial);
        },
        onStateChange: (nextStatus) => {
          if (mountedRef.current) {
            setStatus(nextStatus);
          }
          options.onStateChange?.(nextStatus);
        },
      });

      const latestPermission = await getMicrophonePermissionStatus();
      if (mountedRef.current) {
        setPermissionStatus(latestPermission.status);
        setCanAskAgain(latestPermission.canAskAgain);
        setIsAvailable(latestPermission.status !== 'unavailable');

        if (result.success) {
          setTranscript(result.transcript);
          setPartialTranscript('');
          setError(null);
          setStatus('success');
        } else if (result.cancelled) {
          setPartialTranscript('');
          setError(null);
          setStatus('cancelled');
        } else {
          setPartialTranscript('');
          setError(result.error ?? 'Could not recognize speech.');
          setStatus('error');
        }
      }

      return result;
    } finally {
      ownedActiveSessionRef.current = false;
    }
  }, []);

  const stopListening = useCallback(() => {
    if (!ownedActiveSessionRef.current) {
      return;
    }
    setStatus('processing');
    stopSpeechRecognition();
  }, []);

  const cancelListening = useCallback(() => {
    if (!ownedActiveSessionRef.current) {
      return;
    }
    cancelSpeechRecognition();
  }, []);

  const reset = useCallback(() => {
    setStatus('idle');
    setTranscript('');
    setPartialTranscript('');
    setError(null);
  }, []);

  return {
    status,
    transcript,
    partialTranscript,
    error,
    permissionStatus,
    canAskAgain,
    isAvailable,
    isListening: status === 'listening',
    isProcessing: status === 'processing' || status === 'requesting_permission',
    startListening,
    stopListening,
    cancelListening,
    requestPermission,
    reset,
  };
}
