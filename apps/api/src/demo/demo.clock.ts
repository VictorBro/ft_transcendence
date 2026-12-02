import { type CourseDay, LESSON_PASS_MARK } from '@ft/shared';

import { previousDay } from '../lessons/roadmap.rules';

/*
 * Time and randomness for the demo learners (#85). Everything here is pure:
 * the replay passes in the moment the seed runs, and every score comes from a
 * random generator seeded with the learner's email. So two seeds run on the
 * same day write the same scores, days, streaks and results. Not the same XP:
 * the daily challenge hashes the course's id, a new uuid on each seed.
 */

/**
 * Returns the day that is `count` days before `day`; with 0 it returns `day`
 * itself. The planner uses it to turn "N days ago" into a date.
 */
export function daysBefore(day: CourseDay, count: number): CourseDay {
  let result = day;
  for (let i = 0; i < count; i++) {
    result = previousDay(result);
  }
  return result;
}

/**
 * How far the clock in `timeZone` is ahead of UTC at the instant `at`, in
 * milliseconds. It reads the date and time shown in the zone, treats that
 * reading as if it were UTC, and subtracts the real instant (rounded down to
 * the second, since the reading has no milliseconds). The result is negative
 * west of Greenwich. hourCycle h23 makes midnight read 00 and not 24. Only
 * atLocalTime uses it.
 */
function offsetAt(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(at);
  const part = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((p) => p.type === type)!.value);
  const wall = Date.UTC(
    part('year'),
    part('month') - 1,
    part('day'),
    part('hour'),
    part('minute'),
    part('second'),
  );
  return wall - Math.floor(at.getTime() / 1000) * 1000;
}

/**
 * Returns the real instant when the clock in `timeZone` shows `minutes` past
 * midnight on `day`, e.g. 19 * 60 for 19:00. The planner calls it for local
 * midnight and for the evening finishes of past days. It first reads the
 * local time as if it were UTC, then moves it back by the zone's offset. It
 * then measures the offset a second time at that first result, because on a
 * day the clocks change, the offset at the UTC guess can be the wrong one.
 *
 * A local time that the clocks skip (02:30 on a spring-forward night) has no
 * real instant, and this then returns one an hour off. That is fine here: the
 * replay only asks for midnight and the evening, which exist in every time
 * zone of the profiles.
 */
export function atLocalTime(day: CourseDay, minutes: number, timeZone: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  const wall = Date.UTC(year, month - 1, date, 0, minutes);
  const first = wall - offsetAt(new Date(wall), timeZone);
  return new Date(wall - offsetAt(new Date(first), timeZone));
}

/**
 * Turns a text into a 32-bit number with the FNV-1a hash, to seed the random
 * generator. The planner passes the learner's email and the course language
 * ("email/lang"), so each learner and each course gets its own run of scores.
 */
export function seedOf(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * A function that returns a new number in [0, 1) each time it is called.
 * randomFrom builds one with the mulberry32 algorithm, so the same seed always
 * gives the same series of numbers.
 */
export type Random = () => number;

export function randomFrom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Draws the score of one finish on a past day: a pass (LESSON_PASS_MARK to
 * 100) with probability `passRate`, otherwise a fail (0 to just under the
 * mark). It always takes two numbers from `random`, one for pass or fail and
 * one for the score, so changing the pass rate does not shift the series of
 * every later score. The planner and daysToAttemptAll call it.
 */
export function pastScore(random: Random, passRate: number): number {
  const passes = random() < passRate;
  const spread = random();
  return passes
    ? LESSON_PASS_MARK + Math.floor(spread * (101 - LESSON_PASS_MARK))
    : Math.floor(spread * LESSON_PASS_MARK);
}
