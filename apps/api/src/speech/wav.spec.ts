import { describe, expect, it } from 'vitest';

import { isWav, pcmToWav, toWav } from './wav';

describe('pcmToWav', () => {
  it('puts the 44-byte RIFF header of 16-bit mono PCM in front of the samples', () => {
    const pcm = Buffer.from([1, 2, 3, 4, 5, 6]);
    const wav = pcmToWav(pcm, 24_000);

    expect(wav.length).toBe(50);
    expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
    expect(wav.readUInt32LE(4)).toBe(42);
    expect(wav.toString('ascii', 8, 16)).toBe('WAVEfmt ');
    expect(wav.readUInt16LE(20)).toBe(1); // PCM
    expect(wav.readUInt16LE(22)).toBe(1); // mono
    expect(wav.readUInt32LE(24)).toBe(24_000);
    expect(wav.readUInt32LE(28)).toBe(48_000); // bytes per second
    expect(wav.readUInt16LE(32)).toBe(2);
    expect(wav.readUInt16LE(34)).toBe(16);
    expect(wav.toString('ascii', 36, 40)).toBe('data');
    expect(wav.readUInt32LE(40)).toBe(6);
    expect(wav.subarray(44)).toEqual(pcm);
    expect(isWav(wav)).toBe(true);
  });
});

describe('toWav', () => {
  const pcm = Buffer.alloc(100, 7);

  it('keeps a WAV file as it is', () => {
    const wav = pcmToWav(pcm);
    expect(toWav(wav, 'audio/wav')).toBe(wav);
  });

  it('wraps bare samples at the rate their mime type gives', () => {
    const wav = toWav(pcm, 'audio/L16;codec=pcm;rate=16000');
    expect(wav?.readUInt32LE(24)).toBe(16_000);
    expect(wav?.subarray(44)).toEqual(pcm);
  });

  it('wraps bare samples at 24 kHz when no rate is given', () => {
    expect(toWav(pcm, 'audio/pcm')?.readUInt32LE(24)).toBe(24_000);
  });

  it.each([
    ['audio/wav that is not a WAV file', pcm, 'audio/wav'],
    ['no samples', Buffer.alloc(0), 'audio/L16;rate=24000'],
    ['a format it cannot read', pcm, 'audio/mulaw'],
  ])('gives null for %s', (_, audio, mime) => {
    expect(toWav(audio, mime)).toBeNull();
  });
});
