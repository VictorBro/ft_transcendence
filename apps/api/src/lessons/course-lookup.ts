import { ConflictException, NotFoundException } from '@nestjs/common';
import { Language, LessonIdSchema } from '@ft/shared';
import type { Prisma } from '../generated/prisma/client';

/*
 * This file holds the checks that every course route runs first: "does this
 * user have a course in this language?" and "does this lesson exist?". The
 * today, lessons and lesson routes use them, and so do finish (#82) and the
 * achievements (#95). Because the checks live in one place, the same problem
 * always gives the same error, whichever route finds it.
 *
 * They are plain functions, not a Nest service. This way finish (#82) can call
 * them inside its transaction with its own `tx`, and plain files like
 * lessons/goal.ts can import them too.
 */

/**
 * The columns of the Lesson table that a lesson card needs. We give it to
 * Prisma as `select`, like a shopping list: Prisma reads only these columns.
 * `brief` and `lang` are left out because a card has neither, and a column we
 * never read can never leak to the front by mistake. It is exported so that
 * every read of a lesson (here, in the service, in #82) asks for the same fields.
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
 * The type of one lesson row, as Prisma returns it when we read with
 * LESSON_SELECT. The `as const` above keeps the exact field names, so Prisma
 * can build this type from them.
 */
export type LessonRow = Prisma.LessonGetPayload<{ select: typeof LESSON_SELECT }>;

/**
 * Checks a course row (a UserLevel) that the caller has already read. When
 * all is fine it returns the same row. Otherwise it throws:
 *   no row                   → 404 course.notFound (the user never started this language)
 *   placed asked, no level   → 409 course.notPlaced (the placement test is not done yet)
 *
 * It does not read the database itself, because each caller reads the row in
 * its own way. The reads of #81 use a plain findUnique, and finish (#82) uses
 * lockCourse inside its transaction. Both then pass the row to this function.
 *
 * `placed` is false by default, because a single lesson can be opened before
 * placement, so that route does not need a level.
 *
 * The first two declarations below are only for TypeScript (overloads). When
 * the caller passes { placed: true }, TypeScript then knows that the row it
 * gets back has a level that is never null.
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
 * Reads one lesson of this language by its id and returns its LESSON_SELECT
 * fields. When there is no such lesson, it throws a 404 lesson.notFound.
 *
 * `db` is the Prisma client to read with: this.prisma for a normal read, or
 * the `tx` of a transaction, as in finish (#82). TransactionClient is a
 * PrismaClient without the transaction methods, so PrismaService fits too.
 *
 * It only looks in this language. So the id of a lesson in another language
 * gives the same 404 as an id that does not exist.
 *
 * An id with the wrong format cannot name a lesson, so it gets the same 404
 * without any database query. We answer 404 and not 400 because the front
 * shows a 404 as "this is not here" and a 400 as an error.
 *
 * `readyOnly` gives the same 404 for a lesson that is not ready (#84): it has
 * no files, so it cannot be played or finished.
 *
 * Call it after checkCourse, never in parallel with it: when there is no
 * course, the answer must be course.notFound, not lesson.notFound.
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
