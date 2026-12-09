import { SPEECH_TEXT_MAX_LENGTH } from '@ft/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createServerVoice,
  createSpeechInfo,
  createSpeechWarmer,
  loadSpeechAvailable,
  speechUrl,
  type AudioLike,
} from './speech-client';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('speechUrl', () => {
  it('asks for the text the browser voice would say, normalized', () => {
    expect(speechUrl('fr', '  Je  vais ___ la gare ')).toBe(
      '/api/speech?lang=fr&text=Je+vais%2C+la+gare',
    );
  });

  it('gives one address for the same words', () => {
    expect(speechUrl('de', 'Guten\n Tag')).toBe(speechUrl('de', 'Guten Tag'));
    expect(speechUrl('fr', 'Café')).toBe(speechUrl('fr', 'Café'));
  });

  it('is null for nothing to say, or a text longer than the api reads', () => {
    expect(speechUrl('en', ' ___ ')).toBeNull();
    expect(speechUrl('en', 'a'.repeat(SPEECH_TEXT_MAX_LENGTH + 1))).toBeNull();
    expect(speechUrl('en', 'a'.repeat(SPEECH_TEXT_MAX_LENGTH))).not.toBeNull();
  });
});

describe('loadSpeechAvailable', () => {
  const respond = (status: number, body: unknown) =>
    vi.fn(
      async () =>
        new Response(JSON.stringify(body), {
          status,
          headers: { 'content-type': 'application/json' },
        }),
    );

  it('reads available from /api/speech/info, with the session cookie', async () => {
    const fetchMock = respond(200, { available: true });
    vi.stubGlobal('fetch', fetchMock);

    await expect(loadSpeechAvailable()).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/speech/info',
      expect.objectContaining({ credentials: 'same-origin' }),
    );
  });

  it('is false when the server says no, refuses, or cannot be reached', async () => {
    vi.stubGlobal('fetch', respond(200, { available: false }));
    await expect(loadSpeechAvailable()).resolves.toBe(false);
    vi.stubGlobal('fetch', respond(401, { message: 'auth.required' }));
    await expect(loadSpeechAvailable()).resolves.toBe(false);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(loadSpeechAvailable()).resolves.toBe(false);
  });
});

