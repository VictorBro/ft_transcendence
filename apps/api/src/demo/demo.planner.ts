import { type CourseDay, type DailyGoal, LESSON_MINUTES, type Level } from '@ft/shared';

import { localDay, merge, plan, type RuleLesson, type RuleResult } from '../lessons/roadmap.rules';
import { atLocalTime, daysBefore, pastScore, type Random, randomFrom, seedOf } from './demo.clock';
import type { DemoCourse } from './demo.data';

/*
 * The day planner of the demo learners (#85). It turns one course of
 * demo.data.ts into the list of days to replay: for each day, the level and
 * goal changes, and when each finish happens with what score. It is pure (no
 * database), so it does not choose the lessons. The replay asks
 * LessonsService.today for those, like a learner following the daily page.
 */

/** On past days, the first finish is at 19:00 local time, the next ones a lesson's length apart. */
const EVENING = 19 * 60;
/**
 * A safety limit of one year: no profile needs that much, so hitting it means
 * a profile is wrong.
 */
const MAX_DAYS = 365;

/** One finish to replay: when it happens and its score. The lesson is what today's page offers. */
export type PlannedFinish = { at: Date; score: number };

export type PlannedDay = {
  day: CourseDay;
  /** The levels to set with setLevel, in this order, before the day's finishes. */
  switches: Level[];
  /** A setGoal at the day's local midnight, after the switches, before the finishes. */
  goal: { at: Date; dailyGoal: DailyGoal } | null;
  finishes: PlannedFinish[];
};

/**
 * Gives each learner and course its own random series (seeded with
 * "email/lang"), so adding an extra course never shifts the scores of the
 * French one.
 */
function randomOf(email: string, course: DemoCourse): Random {
  return randomFrom(seedOf(`${email}/${course.lang}`));
}

/**
 * Counts how many days of `perDay` finishes it takes until every lesson of the
 * level has a result. pastDays calls it for a course with `untilAllAttempted`.
 * It picks the lessons the way the replay does: first the daily plan's
 * proposed lessons, then its extra ones. A failed lesson comes back first the
 * next day, so the count depends on the scores. They come from the same series
 * as the replay's, so the count matches what the replay will do.
 *
 * It runs the real rules (plan, merge) on made-up days. The rules only compare
 * days with each other, so the count is the same on the real days.
 */
export function daysToAttemptAll(
  lessons: RuleLesson[],
  perDay: number,
  course: DemoCourse,
  random: Random,
): number {
  const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  const results = new Map<string, RuleResult>();
  let at = Date.UTC(2000, 0, 1);
  let days = 0;

  while (results.size < lessons.length) {
    // Failed lessons come back first, so a low pass rate can spend whole days
    // on retries, and a pass rate of 0 never gets past the first lessons. The
    // MAX_DAYS limit stops that loop.
    if (days >= MAX_DAYS) {
      throw new Error(`demo: ${course.lang} ${course.level} never gets every lesson attempted`);
    }
    const day = new Date(at).toISOString().slice(0, 10);
    const { proposed, extra } = plan(lessons, [...results.values()], day, course.goal);
    for (const id of [...proposed, ...extra].slice(0, perDay)) {
      const now = new Date((at += 60_000));
      results.set(
        id,
        merge(results.get(id), byId.get(id)!, pastScore(random, course.passRate), day, now),
      );
    }
    at += 24 * 60 * 60 * 1000;
    days++;
  }
  return days;
}

/**
 * The number of finishes on each past day, yesterday first. A plain list from
 * demo.data.ts is returned as it is; for `untilAllAttempted`, it is computed.
 */
function pastDays(email: string, course: DemoCourse, lessons: RuleLesson[]): number[] {
  if (Array.isArray(course.days)) {
    return course.days;
  }
  const { untilAllAttempted: perDay } = course.days;
  if (course.goalChanges.length > 0) {
    // daysToAttemptAll plans at course.goal, and so would not see the change.
    throw new Error(`demo: ${course.lang} ${course.level} has untilAllAttempted and goalChanges`);
  }
  const count = daysToAttemptAll(lessons, perDay, course, randomOf(email, course));
  return Array<number>(count).fill(perDay);
}

/**
 * Places today's finishes evenly between local midnight and `runNow`, the
 * moment the seed runs. The first comes a little after midnight and the last
 * comes before `runNow`, so none is in the future and all fall on today.
 */
function todayFinishes(
  today: CourseDay,
  timeZone: string,
  runNow: Date,
  scores: number[],
): PlannedFinish[] {
  const midnight = atLocalTime(today, 0, timeZone).getTime();
  const step = (runNow.getTime() - midnight) / (scores.length + 1);
  return scores.map((score, i) => ({ at: new Date(midnight + Math.round(step * (i + 1))), score }));
}

/**
 * Returns the days to replay for one course, oldest first and today last.
 * replayCourse in demo.ts calls it once per course. Today is
 * localDay(runNow, timeZone), the learner's local date when the seed runs.
 * `lessons` holds the level's lessons and is only read for
 * `untilAllAttempted`; otherwise an empty array is fine.
 *
 * A day with no finish and no switch is still in the list: a missed day is
 * part of the learner's story, and the replay simply does nothing on it.
 */
export function planCourse(
  email: string,
  timeZone: string,
  course: DemoCourse,
  runNow: Date,
  lessons: RuleLesson[],
): PlannedDay[] {
  const today = localDay(runNow, timeZone);
  const past = pastDays(email, course, lessons);
  const oldest = Math.max(
    past.length,
    ...course.switches.map((change) => change.daysAgo),
    ...course.goalChanges.map((change) => change.daysAgo),
  );
  // A new series from the same seed: daysToAttemptAll used up its own copy,
  // so the replay gets exactly the scores the count was computed with.
  const random = randomOf(email, course);

  const days: PlannedDay[] = [];
  for (let daysAgo = oldest; daysAgo >= 1; daysAgo--) {
    const day = daysBefore(today, daysAgo);
    const count = past[daysAgo - 1] ?? 0;
    days.push({
      day,
      switches: switchesOn(course, daysAgo),
      goal: goalOn(course, day, daysAgo, timeZone),
      finishes: Array.from({ length: count }, (_, i) => ({
        at: atLocalTime(day, EVENING + i * LESSON_MINUTES, timeZone),
        score: pastScore(random, course.passRate),
      })),
    });
  }
  days.push({
    day: today,
    switches: switchesOn(course, 0),
    goal: goalOn(course, today, 0, timeZone),
    finishes: todayFinishes(today, timeZone, runNow, course.todayScores),
  });
  return days;
}

function switchesOn(course: DemoCourse, daysAgo: number): Level[] {
  return course.switches
    .filter((change) => change.daysAgo === daysAgo)
    .map((change) => change.level);
}

/**
 * The day's goal change, at its local midnight: on that day, before its
 * first finish, and never after the run, which is later on today.
 */
function goalOn(
  course: DemoCourse,
  day: CourseDay,
  daysAgo: number,
  timeZone: string,
): PlannedDay['goal'] {
  const changes = course.goalChanges.filter((change) => change.daysAgo === daysAgo);
  if (changes.length > 1) {
    throw new Error(`demo: ${course.lang} ${course.level} changes its goal twice on one day`);
  }
  return changes.length === 0
    ? null
    : { at: atLocalTime(day, 0, timeZone), dailyGoal: changes[0].goal };
}
