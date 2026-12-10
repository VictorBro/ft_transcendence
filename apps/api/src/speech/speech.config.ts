/** Gemini's best TTS model on 2026-12-09: the most natural voice of the family. */
export const DEFAULT_TTS_MODEL = 'gemini-3.8-flash-tts';
/** "Warm", in Google's list of 30 prebuilt voices. Each one speaks every course language. */
export const DEFAULT_TTS_VOICE = 'Sulafat';

/** Where the speech route gets its voice, or null when this server reads nothing aloud. */
export interface SpeechConfig {
  apiKey: string;
  model: string;
  voice: string;
}

type SpeechEnv = Partial<
  Record<'LLM_PROVIDER' | 'LLM_API_KEY' | 'TTS_MODEL' | 'TTS_VOICE', string | undefined>
>;

/**
 * The voice runs on the LLM's key, so only with LLM_PROVIDER=gemini: the
 * fixture and disabled providers call nothing, and neither does the voice.
 * Then the Listen buttons fall back to the browser's own voice. An empty
 * TTS_MODEL or TTS_VOICE keeps the default. No check of the names at boot:
 * a wrong one shows on the first click, as a 503 and a line in the log.
 */
export function readSpeechConfig(env: SpeechEnv): SpeechConfig | null {
  const apiKey = env.LLM_API_KEY?.trim();
  if (env.LLM_PROVIDER !== 'gemini' || !apiKey) return null;
  return {
    apiKey,
    model: env.TTS_MODEL?.trim() || DEFAULT_TTS_MODEL,
    voice: env.TTS_VOICE?.trim() || DEFAULT_TTS_VOICE,
  };
}
