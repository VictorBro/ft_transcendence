import { Controller, Get, Headers, HttpStatus, Query, Res } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotModifiedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { SpeechInfo } from '@ft/shared';
import type { Response } from 'express';

import { RATE_LIMITS } from '../throttler/rate-limits';
import { SpeechInfoDto, SpeechQueryDto } from './speech.dto';
import { SpeechService } from './speech.service';

/**
 * A phrase is the same audio for everyone and forever: another model, voice
 * or style is another ETag, never a new body under the same one. So the
 * browser keeps it a year and never asks again. Private: the route needs a
 * session, so no shared cache on the way may hand it to a visitor.
 */
export const SPEECH_CACHE_CONTROL = 'private, max-age=31536000, immutable';

// Needs a session (the global AuthGuard): no visitor can make the api call Google.
@ApiTags('speech')
@Controller('speech')
export class SpeechController {
  constructor(private readonly speech: SpeechService) {}

  // Asked once per page by the Listen buttons: with no voice here, they use
  // the browser's, and are not drawn without one.
  @Get('info')
  @ApiOperation({ summary: 'Whether this server reads texts aloud. Never the key nor the voice' })
  @ApiOkResponse({ type: SpeechInfoDto })
  @ApiUnauthorizedResponse({ description: 'No valid session' })
  info(): SpeechInfo {
    return this.speech.info();
  }

  // GET, not POST: the same address is the same audio, so the browser's cache
  // and an <audio src> can both use it.
  // Its own limit per account, apart from the 100 of every route: a lesson
  // page warms the voice of each line it shows.
  @Get()
  @Throttle({ default: { limit: RATE_LIMITS.speech, ttl: 60_000 } })
  @ApiOperation({ summary: 'A text of a course language, read aloud by a neural voice (WAV)' })
  @ApiProduces('audio/wav')
  @ApiOkResponse({ description: 'The audio, 24 kHz mono WAV, cacheable for a year' })
  @ApiNotModifiedResponse({ description: 'If-None-Match names this audio: the browser has it' })
  @ApiBadRequestResponse({
    description: 'course.unknownLanguage, or request.invalid: a text empty or over 300 characters',
  })
  @ApiUnauthorizedResponse({ description: 'No valid session' })
  @ApiTooManyRequestsResponse({
    description: `server.rateLimited: over ${RATE_LIMITS.speech} a minute for this account`,
  })
  @ApiServiceUnavailableResponse({
    description:
      "llm.disabled: no voice on this server; llm.rateLimited: the key's quota, cooling down; llm.unavailable: the call failed. The browser then reads with its own voice",
  })
  async read(
    @Query() { lang, text }: SpeechQueryDto,
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    // The tag is known before any audio: a browser that has it gets a 304
    // without a look in Redis.
    const tag = this.speech.tagOf(lang, text);
    if (tag && ifNoneMatch?.split(',').some((etag) => etag.trim() === `"${tag}"`)) {
      response.setHeader('ETag', `"${tag}"`);
      response.setHeader('Cache-Control', SPEECH_CACHE_CONTROL);
      response.status(HttpStatus.NOT_MODIFIED).end();
      return;
    }

    const { audio, tag: read } = await this.speech.read(lang, text);
    response.setHeader('Content-Type', 'audio/wav');
    response.setHeader('Content-Length', String(audio.length));
    response.setHeader('ETag', `"${read}"`);
    response.setHeader('Cache-Control', SPEECH_CACHE_CONTROL);
    response.status(HttpStatus.OK).end(audio);
  }
}
