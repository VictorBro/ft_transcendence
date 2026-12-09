import { z } from 'zod';

import { LanguageSchema } from './language';

/**
 * The longest text GET /api/speech reads aloud: a dialogue line, a card, an
 * example sentence. A Listen button on anything longer keeps the browser's voice.
 */
export const SPEECH_TEXT_MAX_LENGTH = 300;

/**
 * A text as it is read, cached and checked: Unicode composed, one space
 * between words, none at the ends. The api hashes this form and the browser
 * builds its address from it, so "a  b" and "a b" are one audio in Redis and
 * one entry in the browser's cache.
 */
export function normalizeSpeechText(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, ' ').trim();
}

/**
 * GET /api/speech?lang=fr&text=…: a text of a course language, read by the
 * server's neural voice. The text is normalized before its length is checked,
 * so a text of spaces is empty and the limit counts what is read.
 */
export const SpeechQuerySchema = z.object({
  lang: LanguageSchema,
  text: z
    .string()
    .transform(normalizeSpeechText)
    .pipe(z.string().min(1).max(SPEECH_TEXT_MAX_LENGTH)),
});
export type SpeechQuery = z.infer<typeof SpeechQuerySchema>;

/**
 * GET /api/speech/info: whether this server reads texts aloud. available is
 * false when its LLM provider is not gemini: the Listen buttons then use the
 * browser's voice, and are not rendered without one.
 */
export const SpeechInfoSchema = z.object({ available: z.boolean() });
export type SpeechInfo = z.infer<typeof SpeechInfoSchema>;
