import { cache } from 'react';
import {
  LessonPageSchema,
  TodaySchema,
  type Language,
  type LessonPage,
  type LessonQuery,
  type Today,
} from '@ft/shared';

import { apiGet } from './api';
import { lessonQueryParams } from './lesson-list';

/**
 * GET /api/courses/:lang/today, once per course page. Like requireCourses, an
 * unavailable API throws, so the error page shows instead of an empty day. A
 * 401 here means the session ended between the two reads: back to /login.
 * Memoised per request: the header's streak and the page body both ask.
 */
export const loadToday = cache(async function loadToday(
  lang: Language,
): Promise<Today | 'signed-out'> {
  const result = await apiGet(TodaySchema, `/api/courses/${lang}/today`);

  if (result.status === 'unavailable') {
    throw new Error(`Could not load today's lessons: ${result.reason}`);
  }
  return result.status === 'signed-out' ? 'signed-out' : result.data;
});

/**
 * The streak of each placed course, for the header's flame. A course whose day
 * cannot be read shows no flame rather than breaking every page's header.
 */
export async function loadStreaks(
  langs: Language[],
): Promise<Partial<Record<Language, Today['streak']>>> {
  const days = await Promise.all(langs.map((lang) => loadToday(lang).catch(() => null)));
  return Object.fromEntries(
    langs.flatMap((lang, n) => {
      const day = days[n];
      return day === null || day === undefined || day === 'signed-out' ? [] : [[lang, day.streak]];
    }),
  );
}

/** GET /api/courses/:lang/lessons, once per all lessons page. Fails like loadToday. */
export async function loadLessonPage(
  lang: Language,
  query: LessonQuery,
): Promise<LessonPage | 'signed-out'> {
  const result = await apiGet(
    LessonPageSchema,
    `/api/courses/${lang}/lessons`,
    lessonQueryParams(query),
  );

  if (result.status === 'unavailable') {
    throw new Error(`Could not load the lessons: ${result.reason}`);
  }
  return result.status === 'signed-out' ? 'signed-out' : result.data;
}

/** Where a lesson opens: the lesson page of #146. */
export function lessonPath(lang: Language, id: string): string {
  return `/learn/${lang}/lessons/${id}`;
}
