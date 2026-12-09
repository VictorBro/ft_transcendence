import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GeminiSpeech, SPEECH_STYLE, SpeechError } from './gemini-speech';
import { pcmToWav } from './wav';

const options = { apiKey: 'test-key', model: 'tts-test', voice: 'Sulafat' };
const WAV = pcmToWav(Buffer.alloc(480, 1));

const json = (body: object, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

/** An interaction as Google sends it, with one audio piece. */
function reply(data: Buffer, mime_type = 'audio/wav', status = 'completed') {
  return json({
    status,
    steps: [
      {
        type: 'model_output',
        content: [{ type: 'audio', mime_type, data: data.toString('base64') }],
      },
    ],
  });
}

describe('GeminiSpeech', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const speech = new GeminiSpeech(options);

  beforeEach(() => vi.stubGlobal('fetch', fetchMock));
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  async function failure(response: Response | Error): Promise<SpeechError> {
    if (response instanceof Error) fetchMock.mockRejectedValueOnce(response);
    else fetchMock.mockResolvedValueOnce(response);
    const error = await speech.synthesize('fr', 'Bonjour').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SpeechError);
    return error as SpeechError;
  }

  it('posts the words verbatim, the delivery as a style, the voice and the accent, the key in a header', async () => {
    fetchMock.mockResolvedValueOnce(reply(WAV));

    await speech.synthesize('de', 'Ich hätte gern einen Kaffee.');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    expect(String(url)).not.toContain('test-key');
    expect(init).toMatchObject({
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': 'test-key' },
      signal: expect.any(AbortSignal),
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      model: 'tts-test',
      input: [
        {
          type: 'user_input',
          content: [
            {
              type: 'text',
              text: 'Ich hätte gern einen Kaffee.',
              annotations: [{ type: 'speech_metadata', style: SPEECH_STYLE }],
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: { speech_config: [{ voice: 'Sulafat', language: 'de-DE' }] },
    });
  });

  it.each([
    ['fr', 'fr-FR'],
    ['en', 'en-GB'],
  ] as const)('reads %s with the %s accent', async (lang, locale) => {
    fetchMock.mockResolvedValueOnce(reply(WAV));
    await speech.synthesize(lang, 'x');
    const body = JSON.parse(fetchMock.mock.calls[0][1]?.body as string);
    expect(body.generation_config.speech_config[0].language).toBe(locale);
  });

  it('gives back the WAV file Google sends', async () => {
    fetchMock.mockResolvedValueOnce(reply(WAV));
    await expect(speech.synthesize('fr', 'Bonjour')).resolves.toEqual(WAV);
  });

  it('wraps bare 24 kHz samples in a WAV header', async () => {
    const pcm = Buffer.alloc(96, 3);
    fetchMock.mockResolvedValueOnce(reply(pcm, 'audio/L16;codec=pcm;rate=24000'));
    const audio = await speech.synthesize('fr', 'Bonjour');
    expect(audio.toString('ascii', 0, 4)).toBe('RIFF');
    expect(audio.subarray(44)).toEqual(pcm);
  });

  it('is rate_limited on a 429, for as long as Retry-After says', async () => {
    const error = await failure(json({ error: { code: 429 } }, 429, { 'retry-after': '17' }));
    expect(error.reason).toBe('rate_limited');
    expect(error.retryAfterMs).toBe(17_000);
  });

  it('waits a minute after a 429 that does not say', async () => {
    expect((await failure(json({}, 429))).retryAfterMs).toBe(60_000);
  });

  it.each([408, 500, 503])('is unreachable on a %i', async (status) => {
    expect((await failure(json({}, status))).reason).toBe('unreachable');
  });

  it('is unreachable when the call itself fails', async () => {
    expect((await failure(new TypeError('fetch failed'))).reason).toBe('unreachable');
  });

  it.each([400, 403, 404])(
    'is an http_error on a %i, without the key in the message',
    async (status) => {
      const error = await failure(json({ error: { message: 'bad voice' } }, status));
      expect(error.reason).toBe('http_error');
      expect(error.message).toContain('bad voice');
      expect(error.message).not.toContain('test-key');
    },
  );

  it.each([
    ['a body that is not JSON', new Response('<html>', { status: 200 })],
    [
      'no audio',
      json({ status: 'completed', steps: [{ content: [{ type: 'text', text: 'hi' }] }] }),
    ],
    ['an unfinished interaction', reply(WAV, 'audio/wav', 'failed')],
    ['audio it cannot read', reply(WAV, 'audio/mulaw')],
  ])('is invalid on %s', async (_, response) => {
    expect((await failure(response)).reason).toBe('invalid');
  });
});
