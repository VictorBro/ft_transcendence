/**
 * WAV files, the one audio format the speech route sends.
 *
 * Gemini's TTS models answer either a whole WAV file (audio/wav, the 3.8
 * models) or bare samples (audio/L16;rate=24000, the earlier ones). Bare
 * samples have no header, so no browser can play them: pcmToWav puts the
 * 44-byte header of the WAV format in front of them.
 */

/** 16-bit signed little-endian samples, one channel: what Gemini's TTS sends. */
const BITS_PER_SAMPLE = 16;
const CHANNELS = 1;
/** Gemini's rate when the mime type does not give one. */
export const DEFAULT_SAMPLE_RATE = 24_000;

/**
 * A WAV file around raw PCM samples. The header is the classic RIFF one:
 * "RIFF" <size> "WAVE", then a "fmt " chunk that describes the samples,
 * then a "data" chunk that holds them.
 */
export function pcmToWav(pcm: Buffer, sampleRate = DEFAULT_SAMPLE_RATE): Buffer {
  const blockAlign = (CHANNELS * BITS_PER_SAMPLE) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  // The size of everything after these 8 bytes.
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // size of the fmt chunk
  header.writeUInt16LE(1, 20); // 1: plain PCM, no compression
  header.writeUInt16LE(CHANNELS, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * blockAlign, 28); // bytes per second
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(BITS_PER_SAMPLE, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

/** Whether the bytes start like a WAV file: "RIFF", a size, "WAVE". */
export function isWav(audio: Buffer): boolean {
  return (
    audio.length > 44 &&
    audio.toString('ascii', 0, 4) === 'RIFF' &&
    audio.toString('ascii', 8, 12) === 'WAVE'
  );
}

/**
 * Gemini's audio as a WAV file, by its mime type, or null for a format this
 * file cannot read (an empty answer, mu-law, anything new).
 * - audio/wav (or audio/x-wav): already a file, kept if it looks like one
 * - audio/L16 or audio/pcm, with an optional ";rate=…": bare samples, wrapped
 */
export function toWav(audio: Buffer, mimeType: string): Buffer | null {
  const [type = '', ...params] = mimeType.toLowerCase().split(';');
  if (type.trim() === 'audio/wav' || type.trim() === 'audio/x-wav') {
    return isWav(audio) ? audio : null;
  }
  if ((type.trim() === 'audio/l16' || type.trim() === 'audio/pcm') && audio.length > 0) {
    const rate = params.map((p) => /^\s*rate=(\d+)\s*$/.exec(p)?.[1]).find(Boolean);
    return pcmToWav(audio, rate ? Number(rate) : DEFAULT_SAMPLE_RATE);
  }
  return null;
}
