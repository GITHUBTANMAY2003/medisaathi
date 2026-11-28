import { Mic, MicOff, Square } from 'lucide-react-native';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';

import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';

export type VoiceInputButtonProps = {
  /**
   * Passes recognized text to the parent (for example, into an editable TextInput).
   * Never auto-executes actions or sends text straight to the backend.
   */
  onTranscript: (transcript: string) => void;
  onPartialTranscript?: (partial: string) => void;
  onError?: (error: string) => void;
  language?: string;
  disabled?: boolean;
};

/**
 * Accessible microphone button for MediSaathi. Owner: Member 6.
 * Handles mic permission, active listening state, stop action, and manual-typing
 * fallback guidance when voice input is unavailable or denied.
 */
export function VoiceInputButton({
  onTranscript,
  onPartialTranscript,
  onError,
  language,
  disabled = false,
}: VoiceInputButtonProps) {
  const theme = useTheme();
  const {
    status,
    partialTranscript,
    error,
    permissionStatus,
    canAskAgain,
    isAvailable,
    isListening,
    isProcessing,
    startListening,
    stopListening,
  } = useSpeechRecognition();

  async function handlePress() {
    if (isListening) {
      stopListening();
      return;
    }
    if (isProcessing || disabled) {
      return;
    }

    const result = await startListening({
      language,
      onPartialResult: onPartialTranscript,
    });

    if (result.success && result.transcript.trim().length > 0) {
      onTranscript(result.transcript.trim());
    } else if (!result.cancelled && result.error) {
      onError?.(result.error);
    }
  }

  async function handleOpenSettings() {
    try {
      await Linking.openSettings();
    } catch {
      // Ignore if settings cannot be opened.
    }
  }

  const buttonDisabled = disabled || isProcessing || !isAvailable;
  const label = !isAvailable
    ? Platform.OS === 'web'
      ? 'Voice needs Chrome or Edge — type instead'
      : 'Voice input unavailable — type instead'
    : status === 'requesting_permission'
      ? 'Checking microphone…'
      : isListening
        ? 'Listening… Tap to stop'
        : status === 'processing'
          ? 'Finishing…'
          : 'Tap to speak';

  const accessibilityLabel = isListening
    ? 'Stop voice recording'
    : !isAvailable
      ? 'Voice input unavailable. Use text box instead'
      : 'Tap to speak into the assistant text box';

  return (
    <View style={styles.container}>
      <Button
        mode={isListening ? 'contained' : 'outlined'}
        buttonColor={isListening ? theme.colors.error : undefined}
        textColor={isListening ? theme.colors.onError : undefined}
        onPress={handlePress}
        disabled={buttonDisabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ busy: isListening || isProcessing, disabled: buttonDisabled }}
        contentStyle={styles.buttonContent}
        labelStyle={styles.buttonLabel}
        icon={({ size, color }) =>
          !isAvailable ? (
            <MicOff size={size} color={color} />
          ) : isListening ? (
            <Square size={size} color={color} />
          ) : (
            <Mic size={size} color={color} />
          )
        }
      >
        {label}
      </Button>

      {isListening && partialTranscript.length > 0 ? (
        <Text
          variant="bodyLarge"
          style={[styles.feedbackText, { color: theme.colors.onSurfaceVariant }]}
        >
          “{partialTranscript}”
        </Text>
      ) : null}

      {status === 'error' && error ? (
        <View style={styles.errorBox}>
          <Text variant="bodyLarge" style={{ color: theme.colors.error }}>
            {error}
          </Text>
          {permissionStatus === 'denied' && !canAskAgain ? (
            <Button
              mode="text"
              onPress={handleOpenSettings}
              contentStyle={styles.secondaryButton}
              labelStyle={styles.secondaryLabel}
            >
              Open App Settings
            </Button>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  buttonContent: {
    minHeight: 56,
  },
  buttonLabel: {
    fontSize: 18,
    lineHeight: 26,
  },
  feedbackText: {
    fontStyle: 'italic',
  },
  errorBox: {
    gap: 4,
    alignItems: 'flex-start',
  },
  secondaryButton: {
    minHeight: 48,
  },
  secondaryLabel: {
    fontSize: 16,
  },
});
