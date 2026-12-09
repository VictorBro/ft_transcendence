import { describe, expect, it } from 'vitest';

import { DEFAULT_TTS_MODEL, DEFAULT_TTS_VOICE, readSpeechConfig } from './speech.config';

describe('readSpeechConfig', () => {
  it('runs on the LLM key, with the default model and voice', () => {
    expect(readSpeechConfig({ LLM_PROVIDER: 'gemini', LLM_API_KEY: 'k' })).toEqual({
      apiKey: 'k',
      model: DEFAULT_TTS_MODEL,
      voice: DEFAULT_TTS_VOICE,
    });
  });

  it('takes TTS_MODEL and TTS_VOICE, and an empty one keeps the default', () => {
    expect(
      readSpeechConfig({ LLM_PROVIDER: 'gemini', LLM_API_KEY: 'k', TTS_MODEL: 'm', TTS_VOICE: '' }),
    ).toEqual({ apiKey: 'k', model: 'm', voice: DEFAULT_TTS_VOICE });
  });

  it.each([
    [{}],
    [{ LLM_PROVIDER: 'fixture', LLM_API_KEY: 'k' }],
    [{ LLM_PROVIDER: 'disabled', LLM_API_KEY: 'k' }],
    [{ LLM_PROVIDER: 'gemini', LLM_API_KEY: ' ' }],
  ])('is null without gemini and a key: %j', (env) => {
    expect(readSpeechConfig(env)).toBeNull();
  });
});
