import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma, UserLevel } from '../generated/prisma/client';
import {
  type AchievementCode,
  AchievementListSchema,
  ChallengeCodeSchema,
  CourseDay,
  ACHIEVEMENTS,
  DailyGoalSchema,
  Language,
  lessons as shared,
  LessonCard,
  LessonCardSchema,
  LessonId,
  LessonKind,
  LessonPageSchema,
  LessonQuery,
  LESSONS_PAGE_SIZE,
  LEVELS,
  SessionUser,
  TodaySchema,
} from '@ft/shared';
import {
  courseDay,
  currentStreak,
  isMet,
  levelAfter,
  levelProgress,
  merge,
  plan,
  RuleResult,
  statusOf,
  target,
} from './roadmap.rules';
import { checkCourse, findLesson, LESSON_SELECT, LessonRow } from './course-lookup';
import { currentDay, dayOf, latestDay, lockCourse, meetGoal, storedStreak } from './goal';
import { award } from './gamification';
import { type AchievementStats, challengeFor, progress, rankOf } from './gamification.rules';
import { filterCounts, searchLessons } from './lesson-search';

/*
 * This file uses 3 "selects". A select is a list we give to Prisma that says
 * "from this table, read only these columns". Without one, Prisma reads every
 * column. The Lesson table has a `brief` column that holds the whole lesson
 * content, and these routes must never send it. If we never ask for a column,
 * it cannot be sent by mistake.
 *
 * Each select is written once, so every query reads the same fields.
 * LESSON_SELECT is in course-lookup.ts, because the code of #82 also uses it
 * to read lessons.
 *
 * `as const` tells TypeScript that each value is exactly `true`, not just any
 * boolean. Thanks to this, Prisma knows exactly which fields a query returns
 * (see ResultRow below).
 */

/**
 * The columns we read from a user's course in one language (the UserLevel
 * table), and why we need each one:
 *   id          → to find the results of this course
 *   level       → A1, A2…, or null if the user has not done the placement
 *                 test yet (in that case the routes answer 409)
 *   dailyGoal   → the daily goal: 10, 30 or 60 minutes a day
 *   streak, bestStreak, lastGoalDay → to count the streak of days in a row
 *   xp, lastChallengeDay, lastChallengeCode, challengesDone → for the rank, the challenge and achievements (#95)
 */
const COURSE_SELECT = {
  id: true,
  level: true,
  dailyGoal: true,
  streak: true,
  bestStreak: true,
  lastGoalDay: true,
  xp: true,
  lastChallengeDay: true,
  lastChallengeCode: true,
  challengesDone: true,
} as const;

/**
 * The columns we read from a result (the LessonResult table), which records
 * what a user did on one lesson: which lesson, the score, the day and the
 * exact time. The same query also reads the lesson itself, for two reasons:
 * the rules need the lesson's level, and today() shows the lesson's card even
 * when the lesson belongs to an older level. The lesson is read with
 * LESSON_SELECT, so here too the `brief` is never read.
 */
const RESULT_SELECT = {
  lessonId: true,
  score: true,
  day: true,
  finishedAt: true,
  lesson: { select: LESSON_SELECT },
} as const;

/**
 * The type of one result row, as Prisma returns it. toRuleResult(row) needs
 * this type to know what `row` contains. Prisma can build the exact type from
 * a select. In plain words, this line means: "the type of what Prisma returns
 * when I read LessonResult with RESULT_SELECT". This works only because of the
 * `as const` above: without it, Prisma would not know the exact fields.
 * LessonRow is the same thing for the Lesson table; it is in course-lookup.ts,
 * next to LESSON_SELECT.
 */
type ResultRow = Prisma.LessonResultGetPayload<{ select: typeof RESULT_SELECT }>;

/**
 * Turns a result row read by Prisma into a RuleResult, the shape that the
 * rules in roadmap.rules.ts work with. Every route that reads results calls
 * it. Two fields change on the way:
 *   level → a result has no level of its own, so we copy its lesson's level
 *   day   → the database gives a Date; dayOf turns it into a text like
 *           "2026-10-12"
 */
function toRuleResult(row: ResultRow): RuleResult {
  return {
    lessonId: row.lessonId,
    level: row.lesson.level,
    score: row.score,
    day: dayOf(row.day),
    finishedAt: row.finishedAt,
  };
}

/**
 * Builds a lesson card, the object that the front end shows in its lists of
 * lessons. A card puts 2 things together:
 *   the lesson → the same for every user: title, summary, kind…
 *   the result → this user's own: did they do it, their score, which day
 *
 * If there is no result, the user never did the lesson: the status is 'todo',
 * and score, day and finishedAt are null. `result?.` reads a field only when
 * there is a result, and `?? null` turns a missing value into null.
 */
