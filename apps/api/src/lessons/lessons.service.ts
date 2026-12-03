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
 * The 3 selects are shopping lists for Prisma: "from this table, bring me
 * only these columns". Without a select, Prisma brings every column, and
 * Lesson has a `brief` column (the whole lesson content) that these routes
 * must never send. A column we never ask for cannot leak by mistake.
 *
 * Written once, so every query asks for the same fields. LESSON_SELECT lives
 * in course-lookup.ts, because #82 reads lessons with it too.
 *
 * `as const` tells TypeScript the values are exactly `true`, not any boolean.
 * That is how Prisma knows exactly which fields come back (see ResultRow below).
 */

/**
 * The columns read for a course (level, goal, streak, XP, challenge).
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
 * The columns read for a result (score, day, finish date, plus the lesson).
 */
const RESULT_SELECT = {
  lessonId: true,
  score: true,
  day: true,
  finishedAt: true,
  lesson: { select: LESSON_SELECT },
} as const;

/**
 * The type of a result read with this `select`.
 */
type ResultRow = Prisma.LessonResultGetPayload<{ select: typeof RESULT_SELECT }>;

/**
 * Turns a Prisma result row into a `RuleResult` for the rules. It takes the level from the lesson
 * and turns the date into a "2026-10-12" text.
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
 * Glues the lesson (the same for everyone) and the user's result into one card. Without a result:
 * `status: 'todo'`, and `score`, `day`, `finishedAt` are `null`.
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
 * A `Map` lesson id → the user's result. A lesson never started is not in it.
 */
function resultsById(results: RuleResult[]): Map<LessonId, RuleResult> {
  return new Map(results.map((result) => [result.lessonId, result]));
}

/**
 * A `Map` lesson id → card. `today` uses it to turn the ids from `plan()` into cards. A duplicate
 * just replaces the same card.
 */
function cardsById(
  lessons: LessonRow[],
  results: Map<LessonId, RuleResult>,
): Map<LessonId, LessonCard> {
  return new Map(lessons.map((lesson) => [lesson.id, toCard(lesson, results.get(lesson.id))]));
}

/**
 * Records a finished lesson inside a transaction. It keeps the best score and updates the day,
 * checks the day's goal (`meetGoal`), then gives the XP, the challenge and the achievements
 * (`award`). A lesson done again on the same day counts only once.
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
 * Every answer is parsed with its shared schema before it leaves
 * (LessonCardSchema, LessonPageSchema, TodaySchema). One bad card fails the
 * whole reply with a 500, and that is on purpose:
 *   - the seed already checks every lesson with the same rules, and the
 *     finish route checks every score, so a card that fails here is corrupt
 *     data, a bug to see in the log, not something to hide;
 *   - dropping the bad card quietly would make `total` lie about `items`;
 *   - the strict card schema is what makes sure a `brief` never leaves.
 */
@Injectable()
export class LessonsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Reads the user's course in one language (`userId_lang` key), or `null`. It throws no error:
   * `checkCourse` decides.
   */
  private findCourse(userId: string, lang: Language) {
    return this.prisma.userLevel.findUnique({
      where: { userId_lang: { userId, lang } },
      select: COURSE_SELECT,
    });
  }

  /**
   * The common base of `today` and `lessons`. It checks the course (409 without a level) and reads,
   * in parallel, the lessons of the level and all the results. It works out the course day, which
   * never goes back, for example after a flight west.
   */
  private async load(userId: string, lang: Language, timeZone: string, now: Date) {
    // No level yet means no placement: we cannot know which lessons to show,
    // so `placed` asks checkCourse for the 409. After it, TypeScript knows the
    // level is not null.
    const course = checkCourse(await this.findCourse(userId, lang), { placed: true });
    const level = course.level;

    // The 2 queries do not need each other, so they run at the same time.
    // The results are NOT filtered by level: after a level change at noon,
    // the lessons of the old level finished this morning must stay in today's done.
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
   * `GET /api/courses/:lang/lessons`. It builds the cards of the level, runs `searchLessons` and
   * `filterCounts`, then returns a page checked by `LessonPageSchema`.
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
   * `GET /api/courses/:lang/lessons/:id`. It checks the course, without the 409, so it works before
   * placement. Then `findLesson`, then the user's result. It returns a checked card.
   */
  async lesson(userId: string, lang: Language, id: string) {
    // The course first, on its own: findLesson throws too, and without a
    // course the answer must be course.notFound, not lesson.notFound.
    const course = checkCourse(await this.findCourse(userId, lang));

    // The lesson before its result: a malformed or missing id stops here, so
    // the result is only looked for on a lesson that exists.
    const lesson = await findLesson(this.prisma, lang, id);
    const row = await this.prisma.lessonResult.findFirst({
      where: { lessonId: lesson.id, userLevelId: course.id },
      select: RESULT_SELECT,
    });

    return LessonCardSchema.parse(toCard(lesson, row ? toRuleResult(row) : undefined));
  }

  /**
   * `GET /api/courses/:lang/today`. It returns the lessons done, proposed and extra (as cards), the
   * goal, the streak, the progress in the level, the next level, the XP and the rank, today's
   * challenge and the achievements earned today.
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
    // The lessons of the results first, even from an older level: after a
    // level change at noon, a lesson done this morning is still in done.
    // Then the lessons of the current level, done or not.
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
   * `GET /api/courses/:lang/achievements`. The 16 achievements in catalogue order, each with its
   * progress, the day it was earned (or `null`) and the level's progress if it is tied to a level.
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
   * Only for the demo (the seed): no route calls it. It locks the course, finds the ready lesson
   * and calls `applyFinish`, all in one transaction.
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
 * Today's challenge. If it is already done today, it is the stored code, which no longer moves.
 * Otherwise, it is worked out from the kinds of the level's ready lessons.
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