describe('createSpeechInfo', () => {
  it('asks once, and tells the listeners when the server has a voice', async () => {
    const load = vi.fn().mockResolvedValue(true);
    const info = createSpeechInfo(load);
    const listener = vi.fn();
    info.subscribe(listener);

    expect(info.available()).toBe(false);
    info.ensure();
    info.ensure();
    await vi.waitFor(() => expect(info.available()).toBe(true));

    expect(load).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('stays false, quietly, when the answer is no or the request fails', async () => {
    for (const load of [vi.fn().mockResolvedValue(false), vi.fn().mockRejectedValue(new Error())]) {
      const info = createSpeechInfo(load);
      const listener = vi.fn();
      info.subscribe(listener);
      info.ensure();
      await Promise.resolve();
      await Promise.resolve();
      expect(info.available()).toBe(false);
      expect(listener).not.toHaveBeenCalled();
    }
  });

  it('stops telling a listener that unsubscribed', async () => {
    const info = createSpeechInfo(async () => true);
    const listener = vi.fn();
    info.subscribe(listener)();
    info.ensure();
    await vi.waitFor(() => expect(info.available()).toBe(true));
    expect(listener).not.toHaveBeenCalled();
  });
});

/** An audio element whose events and play() the test drives. */
class FakeAudio implements AudioLike {
  readonly listeners: Record<string, (() => void)[]> = {};
  paused = false;
  played = vi.fn<() => Promise<void>>();
  constructor(
    readonly src: string,
    playResult: Promise<void>,
  ) {
    this.played.mockReturnValue(playResult);
  }
  play() {
    return this.played();
  }
  pause() {
    this.paused = true;
  }
  addEventListener(type: 'playing' | 'error', listener: () => void) {
    (this.listeners[type] ??= []).push(listener);
  }
  emit(type: 'playing' | 'error') {
    this.listeners[type]?.forEach((listener) => listener());
  }
}

function voice(playResult: () => Promise<void> = () => Promise.resolve()) {
  let clock = 0;
  const timers: { run: () => void; cleared: boolean }[] = [];
  const audios: FakeAudio[] = [];
  const player = createServerVoice({
    createAudio: (src) => {
      const audio = new FakeAudio(src, playResult());
      audios.push(audio);
      return audio;
    },
    now: () => clock,
    setTimer: (run) => {
      const timer = { run, cleared: false };
      timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => ((timer as { cleared: boolean }).cleared = true),
    coolDownMs: 60_000,
  });
  return {
    player,
    audios,
    timers,
    advance: (ms: number) => (clock += ms),
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createServerVoice', () => {
  it('plays the address in the click, and keeps the browser voice out of it', async () => {
    const { player, audios, timers } = voice();
    const fallback = vi.fn();

    player.play('/api/speech?lang=fr&text=Bonjour', fallback);
    audios[0]!.emit('playing');
    await flush();

    expect(audios[0]!.src).toBe('/api/speech?lang=fr&text=Bonjour');
    expect(audios[0]!.played).toHaveBeenCalledTimes(1);
    expect(timers[0]!.cleared).toBe(true);
    expect(fallback).not.toHaveBeenCalled();
  });

  it('falls back to the browser voice once when the audio fails (a 503, a 429, the network)', async () => {
    const { player, audios } = voice();
    const fallback = vi.fn();

    player.play('/a', fallback);
    audios[0]!.emit('error');
    audios[0]!.emit('error');

    expect(fallback).toHaveBeenCalledTimes(1);
    expect(audios[0]!.paused).toBe(true);
  });

  it('falls back when play() is refused', async () => {
    const { player } = voice(() => Promise.reject(new DOMException('no', 'NotAllowedError')));
    const fallback = vi.fn();

    player.play('/a', fallback);
    await flush();

    expect(fallback).toHaveBeenCalledTimes(1);
  });

  it('falls back when the audio has not started in time', () => {
    const { player, audios, timers } = voice();
    const fallback = vi.fn();

    player.play('/a', fallback);
    timers[0]!.run();

    expect(fallback).toHaveBeenCalledTimes(1);
    expect(audios[0]!.paused).toBe(true);
  });

  it('after a failure, goes straight to the browser voice for a minute', () => {
    const { player, audios, advance } = voice();
    player.play('/a', vi.fn());
    audios[0]!.emit('error');

    const fallback = vi.fn();
    advance(59_999);
    expect(player.usable()).toBe(false);
    player.play('/b', fallback);
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(audios).toHaveLength(1);

    advance(1);
    expect(player.usable()).toBe(true);
    player.play('/b', fallback);
    expect(audios).toHaveLength(2);
  });

  it('stops the playing audio when another Listen is pressed, without falling back', async () => {
    let reject: (error: Error) => void = () => undefined;
    const { player, audios } = voice(() => new Promise<void>((_, no) => (reject = no)));
    const first = vi.fn();

    player.play('/a', first);
    const aborted = reject;
    player.play('/b', vi.fn());
    // A play() interrupted by pause() rejects with an AbortError.
    aborted(new DOMException('interrupted', 'AbortError'));
    audios[0]!.emit('error');
    await flush();

    expect(audios[0]!.paused).toBe(true);
    expect(audios[1]!.paused).toBe(false);
    expect(first).not.toHaveBeenCalled();
    expect(player.usable()).toBe(true);
  });

  it('stop() silences the audio, and its late failure does nothing', () => {
    const { player, audios, timers } = voice();
    const fallback = vi.fn();

    player.play('/a', fallback);
    player.stop();
    timers[0]!.run();
    audios[0]!.emit('error');

    expect(audios[0]!.paused).toBe(true);
    expect(timers[0]!.cleared).toBe(true);
    expect(fallback).not.toHaveBeenCalled();
  });
});

describe('createSpeechWarmer', () => {
  const ok = () => vi.fn(async () => new Response('RIFF', { status: 200 }));

  it('asks for each address once, with the session cookie, and reads the body', async () => {
    const response = new Response('RIFF', { status: 200 });
    const read = vi.spyOn(response, 'arrayBuffer');
    const get = vi.fn(async () => response);
    const warm = createSpeechWarmer({ fetch: get as unknown as typeof fetch });

    warm('/a');
    warm('/a');
    await flush();

    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith('/a', { credentials: 'same-origin' });
    expect(read).toHaveBeenCalled();
  });

  it('keeps under its share of the per-minute limit, and starts again a minute later', () => {
    let clock = 0;
    const get = ok();
    const warm = createSpeechWarmer({
      fetch: get as unknown as typeof fetch,
      now: () => clock,
      perMinute: 2,
    });

    warm('/a');
    warm('/b');
    warm('/c');
    expect(get).toHaveBeenCalledTimes(2);

    clock = 60_000;
    warm('/c');
    expect(get).toHaveBeenCalledTimes(3);
    expect(get).toHaveBeenLastCalledWith('/c', expect.anything());
  });

  it('warms nothing while the server voice rests', () => {
    const get = ok();
    const warm = createSpeechWarmer({
      fetch: get as unknown as typeof fetch,
      usable: () => false,
    });

    warm('/a');
    expect(get).not.toHaveBeenCalled();
  });

  it('swallows a failed warm-up: the click asks again', async () => {
    const get = vi.fn().mockRejectedValue(new TypeError('offline'));
    const warm = createSpeechWarmer({ fetch: get as unknown as typeof fetch });

    warm('/a');
    await flush();
    expect(get).toHaveBeenCalledTimes(1);
  });
});