function toCard(lesson: LessonRow, result?: RuleResult): LessonCard {
  return {
    ...lesson,
    status: statusOf(result),
    score: result?.score ?? null,
    day: result?.day ?? null,
    finishedAt: result?.finishedAt.toISOString() ?? null,
  };
}

/**
 * Puts the results in a Map, a kind of phone book: you give a lesson id and
 * you get the user's result on that lesson. lessons() and today() use it to
 * find the result of each lesson quickly. A lesson the user never did has no
 * result: `get` returns undefined, and toCard then makes a 'todo' card.
 */
function resultsById(results: RuleResult[]): Map<LessonId, RuleResult> {
  return new Map(results.map((result) => [result.lessonId, result]));
}

/**
 * Builds a card for each lesson and puts them in a Map: you give a lesson id
 * and you get its card back.
 *
 * Only today() uses it. plan() returns lesson ids, but the front end needs
 * cards, so today() looks up each id here. Some lessons are in the list twice:
 * a lesson of the current level that also has a result. Such a lesson is
 * stored twice under the same id, but it is the same card both times, so the
 * second one simply replaces the first.
 */
function cardsById(
  lessons: LessonRow[],
  results: Map<LessonId, RuleResult>,
): Map<LessonId, LessonCard> {
  return new Map(lessons.map((lesson) => [lesson.id, toCard(lesson, results.get(lesson.id))]));
}

/**
 * Records a finished lesson, inside the caller's transaction: the course is
 * already locked and the lesson already checked. The last page of an attempt
 * calls it with the attempt's score; LessonsService.finish (the demo) too.
 *   1. the result: the best score stays, the day and time move to this finish
 *   2. the goal: meetGoal meets the day if this finish reached it
 *   3. the rewards: award adds the XP, the challenge and the achievements (#95),
 *      from what meetGoal returned, never from the row lockCourse loaded
 * `best` is for the results page: the score kept after the merge.
 */
export async function applyFinish(
  tx: Prisma.TransactionClient,
  course: UserLevel,
  lesson: Pick<LessonRow, 'id' | 'level' | 'kind'>,
  score: number,
  timeZone: string,
  now: Date,
) {
  const day = await currentDay(tx, course, timeZone, now);
  const key = { userLevelId: course.id, lessonId: lesson.id };
  const old = await tx.lessonResult.findUnique({
    where: { userLevelId_lessonId: key },
    select: RESULT_SELECT,
  });

  const result = merge(old ? toRuleResult(old) : undefined, lesson, score, day, now);
  const data = { score: result.score, day: new Date(day), finishedAt: now };
  await tx.lessonResult.upsert({
    where: { userLevelId_lessonId: key },
    create: { ...key, ...data },
    update: data,
  });

  const goal = await meetGoal(tx, course, day);
  // A lesson finished twice in a day counts once: the first time.
  const countedToday = old === null || dayOf(old.day) !== day;
  const rewards = await award(tx, course, day, {
    type: 'finish',
    goal,
    lesson,
    score,
    oldBest: old?.score ?? null,
    countedToday,
  });
  return shared.player.ResultsFinishSchema.parse({
    countedToday,
    doneCount: goal.doneCount,
    target: target(DailyGoalSchema.parse(course.dailyGoal)),
    goalJustMet: goal.justMet,
    best: result.score,
    ...rewards,
  });
}

/*
 * Before a route sends its answer, the answer is checked with its schema from
 * the shared package (LessonCardSchema, LessonPageSchema or TodaySchema). If
 * one card is wrong, the whole answer fails with a 500 error. We want this,
 * for three reasons:
 *   - the seed already checks every lesson with the same rules, and the
 *     finish route checks every score. So a card that fails here means the
 *     data is broken. That is a bug we want to see in the log, not to hide.
 *   - if we silently removed the bad card, `total` would no longer match the
 *     number of `items`.
 *   - the card schema is strict, and that is what makes sure a `brief` is
 *     never sent.
 */
