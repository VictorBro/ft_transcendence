import { describe, expect, it } from 'vitest';

import { normalizeSpeechText, SPEECH_TEXT_MAX_LENGTH, SpeechQuerySchema } from './speech';

describe('normalizeSpeechText', () => {
  it('composes the accents and keeps one space between words', () => {
    expect(normalizeSpeechText('  Café \n au   lait ')).toBe('Café au lait');
  });

  it('gives the same form when applied twice', () => {
    const once = normalizeSpeechText(' Guten \t Tag! ');
    expect(normalizeSpeechText(once)).toBe(once);
  });
});

describe('SpeechQuerySchema', () => {
  it('takes a course language and a normalized text', () => {
    expect(SpeechQuerySchema.parse({ lang: 'de', text: '  Guten \n Tag!  ' })).toEqual({
      lang: 'de',
      text: 'Guten Tag!',
    });
  });

  it('counts the length of the normalized text', () => {
    // 300 decomposed accents are 600 code units, but 300 once composed.
    const text = 'é'.repeat(SPEECH_TEXT_MAX_LENGTH);
    expect(SpeechQuerySchema.parse({ lang: 'fr', text }).text).toHaveLength(SPEECH_TEXT_MAX_LENGTH);
  });

  it.each([
    ['a language no course teaches', { lang: 'it', text: 'Ciao' }],
    ['an empty text', { lang: 'fr', text: '' }],
    ['a text of spaces', { lang: 'fr', text: ' \n\t ' }],
    ['a text over the limit', { lang: 'en', text: 'a'.repeat(SPEECH_TEXT_MAX_LENGTH + 1) }],
    ['a text given twice', { lang: 'en', text: ['a', 'b'] }],
  ])('refuses %s', (_, query) => {
    expect(SpeechQuerySchema.safeParse(query).success).toBe(false);
  });

  it('names the language error with its code', () => {
    const result = SpeechQuerySchema.safeParse({ lang: 'xx', text: 'hi' });
    expect(result.error?.issues[0]?.message).toBe('course.unknownLanguage');
  });
});
