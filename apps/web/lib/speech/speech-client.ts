/**
 * Browser half of GET /api/speech: the Listen buttons read a text with the
 * server's neural voice when it has one, and with the browser's own voice
 * (components/lesson/speech.tsx) otherwise or whenever the server's fails.
 *
 * The pieces take what they touch (fetch, the clock, an Audio maker) as
 * arguments, so they run under vitest without a DOM.
 */
import {
  normalizeSpeechText,
  SPEECH_TEXT_MAX_LENGTH,
  SpeechInfoSchema,
  type Language,
} from '@ft/shared';

import { clientGet } from '@/lib/api/api-client';
import { spokenText } from '@/lib/speech/voice';

/**
 * Where the server reads `text` aloud, or null when it would not: nothing to
 * say, or longer than the api reads. The text is the one the browser voice
 * would say (spokenText), in the form the api hashes, so the same words are
 * one address and one entry in the browser's cache.
 */
export function speechUrl(lang: Language, text: string): string | null {
  const said = normalizeSpeechText(spokenText(text));
  if (!said || said.length > SPEECH_TEXT_MAX_LENGTH) return null;
  return `/api/speech?${new URLSearchParams({ lang, text: said }).toString()}`;
}

/** Whether the server has a voice: GET /api/speech/info. Any failure is a no. */
export async function loadSpeechAvailable(): Promise<boolean> {
  const result = await clientGet(SpeechInfoSchema, '/api/speech/info');
  return result.ok && result.data.available;
}

/**
 * The server's answer to /api/speech/info, asked once and kept for the page's
 * life, as an external store for useSyncExternalStore. False until it comes.
 */
export function createSpeechInfo(load: () => Promise<boolean> = loadSpeechAvailable) {
  let available = false;
  let asked = false;
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    available: () => available,
    /** Asks the server, the first time only. */
    ensure(): void {
      if (asked) return;
      asked = true;
      load()
        .catch(() => false)
        .then((answer) => {
          if (!answer) return;
          available = true;
          listeners.forEach((listener) => listener());
        });
    },
  };
}

/** The part of an HTMLAudioElement the player uses. */
export interface AudioLike {
  play(): Promise<void>;
  pause(): void;
  addEventListener(type: 'playing' | 'error', listener: () => void): void;
}

export interface ServerVoiceOptions {
  /** `new Audio(src)` in the browser. */
  createAudio: (src: string) => AudioLike;
  now?: () => number;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
  /** How long a click waits for the audio to start before the browser voice reads it. */
  startTimeoutMs?: number;
  /** After a failure, how long every Listen goes straight to the browser voice. */
  coolDownMs?: number;
}

/**
 * A text generated for the first time takes 2 to 4 s to come back. Past 8 s
 * the server is in trouble, and the learner hears the browser voice instead.
 */
export const SPEECH_START_TIMEOUT_MS = 8_000;
/** A minute without the server's voice after a failure: the api's own cool-down after a 429. */
export const SPEECH_COOL_DOWN_MS = 60_000;

/**
 * Plays the server's audio, one at a time. play() stops whatever was playing,
 * as the browser voice's cancel() does. When the audio fails (any status but
 * 200, the network, a format it cannot play, a refused play()) or has not
 * started in time, `fallback` runs once, and the server's voice rests a minute
 * so the next clicks do not wait for it too. A playback replaced or stopped
 * never falls back.
 */
export function createServerVoice({
  createAudio,
  now = Date.now,
  setTimer = (run, ms) => setTimeout(run, ms),
  clearTimer = (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
  startTimeoutMs = SPEECH_START_TIMEOUT_MS,
  coolDownMs = SPEECH_COOL_DOWN_MS,
}: ServerVoiceOptions) {
  let current: AudioLike | null = null;
  let timer: unknown = null;
  let restUntil = 0;

  const clear = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
  };

  const stop = () => {
    clear();
    const playing = current;
    current = null;
    playing?.pause();
  };

  return {
    /** False while the server's voice rests after a failure. */
    usable: () => now() >= restUntil,
    stop,
    play(src: string, fallback: () => void): void {
      stop();
      if (now() < restUntil) {
        fallback();
        return;
      }
      const audio = createAudio(src);
      current = audio;
      const fail = () => {
        // Replaced or stopped since: the learner moved on.
        if (current !== audio) return;
        restUntil = now() + coolDownMs;
        stop();
        fallback();
      };
      audio.addEventListener('playing', () => {
        if (current === audio) clear();
      });
      audio.addEventListener('error', fail);
      timer = setTimer(fail, startTimeoutMs);
      // Called in the click itself: a phone plays only what a gesture starts.
      audio.play().catch(fail);
    },
  };
}

/**
 * Warm requests a minute, at most. The api allows 60 a minute per account
 * (SPEECH_LIMIT_PER_MINUTE): a third goes to warming, the rest stays for the
 * clicks, so a page of many lines never gets its own Listen refused.
 */
export const SPEECH_WARM_PER_MINUTE = 20;

export interface SpeechWarmerOptions {
  fetch?: typeof fetch;
  now?: () => number;
  perMinute?: number;
  /** Whether warming is worth it now: false while the server's voice rests. */
  usable?: () => boolean;
}

/**
 * Asks the server for a line's audio before its Listen is pressed, so the
 * click plays from the browser's cache instead of waiting for Gemini. Each
 * address once per page, within SPEECH_WARM_PER_MINUTE: past it a line is
 * left cold, and its click asks for it then.
 */
export function createSpeechWarmer({
  fetch: get = (...args) => fetch(...args),
  now = Date.now,
  perMinute = SPEECH_WARM_PER_MINUTE,
  usable = () => true,
}: SpeechWarmerOptions = {}) {
  const warmed = new Set<string>();
  let sent: number[] = [];
  return (src: string): void => {
    if (warmed.has(src) || !usable()) return;
    const at = now();
    sent = sent.filter((time) => at - time < 60_000);
    if (sent.length >= perMinute) return;
    sent.push(at);
    warmed.add(src);
    // The body is read to its end: the browser caches a response it has received.
    get(src, { credentials: 'same-origin' })
      .then((response) => response.arrayBuffer())
      .catch(() => undefined);
  };
}
