/**
 * Voice input. Owner: Member 6.
 * MOCK: reports success with sample text. The real version uses expo-speech-recognition.
 * Always show the recognised text to the user to confirm or edit before using it.
 * Keep this function name and signature (handbook Part 3).
 */
import { mockDelay } from './mock/mockDb';

export type SpeechOptions = {
  /** BCP-47 language tag, for example "en-IN" or "hi-IN". */
  language?: string;
};

export type SpeechResult = {
  success: boolean;
  /** The recognised text; empty if nothing was heard. */
  transcript: string;
  error?: string;
};

/**
 * Owner: Member 6. Listens to the microphone and turns speech into text.
 * @returns whether it worked and the recognised text.
 */
export async function startSpeechRecognition(options: SpeechOptions = {}): Promise<SpeechResult> {
  void options;
  await mockDelay();
  return { success: true, transcript: 'Which medicines do I take tonight?' };
}
