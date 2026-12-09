import { Logger, ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { seriesValue } from '../../test/metrics.fixtures';
import { registry, speechGenerationDuration, speechRequests } from '../metrics/metrics';
import type { RedisService } from '../redis/redis.service';
import { GeminiSpeech, SpeechError } from './gemini-speech';
import { SPEECH_CACHE_TTL_S, SPEECH_KEY_PREFIX, SpeechService } from './speech.service';
import { pcmToWav } from './wav';

const GEMINI = { LLM_PROVIDER: 'gemini', LLM_API_KEY: 'test-key', TTS_MODEL: 'tts-test' };
const WAV = pcmToWav(Buffer.alloc(480, 1));

/** A Redis that keeps Buffers in a Map, with the two calls the service makes. */
function fakeRedis() {
  const data = new Map<string, Buffer>();
  const getEx = vi.fn(async (key: string) => data.get(key) ?? null);
  const set = vi.fn(async (key: string, value: Buffer) => {
    data.set(key, value);
    return 'OK';
  });
  const client = { withTypeMapping: () => ({ getEx }), set };
  return { data, getEx, set, service: { client } as unknown as RedisService };
}

const config = (env: Record<string, string>) =>
  ({ get: (key: string) => env[key] }) as unknown as ConfigService;

/** The code a refusal carries. */
async function codeOf(promise: Promise<unknown>): Promise<string> {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ServiceUnavailableException);
  return (error as ServiceUnavailableException).message;
}

describe('SpeechService', () => {
  let redis: ReturnType<typeof fakeRedis>;
  let synthesize: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    redis = fakeRedis();
    registry.resetMetrics();
    synthesize = vi.spyOn(GeminiSpeech.prototype, 'synthesize').mockResolvedValue(WAV);
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  const service = (env: Record<string, string> = GEMINI) =>
    new SpeechService(config(env), redis.service);

  it.each([
    ['the fixture provider', { LLM_PROVIDER: 'fixture' }],
    ['the disabled provider', { LLM_PROVIDER: 'disabled' }],
    ['gemini without a key', { LLM_PROVIDER: 'gemini', LLM_API_KEY: '' }],
  ])('refuses with llm.disabled under %s, and calls nothing', async (_, env) => {
    const speech = service(env);
    expect(speech.info()).toEqual({ available: false });
    expect(speech.tagOf('fr', 'Bonjour')).toBeNull();
    expect(await codeOf(speech.read('fr', 'Bonjour'))).toBe('llm.disabled');
    expect(synthesize).not.toHaveBeenCalled();
    expect(await seriesValue(speechRequests, { result: 'unavailable' })).toBe(1);
  });

  it('says it has a voice with gemini and a key', () => {
    expect(service().info()).toEqual({ available: true });
  });

  it('generates a phrase once, stores it for 30 days, then serves it from Redis', async () => {
    const speech = service();

    const first = await speech.read('fr', 'Bonjour');
    const second = await speech.read('fr', '  Bonjour ');

    expect(first).toEqual({ audio: WAV, tag: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect(second).toEqual(first);
    expect(synthesize).toHaveBeenCalledTimes(1);
    expect(synthesize).toHaveBeenCalledWith('fr', 'Bonjour');
    expect(redis.set).toHaveBeenCalledWith(SPEECH_KEY_PREFIX + first.tag, WAV, {
      expiration: { type: 'EX', value: SPEECH_CACHE_TTL_S },
    });
    // Each hit starts the 30 days again.
    expect(redis.getEx).toHaveBeenLastCalledWith(SPEECH_KEY_PREFIX + first.tag, {
      type: 'EX',
      value: SPEECH_CACHE_TTL_S,
    });
    expect(await seriesValue(speechRequests, { result: 'generated' })).toBe(1);
    expect(await seriesValue(speechRequests, { result: 'cache' })).toBe(1);
    expect(
      await seriesValue(speechGenerationDuration, { model: 'tts-test', outcome: 'ok' }, '_count'),
    ).toBe(1);
  });

  it('tags another language, model or voice apart', () => {
    const tag = service().tagOf('fr', 'Gift');
    expect(service().tagOf('de', 'Gift')).not.toBe(tag);
    expect(service({ ...GEMINI, TTS_MODEL: 'other' }).tagOf('fr', 'Gift')).not.toBe(tag);
    expect(service({ ...GEMINI, TTS_VOICE: 'Kore' }).tagOf('fr', 'Gift')).not.toBe(tag);
    expect(service().tagOf('fr', ' Gift  ')).toBe(tag);
  });

  it('makes one call for the same text asked twice at once', async () => {
    let finish: (audio: Buffer) => void = () => undefined;
    synthesize.mockReturnValueOnce(new Promise<Buffer>((resolve) => (finish = resolve)));
    const speech = service();

    const both = Promise.all([speech.read('en', 'Hello'), speech.read('en', 'Hello')]);
    await vi.waitFor(() => expect(synthesize).toHaveBeenCalled());
    finish(WAV);

    const [a, b] = await both;
    expect(a.audio).toBe(WAV);
    expect(b.audio).toBe(WAV);
    expect(synthesize).toHaveBeenCalledTimes(1);
    expect(await seriesValue(speechRequests, { result: 'shared' })).toBe(1);
  });

  it('refuses with llm.unavailable when the call fails, and stores nothing', async () => {
    synthesize.mockRejectedValueOnce(new SpeechError('boom', 'unreachable'));
    const speech = service();

    expect(await codeOf(speech.read('de', 'Hallo'))).toBe('llm.unavailable');
    expect(redis.set).not.toHaveBeenCalled();
    expect(await seriesValue(speechRequests, { result: 'failed' })).toBe(1);
    expect(
      await seriesValue(
        speechGenerationDuration,
        { model: 'tts-test', outcome: 'unreachable' },
        '_count',
      ),
    ).toBe(1);

    // The next request tries again.
    await expect(speech.read('de', 'Hallo')).resolves.toMatchObject({ audio: WAV });
  });

  it('calls nothing while a 429 cools down, but still serves the cache', async () => {
    const speech = service();
    await speech.read('fr', 'Merci', 1_000);
    synthesize.mockRejectedValueOnce(new SpeechError('quota', 'rate_limited', 30_000));

    expect(await codeOf(speech.read('fr', 'Oui', 2_000))).toBe('llm.unavailable');
    expect(await codeOf(speech.read('fr', 'Non', 31_999))).toBe('llm.rateLimited');
    await expect(speech.read('fr', 'Merci', 31_999)).resolves.toMatchObject({ audio: WAV });
    await expect(speech.read('fr', 'Non', 32_000)).resolves.toMatchObject({ audio: WAV });
    expect(synthesize).toHaveBeenCalledTimes(3);
  });

  it('generates anyway when Redis fails, read or write', async () => {
    redis.getEx.mockRejectedValue(new Error('redis down'));
    redis.set.mockRejectedValue(new Error('redis down'));

    await expect(service().read('en', 'Hello')).resolves.toMatchObject({ audio: WAV });
  });
});
