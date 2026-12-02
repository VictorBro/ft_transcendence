import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { LEARNABLE_LANGUAGES } from '@ft/shared';
import type { Language, SessionUser } from '@ft/shared';

import { LessonsService } from './lessons.service';
import {
  AchievementListDto,
  LessonCardDto,
  LessonPageDto,
  LessonQueryDto,
  TodayDto,
} from './lessons.dto';
import { CurrentUser } from '../auth/auth.decorators';
import { LangParam } from '../validation.pipe';

/*
 * Think of the controller as a waiter. It takes the order (the HTTP request),
 * passes it to the kitchen (LessonsService), and brings back what the service
 * returns. It does no work itself, so each route is a single line.
 *
 * The @… decorators are labels that Nest reads:
 *   @Get('…')            → the URL this method answers
 *   @Api…                → only for Swagger (/api/docs): what the route does
 *                          and which answers it can give
 *   @CurrentUser()       → the logged in user, with their id and timeZone
 *   @Param('lang', …)    → the :lang part of the URL, checked by LangParam
 *   @Query()             → what comes after the ? in the URL
 *
 * The attempt routes (#145) are in AttemptsController, under the same prefix.
 *
 * `new Date()` is created here, once per request, and not in the service.
 * The service receives the time as a parameter, so a test can pass any date.
 *
 * @ApiParam is written once, on the class, and it applies to every route.
 * Without it Swagger would drop the lang parameter, because `Language` is
 * only a TypeScript type and Swagger cannot see types.
 */
@ApiTags('lessons')
@ApiParam({ name: 'lang', enum: [...LEARNABLE_LANGUAGES] })
// Every route of this class starts with /courses/:lang. :lang is a slot in
// the URL that Nest fills in: /courses/fr/today gives lang = 'fr'.
@Controller('courses/:lang')
export class LessonsController {
  // Nest creates the service and passes it in by itself (dependency injection).
  constructor(private readonly lessons: LessonsService) {}

  /**
   * GET /courses/:lang/today: today's lessons, streak and progress.
   * 404 when there is no course, 409 before the placement test.
   */
  @Get('today')
  @ApiOperation({ summary: "Today's lessons, streak and progress" })
  @ApiOkResponse({ type: TodayDto })
  @ApiUnauthorizedResponse({ description: 'No valid session' })
  @ApiNotFoundResponse({ description: 'No course in that language' })
  @ApiConflictResponse({ description: 'The course has no level yet (no placement)' })
  today(@CurrentUser() user: SessionUser, @Param('lang', LangParam) lang: Language) {
    return this.lessons.today(user.id, lang, user.timeZone, new Date());
  }

  /**
   * GET /courses/:lang/lessons?q=…&sort=…&page=…: one page of the lesson search.
   * 404 when there is no course, 409 before the placement test.
   * LessonQueryDto checks the params first and fixes bad values, so sort=foo or
   * page=0 never give a 400. The method is not called `lessons`, because that
   * name is already taken by the service in the constructor.
   */
  @Get('lessons')
  @ApiOperation({ summary: "Search the level's lessons: filters, text, sort, groups and pages" })
  @ApiOkResponse({ type: LessonPageDto })
  @ApiUnauthorizedResponse({ description: 'No valid session' })
  @ApiNotFoundResponse({ description: 'No course in that language' })
  @ApiConflictResponse({ description: 'The course has no level yet (no placement)' })
  listLessons(
    @CurrentUser() user: SessionUser,
    @Param('lang', LangParam) lang: Language,
    @Query() query: LessonQueryDto,
  ) {
    return this.lessons.lessons(user.id, lang, user.timeZone, new Date(), query);
  }

  /**
   * GET /courses/:lang/lessons/:id: the card of one lesson. There is no 409
   * here, because a course without a level can still open a lesson.
   * 404 when there is no course, or no such lesson in it.
   */
  @Get('lessons/:id')
  @ApiOperation({ summary: 'One lesson card, also before placement' })
  @ApiOkResponse({ type: LessonCardDto })
  @ApiUnauthorizedResponse({ description: 'No valid session' })
  @ApiNotFoundResponse({ description: 'No course in that language, or no such lesson in it' })
  getLesson(
    @CurrentUser() user: SessionUser,
    @Param('lang', LangParam) lang: Language,
    @Param('id') id: string,
  ) {
    return this.lessons.lesson(user.id, lang, id);
  }

  /**
   * GET /courses/:lang/achievements: the sixteen achievements with their bars.
   * Same course checks as today: 404 without a course, 409 before placement.
   */
  @Get('achievements')
  @ApiOperation({ summary: 'All sixteen achievements: progress, and the day each was earned' })
  @ApiOkResponse({ type: AchievementListDto })
  @ApiUnauthorizedResponse({ description: 'No valid session' })
  @ApiNotFoundResponse({ description: 'No course in that language' })
  @ApiConflictResponse({ description: 'The course has no level yet (no placement)' })
  achievements(@CurrentUser() user: SessionUser, @Param('lang', LangParam) lang: Language) {
    return this.lessons.achievements(user.id, lang);
  }
}
