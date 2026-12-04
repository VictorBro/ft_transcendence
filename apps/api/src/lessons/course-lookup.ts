import { ConflictException, NotFoundException } from '@nestjs/common';
import { Language, LessonIdSchema } from '@ft/shared';
import type { Prisma } from '../generated/prisma/client';

/*
 * The course and lesson checks, in one place. Every route of a course uses
 * them: today, lessons and lesson here, finish in #82, achievements in #95.
 * So the same case always gives the same error, whoever asks.
 *
 * Plain functions, not a service: #82's finish calls them from its transaction,
 * with its `tx`, and plain files like lessons/goal.ts can import them too.
 */

/**
 * The list of Lesson columns asked from Prisma, without `brief`, so it can never leak. All the code
 * reads lessons with this same `select`.
 */
export const LESSON_SELECT = {
  id: true,
  level: true,
  position: true,
  kind: true,
  topic: true,
  theme: true,
  title: true,
  summary: true,
  ready: true,
} as const;

/**
 * The type of the row we get with LESSON_SELECT.
 */
export type LessonRow = Prisma.LessonGetPayload<{ select: typeof LESSON_SELECT }>;

/**
 * Checks a course row that was already read. No course → 404 `course.notFound`. With `placed: true`
 * and no level → 409 `course.notPlaced`. It reads nothing itself. The overloads tell TypeScript
 * that the level is no longer `null` afterwards.
 */
export function checkCourse<T extends { level: unknown }>(
  row: T | null,
  options: { placed: true },
): T & { level: NonNullable<T['level']> };
export function checkCourse<T extends { level: unknown }>(
  row: T | null,
  options?: { placed?: false },
): T;
export function checkCourse(
  row: { level: unknown } | null,
  { placed = false }: { placed?: boolean } = {},
) {
  if (!row) {
    throw new NotFoundException('course.notFound');
  }
  if (placed && row.level === null) {
    throw new ConflictException('course.notPlaced');
  }
  return row;
}

/**
 * Looks for a lesson in THIS language. A malformed or missing id, or one from another language →
 * 404 `lesson.notFound`. With `readyOnly`, a lesson that is not ready also gives 404. It takes
 * `db`, so it also works inside a transaction.
 */
export async function findLesson(
  db: Prisma.TransactionClient,
  lang: Language,
  id: string,
  { readyOnly = false } = {},
): Promise<LessonRow> {
  const where = readyOnly ? { id, lang, ready: true } : { id, lang };
  const lesson = LessonIdSchema.safeParse(id).success
    ? await db.lesson.findFirst({ where, select: LESSON_SELECT })
    : null;
  if (!lesson) {
    throw new NotFoundException('lesson.notFound');
  }
  return lesson;
}
