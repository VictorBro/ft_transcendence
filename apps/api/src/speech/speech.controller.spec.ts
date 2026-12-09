import { ServiceUnavailableException } from '@nestjs/common';
import type { Response } from 'express';
import { describe, expect, it, vi } from 'vitest';

import { SPEECH_CACHE_CONTROL, SpeechController } from './speech.controller';
import type { SpeechService } from './speech.service';

const TAG = 'a'.repeat(64);
const AUDIO = Buffer.from('RIFF....WAVE');

/** Express's response, recording the headers, the status and the body. */
function fakeResponse() {
  const headers: Record<string, string> = {};
  const sent: { status?: number; body?: unknown } = {};
  const response = {
    setHeader: (name: string, value: string) => (headers[name] = value),
    status: (status: number) => {
      sent.status = status;
      return response;
    },
    end: (body?: unknown) => (sent.body = body),
  };
  return { headers, sent, response: response as unknown as Response };
}

function controller(read = vi.fn().mockResolvedValue({ audio: AUDIO, tag: TAG })) {
  const service = { tagOf: vi.fn(() => TAG), read } as unknown as SpeechService;
  return { read, controller: new SpeechController(service) };
}

describe('SpeechController', () => {
  it('sends the WAV, its ETag, and a year of cache', async () => {
    const { controller: c, read } = controller();
    const { headers, sent, response } = fakeResponse();

    await c.read({ lang: 'fr', text: 'Bonjour' }, undefined, response);

    expect(read).toHaveBeenCalledWith('fr', 'Bonjour');
    expect(sent).toEqual({ status: 200, body: AUDIO });
    expect(headers).toEqual({
      'Content-Type': 'audio/wav',
      'Content-Length': String(AUDIO.length),
      ETag: `"${TAG}"`,
      'Cache-Control': SPEECH_CACHE_CONTROL,
    });
    expect(SPEECH_CACHE_CONTROL).toBe('private, max-age=31536000, immutable');
  });

  it('answers 304 without reading anything when the browser has the audio', async () => {
    const { controller: c, read } = controller();
    const { headers, sent, response } = fakeResponse();

    await c.read({ lang: 'fr', text: 'Bonjour' }, `"other", "${TAG}"`, response);

    expect(read).not.toHaveBeenCalled();
    expect(sent.status).toBe(304);
    expect(sent.body).toBeUndefined();
    expect(headers.ETag).toBe(`"${TAG}"`);
  });

  it("lets the service's 503 through, for Nest to send as JSON", async () => {
    const { controller: c } = controller(
      vi.fn().mockRejectedValue(new ServiceUnavailableException('llm.disabled')),
    );
    const { sent, response } = fakeResponse();

    await expect(c.read({ lang: 'de', text: 'Hallo' }, undefined, response)).rejects.toThrow(
      'llm.disabled',
    );
    expect(sent.status).toBeUndefined();
  });
});
