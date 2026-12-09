import type { Language } from '@ft/shared';

import { toWav } from './wav';

/*
 * The lesson's Listen buttons, read by one of Gemini's neural voices (TTS).
 *
 * Not through GeminiProvider (llm/gemini.provider.ts): that one writes text,
 * and its contract (structured answers, streams, the key check) has nothing
 * for audio. Same key, same address, another route: Google's TTS models are
 * driven through the Interactions API, which takes the delivery as a style
 * apart from the words. generateContent has no such field, and a style written
 * in front of the words gets read aloud with them (tried on 2026-12-09).
 */

// Google's Interactions API. The model goes in the body, not in the address.
const API = 'https://generativelanguage.googleapis.com/v1beta/interactions';
// A sentence takes 2 to 4 s to come back (2026-12-09). 30 s leaves room for a
// slow day, and is still short enough for a learner who clicked.
const TIMEOUT_MS = 30_000;
// A 429 that says nothing of when to come back: wait a minute, Google's quota window.
const DEFAULT_RETRY_AFTER_MS = 60_000;

/**
 * The accent, set by language code and not by style: Google's docs ask for it
 * (a style that names an accent drifts). A code also settles a word two
 * languages share: "Gift" is poison in German, a present in English.
 * en-GB: the English course teaches British English (content/outlines/en-*.json).
 */
export const SPEECH_LOCALES: Record<Language, string> = {
  fr: 'fr-FR',
  de: 'de-DE',
  en: 'en-GB',
};

/**
 * How the voice says it, the same in every language: a learner hears each
 * sound, and still hears a person speak, not a dictation.
 */
export const SPEECH_STYLE =
  'clear, warm and natural, at a calm and unhurried pace, like a native speaker talking to a learner';

/** Why a call gave no audio, as the metrics count it. */
export type SpeechFailure = 'unreachable' | 'rate_limited' | 'http_error' | 'invalid';

export class SpeechError extends Error {
  constructor(
    message: string,
    readonly reason: SpeechFailure,
    /** For rate_limited: how long to wait before the next call, in milliseconds. */
    readonly retryAfterMs: number | null = null,
  ) {
    super(message);
    this.name = 'SpeechError';
  }
}

/**
 * The parts of an interaction that we read. Every field is optional: the
 * JSON comes from outside, any of it may be missing.
 * - status: "completed" when the model finished.
 * - steps[].content[]: what it made. One audio piece, base64 in data.
 */
interface InteractionReply {
  status?: string;
  steps?: { content?: { type?: string; mime_type?: string; data?: string }[] }[];
}

export interface GeminiSpeechOptions {
  apiKey: string;
  model: string;
  voice: string;
}

export class GeminiSpeech {
  constructor(private readonly options: GeminiSpeechOptions) {}

  get model(): string {
    return this.options.model;
  }

  get voice(): string {
    return this.options.voice;
  }

  /** The text read aloud, as a WAV file. Throws a SpeechError when there is none. */
  async synthesize(lang: Language, text: string): Promise<Buffer> {
    let response: Response;
    try {
      response = await fetch(API, {
        method: 'POST',
        // The key in a header, never in the address: addresses end up in logs.
        headers: { 'content-type': 'application/json', 'x-goog-api-key': this.options.apiKey },
        body: JSON.stringify(requestBody(this.options, lang, text)),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      // A timeout, a DNS failure, a cut connection: nothing came back.
      const why = error instanceof Error ? error.message : String(error);
      throw new SpeechError(`Gemini TTS unreachable: ${why}`, 'unreachable');
    }

    if (!response.ok) throw await httpError(response);

    let reply: InteractionReply;
    try {
      reply = (await response.json()) as InteractionReply;
    } catch {
      throw new SpeechError('Gemini TTS answered something that is not JSON', 'invalid');
    }
    return audioOf(reply);
  }
}

/**
 * The body Google expects:
 * - input: one turn, the words verbatim, the delivery as speech_metadata
 * - response_format audio: speech, no text
 * - speech_config: one speaker, the voice and the accent
 */
export function requestBody({ model, voice }: GeminiSpeechOptions, lang: Language, text: string) {
  return {
    model,
    input: [
      {
        type: 'user_input',
        content: [
          {
            type: 'text',
            text,
            annotations: [{ type: 'speech_metadata', style: SPEECH_STYLE }],
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: { speech_config: [{ voice, language: SPEECH_LOCALES[lang] }] },
  };
}

/** The audio of a finished interaction, as WAV, or a SpeechError. */
function audioOf(reply: InteractionReply): Buffer {
  if (reply.status !== undefined && reply.status !== 'completed') {
    throw new SpeechError(`Gemini TTS did not finish: ${reply.status}`, 'invalid');
  }
  const piece = (reply.steps ?? [])
    .flatMap((step) => step.content ?? [])
    .find((part) => part.type === 'audio' && typeof part.data === 'string');
  if (!piece?.data) throw new SpeechError('Gemini TTS answered no audio', 'invalid');
  const wav = toWav(Buffer.from(piece.data, 'base64'), piece.mime_type ?? 'audio/wav');
  if (!wav) {
    throw new SpeechError(`Gemini TTS answered unreadable audio: ${piece.mime_type}`, 'invalid');
  }
  return wav;
}

/**
 * A SpeechError for a status other than 2xx:
 * - 429: the key's quota; Retry-After, when Google sends one, says for how long
 * - 408 and 5xx: Google is down or slow, as unreachable
 * - anything else (400, 403, 404): the request, the key or the model is wrong
 * The body is read for the log, cut short: never the key, which is not in it.
 */
async function httpError(response: Response): Promise<SpeechError> {
  const body = (await response.text().catch(() => '')).slice(0, 300);
  const message = `Gemini TTS answered ${response.status}: ${body}`;
  if (response.status === 429) {
    const seconds = Number(response.headers.get('retry-after'));
    const wait = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : DEFAULT_RETRY_AFTER_MS;
    return new SpeechError(message, 'rate_limited', wait);
  }
  if (response.status === 408 || response.status >= 500) {
    return new SpeechError(message, 'unreachable');
  }
  return new SpeechError(message, 'http_error');
}
