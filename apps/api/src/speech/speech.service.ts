import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { normalizeSpeechText, type Language, type SpeechInfo } from '@ft/shared';
import { RESP_TYPES } from 'redis';

import { speechGenerationDuration, speechRequests } from '../metrics/metrics';
import { RedisService } from '../redis/redis.service';
import { GeminiSpeech, SPEECH_STYLE, SpeechError } from './gemini-speech';
import { readSpeechConfig } from './speech.config';

/** Every cached audio's key starts so: `redis-cli --scan --pattern 'speech:*'` finds them. */
export const SPEECH_KEY_PREFIX = 'speech:';

/**
 * How long a phrase stays in Redis after its last request: 30 days. Each hit
 * starts the 30 days again, so the lessons' phrases stay and a one-off text
 * goes. Not a year: a WAV is 48 kB a second, so a few thousand phrases already
 * weigh some hundred MB in the Redis the sessions live in. The browser keeps
 * its copy for a year anyway (Cache-Control in the controller).
 */
export const SPEECH_CACHE_TTL_S = 30 * 24 * 60 * 60;

/** A phrase, read aloud, and the tag that names it (the ETag, and the Redis key). */
export interface SpeechAudio {
  audio: Buffer;
  tag: string;
}

/**
 * Reads lesson texts aloud through Gemini's TTS, once per phrase.
 *
 * A phrase is the same audio for every learner, so it is generated once and
 * kept in Redis; a second request for a text being generated waits for the
 * first instead of calling again. After a 429, every call is refused until
 * Google's window passes: each one would spend the quota for nothing.
 *
 * Nothing in a lesson needs it: any refusal is a 503 and the browser reads
 * the text with its own voice.
 */
@Injectable()
export class SpeechService {
  private readonly logger = new Logger(SpeechService.name);
  private readonly speech: GeminiSpeech | null;
  /** The calls running now, by tag. */
  private readonly running = new Map<string, Promise<Buffer>>();
  /** No call to Google before this time (ms), set by a 429. */
  private coolUntil = 0;

  constructor(
    config: ConfigService,
    private readonly redis: RedisService,
  ) {
    const found = readSpeechConfig({
      LLM_PROVIDER: config.get('LLM_PROVIDER'),
      LLM_API_KEY: config.get('LLM_API_KEY'),
      TTS_MODEL: config.get('TTS_MODEL'),
      TTS_VOICE: config.get('TTS_VOICE'),
    });
    this.speech = found ? new GeminiSpeech(found) : null;
  }

  /** Whether this server reads texts aloud: what GET /speech/info tells the browser. */
  info(): SpeechInfo {
    return { available: this.speech !== null };
  }

  /**
   * The tag of a text in a language: sha256 of everything that changes the
   * audio. Another model, voice or style is another tag, so a change in .env
   * never serves the old voice. The text is normalized first, so "a  b" and
   * "a b" share one. Null when this server has no voice.
   */
  tagOf(lang: Language, text: string): string | null {
    if (!this.speech) return null;
    return createHash('sha256')
      .update(
        [this.speech.model, this.speech.voice, lang, SPEECH_STYLE, normalizeSpeechText(text)].join(
          '\n',
        ),
      )
      .digest('hex');
  }

  /**
   * The text read aloud, from Redis or from Google. Throws a 503:
   * - llm.disabled when this server has no voice (LLM_PROVIDER is not gemini)
   * - llm.rateLimited while a 429 cools down
   * - llm.unavailable when the call gave no audio
   * `now` is a parameter so the spec can move the clock.
   */
  async read(lang: Language, text: string, now = Date.now()): Promise<SpeechAudio> {
    const said = normalizeSpeechText(text);
    const tag = this.tagOf(lang, said);
    if (!this.speech || !tag) return this.refuse('llm.disabled');

    const cached = await this.fromCache(tag);
    if (cached) {
      speechRequests.inc({ result: 'cache' });
      return { audio: cached, tag };
    }

    const running = this.running.get(tag);
    if (running) {
      speechRequests.inc({ result: 'shared' });
      // Its failure was counted once, by the request that made the call.
      const audio = await running.catch(() => {
        throw new ServiceUnavailableException('llm.unavailable');
      });
      return { audio, tag };
    }

    if (now < this.coolUntil) return this.refuse('llm.rateLimited');

    const call = this.generate(this.speech, lang, said, tag);
    this.running.set(tag, call);
    try {
      const audio = await call;
      speechRequests.inc({ result: 'generated' });
      return { audio, tag };
    } catch (error) {
      if (error instanceof SpeechError && error.reason === 'rate_limited') {
        this.coolUntil = now + (error.retryAfterMs ?? 0);
      }
      // Counted as failed, not unavailable: the call was made and gave nothing.
      speechRequests.inc({ result: 'failed' });
      throw new ServiceUnavailableException('llm.unavailable');
    } finally {
      this.running.delete(tag);
    }
  }

  private refuse(code: 'llm.disabled' | 'llm.rateLimited' | 'llm.unavailable'): never {
    speechRequests.inc({ result: 'unavailable' });
    throw new ServiceUnavailableException(code);
  }

  /** One call to Google, timed and logged, then stored. */
  private async generate(
    speech: GeminiSpeech,
    lang: Language,
    text: string,
    tag: string,
  ): Promise<Buffer> {
    const end = speechGenerationDuration.startTimer({ model: speech.model });
    try {
      const audio = await speech.synthesize(lang, text);
      end({ outcome: 'ok' });
      this.logger.log(`speech: ${lang}, ${text.length} chars, ${audio.length} bytes`);
      await this.toCache(tag, audio);
      return audio;
    } catch (error) {
      const reason = error instanceof SpeechError ? error.reason : 'unexpected';
      end({ outcome: reason });
      // The message holds Google's answer, never the key nor the learner.
      this.logger.warn(`speech: ${lang}, ${reason}: ${(error as Error).message}`);
      throw error;
    }
  }

  /**
   * The cached audio, its 30 days started again, or null. Redis is a cache
   * here: when it fails, the phrase is generated as if it were not there.
   * The client hands strings by default: this one, Buffers, so the bytes
   * come back as they went in.
   */
  private async fromCache(tag: string): Promise<Buffer | null> {
    try {
      return await this.redis.client
        .withTypeMapping({ [RESP_TYPES.BLOB_STRING]: Buffer })
        .getEx(SPEECH_KEY_PREFIX + tag, { type: 'EX', value: SPEECH_CACHE_TTL_S });
    } catch (error) {
      this.logger.warn(`speech: cache read failed: ${(error as Error).message}`);
      return null;
    }
  }

  /** Stores the audio for 30 days. A failure is logged: the learner still gets the audio. */
  private async toCache(tag: string, audio: Buffer): Promise<void> {
    try {
      await this.redis.client.set(SPEECH_KEY_PREFIX + tag, audio, {
        expiration: { type: 'EX', value: SPEECH_CACHE_TTL_S },
      });
    } catch (error) {
      this.logger.warn(`speech: cache write failed: ${(error as Error).message}`);
    }
  }
}