@Injectable()
export class LessonsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Reads the user's course in one language. Returns null if the user never
   * started this language. A user has only one course per language, so userId
   * and lang together point to exactly one row: that is the `userId_lang` key.
   *
   * It never throws an error itself. The caller passes the result to
   * checkCourse (course-lookup.ts), which picks the error. This way every
   * route of a course, the ones of #82 included, gives the same errors.
   */
  private findCourse(userId: string, lang: Language) {
    return this.prisma.userLevel.findUnique({
      where: { userId_lang: { userId, lang } },
      select: COURSE_SELECT,
    });
  }

  /**
   * Loads the data that both today() and lessons() need first. It returns the
   * course, its level, the lessons of that level, all the results of the
   * course, and the current day of the course.
   */
  private async load(userId: string, lang: Language, timeZone: string, now: Date) {
    // If the course has no level yet, the user has not done the placement
    // test, so we cannot know which lessons to show. `placed: true` tells
    // checkCourse to throw a 409 in that case. After this line, TypeScript
    // knows the level is not null.
    const course = checkCourse(await this.findCourse(userId, lang), { placed: true });
    const level = course.level;

    // The 2 queries do not depend on each other, so they run at the same time.
    // We read the results of every level, not only the current one: if the
    // level changes at noon, the lessons of the old level that the user
    // finished this morning must still be in today's done list.
    // Every lesson of the level, ready or not: the list shows them all.
    const [lessons, results] = await Promise.all([
      this.prisma.lesson.findMany({
        where: { lang, level },
        orderBy: { position: 'asc' },
        select: LESSON_SELECT,
      }),
      this.prisma.lessonResult.findMany({
        where: { userLevelId: course.id },
        select: RESULT_SELECT,
      }),
    ]);

    // Today in the user's time zone, but never before the newest day we know
    // of: flying west could otherwise send the user back to a day already done.
    const day = courseDay(
      now,
      timeZone,
      latestDay([...results.map((result) => result.day), course.lastGoalDay]),
    );

    return { course, level, lessons, results, day };
  }

  /**
   * GET /courses/:lang/lessons. The controller calls it to get one page of
   * the level's lessons. We build a card for each lesson, then searchLessons
   * (lesson-search.ts) filters, sorts and cuts them into a page, and
   * filterCounts counts how many cards each filter would show. Only the
   * current level's lessons appear: the cards are built from `lessons`, so a
   * result from an older level is never turned into a card here.
   */
  async lessons(userId: string, lang: Language, timeZone: string, now: Date, query: LessonQuery) {
    const { lessons, results: rows, day } = await this.load(userId, lang, timeZone, now);
    const results = resultsById(rows.map(toRuleResult));
    const levelCards = lessons.map((lesson) => toCard(lesson, results.get(lesson.id)));
    const search = searchLessons(levelCards, query, lang);

    return LessonPageSchema.parse({
      day,
      levelTotal: lessons.length,
      ...search,
      pageSize: LESSONS_PAGE_SIZE,
      counts: filterCounts(levelCards, query, lang),
    });
  }

  /**
   * GET /courses/:lang/lessons/:id. Returns the card of one lesson.
   * Here checkCourse is called without `placed`, so there is no 409: a course
   * without a level can still open a lesson. findLesson only looks in this
   * language, so the id of a lesson in another language gives a 404, the same
   * as an id that does not exist or has the wrong format.
   */
  async lesson(userId: string, lang: Language, id: string) {
    // We check the course first, alone. findLesson can also throw, and when
    // there is no course the error must be course.notFound, not lesson.notFound.
    const course = checkCourse(await this.findCourse(userId, lang));

    // We look for the lesson before its result. A missing id, or one with the
    // wrong format, stops here, so we only search for the result of a lesson
    // that exists.
    const lesson = await findLesson(this.prisma, lang, id);
    const row = await this.prisma.lessonResult.findFirst({
      where: { lessonId: lesson.id, userLevelId: course.id },
      select: RESULT_SELECT,
    });

    return LessonCardSchema.parse(toCard(lesson, row ? toRuleResult(row) : undefined));
  }

  /**
   * GET /courses/:lang/today. Returns what the user should do today: the
   * lessons done, proposed and extra (plan gives ids, and cardsById turns
   * them into cards), the daily
   * target, the streak of days, and the progress in the level. Proposed,
   * extra and progress read the level's ready lessons only.
   *
   * About `results: rows`: load returns Prisma rows, but the rules need
   * RuleResults. So we rename the rows to `rows` and keep the name `results`
   * for the RuleResults. Each row is converted only once.
   */
  async today(userId: string, lang: Language, timeZone: string, now: Date) {
    const {
      course,
      level,
      lessons,
      results: rows,
      day,
    } = await this.load(userId, lang, timeZone, now);

    const goal = DailyGoalSchema.parse(course.dailyGoal);
    const results = rows.map(toRuleResult);
    // First the lessons that have a result, even from an older level: if the
    // level changes at noon, a lesson done this morning is still in done.
    // Then every lesson of the current level, done or not.
    const cards = cardsById([...rows.map((row) => row.lesson), ...lessons], resultsById(results));
    const toCards = (ids: LessonId[]) => ids.map((id) => cards.get(id)!);
    const { done, proposed, extra } = plan(lessons, results, day, goal);

    const streak = storedStreak(course);

    // The codes earned on the course day, in catalogue order like the achievements page.
    const earnedRows = await this.prisma.userAchievement.findMany({
      where: { userLevelId: course.id, day: new Date(day) },
      select: { code: true },
    });
    const earnedCodes = new Set(earnedRows.map((row) => row.code));

    return TodaySchema.parse({
      day,
      target: target(goal),
      met: isMet(done.length, goal),
      done: toCards(done),
      proposed: toCards(proposed),
      extra: toCards(extra),
      streak: {
        current: currentStreak(streak, day),
        best: course.bestStreak,
        today: streak.lastGoalDay === day,
      },
      progress: levelProgress(lessons, results),
      levelAfter: levelAfter(level),
      xp: { total: course.xp, ...rankOf(course.xp) },
      challenge: challengeOfToday(course, day, lessons),
      earnedToday: ACHIEVEMENTS.map((achievement) => achievement.code).filter((code) =>
        earnedCodes.has(code),
      ),
    });
  }

  /**
   * GET /courses/:lang/achievements: all sixteen, in catalogue order, with the
   * bar of each and the day it was earned on (null until then). Codes only:
   * the page translates them.
   *
   * The language's lessons are read once, then cut per level for levelProgress.
   * The bar is the current state; an earned achievement keeps its day even if a
   * level later gains a lesson and its bar drops.
   */
  async achievements(userId: string, lang: Language) {
    const course = checkCourse(await this.findCourse(userId, lang), { placed: true });

    const [lessons, rows, stored] = await Promise.all([
      this.prisma.lesson.findMany({
        where: { lang },
        select: { id: true, level: true, position: true, ready: true },
      }),
      this.prisma.lessonResult.findMany({
        where: { userLevelId: course.id },
        select: RESULT_SELECT,
      }),
      this.prisma.userAchievement.findMany({
        where: { userLevelId: course.id },
        select: { code: true, day: true },
      }),
    ]);
    const results = rows.map(toRuleResult);
    const days = new Map(stored.map((row) => [row.code, dayOf(row.day)]));

    const stats: AchievementStats = {
      finished: results.length,
      passed: results.filter((result) => statusOf(result) === 'done').length,
      bestStreak: course.bestStreak,
      challengesDone: course.challengesDone,
      levels: Object.fromEntries(
        LEVELS.map((level) => [
          level,
          levelProgress(
            lessons.filter((lesson) => lesson.level === level),
            results,
          ),
        ]),
      ),
    };

    return AchievementListSchema.parse({
      items: ACHIEVEMENTS.map((achievement) => {
        const code: AchievementCode = achievement.code;
        const level = 'level' in achievement ? stats.levels[achievement.level] : undefined;
        return {
          code,
          day: days.get(code) ?? null,
          ...progress(code, stats),
          level:
            level === undefined
              ? null
              : {
                  total: level.total,
                  attempted: level.attempted,
                  passed: level.passed,
                  needed: level.needed,
                },
        };
      }),
    });
  }

  /**
   * Finishes a lesson with a given score, for the demo replay of #85 only
   * (the seed, when DEMO_PASSWORD is set): no route calls it. One transaction under the course
   * lock, then applyFinish.
   */
  finish(user: SessionUser, lang: Language, id: LessonId, score: number, now: Date) {
    return this.prisma.$transaction(async (tx) => {
      const course = checkCourse(await lockCourse(tx, user.id, lang), { placed: true });
      const lesson = await findLesson(tx, lang, id, { readyOnly: true });
      return applyFinish(tx, course, lesson, score, user.timeZone, now);
    });
  }
}

/**
 * Today's challenge. Done today, it is the code stored when it was done, so
 * a level change or a newly ready kind later that day does not move it.
 * Undone, it is derived from the ready kinds of the level, as award reads them.
 */
function challengeOfToday(
  course: { id: string; lastChallengeDay: Date | null; lastChallengeCode: string | null },
  day: CourseDay,
  lessons: { ready: boolean; kind: LessonKind }[],
) {
  const done = course.lastChallengeDay !== null && dayOf(course.lastChallengeDay) === day;
  if (done && course.lastChallengeCode !== null) {
    return { code: ChallengeCodeSchema.parse(course.lastChallengeCode), done };
  }
  const readyKinds = lessons.filter((lesson) => lesson.ready).map((lesson) => lesson.kind);
  return { code: challengeFor(course.id, day, readyKinds), done };
}
