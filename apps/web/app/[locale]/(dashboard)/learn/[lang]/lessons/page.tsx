import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import {
  LanguageSchema,
  LESSON_KINDS,
  LESSON_STATUSES,
  LessonQuerySchema,
  type LessonKind,
} from '@ft/shared';

import { findCourse, requireCourses } from '@/lib/courses/courses';
import { loadLessonPage } from '@/lib/lesson/lessons';
import {
  ActiveFilters,
  ComingSoon,
  FilterRail,
  LessonPager,
  LessonRows,
  LessonsOverview,
  LessonToolbar,
  NoLessons,
  ResumeLessons,
} from './lesson-list';
import { LiveForm } from './live-form';

/** The query with nothing set: what each part of the page starts from. */
const DEFAULTS = LessonQuerySchema.parse({});
/** The lessons to resume at the top: the last few, the rest are in the list. */
const RESUME_COUNT = 3;

/** Reads the session, the courses and the learner's results on every request. */
export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Lessons' });
  return { title: t('metaTitle') };
}

/**
 * Every lesson of the current level (#87): a plain GET form over
 * GET /api/courses/:lang/lessons, so every view is a URL, and back, refresh
 * and a page without JavaScript all work.
 */
export default async function LessonsPage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // First, so an anonymous visitor gets /login and not a 404 or onboarding.
  const { courses } = await requireCourses();

  const { lang } = await params;
  const parsed = LanguageSchema.safeParse(lang);
  if (!parsed.success) {
    notFound();
  }

  // #52 guards the course home only, not the pages below it.
  const course = findCourse(courses, parsed.data);
  if (course === null || course.level === null) {
    redirect(`/onboarding?lang=${parsed.data}`);
  }

  // Every field falls back to its default, so a hand-edited URL shows the
  // default view, and the form shows what the API applies. The form sends
  // the sort and its direction as one field, order: split it first.
  const raw = await searchParams;
  const [sort, dir] = typeof raw.order === 'string' ? raw.order.split(':') : [];
  const parsedQuery = LessonQuerySchema.parse({
    ...raw,
    sort: sort ?? raw.sort,
    dir: dir ?? raw.dir,
  });
  // The lessons not written yet are out of the list, in the panel at its
  // foot: no status means every open one.
  const status = parsedQuery.status.filter((value) => value !== 'soon');
  const query = { ...parsedQuery, status };
  const everyOpen = { ...DEFAULTS, status: [...LESSON_STATUSES] };

  const [page, open, soon, resume] = await Promise.all([
    loadLessonPage(course.lang, {
      ...query,
      status: status.length === 0 ? everyOpen.status : status,
    }),
    // The level before any filter: per status and per kind, its open lessons.
    loadLessonPage(course.lang, everyOpen),
    loadLessonPage(course.lang, { ...DEFAULTS, status: ['soon'] }),
    // Started and not passed yet, the last finished first.
    loadLessonPage(course.lang, {
      ...DEFAULTS,
      status: ['failed'],
      sort: 'finishedAt',
      dir: 'desc',
    }),
  ]);
  if (
    page === 'signed-out' ||
    open === 'signed-out' ||
    soon === 'signed-out' ||
    resume === 'signed-out'
  ) {
    redirect('/login');
  }
  // The page really shown: past the end, the API gives the last one.
  const shown = { ...query, page: page.page };
  const totals = Object.fromEntries(
    LESSON_KINDS.map((kind) => [kind, open.counts.kind[kind] + soon.counts.kind[kind]]),
  ) as Record<LessonKind, number>;
  const t = await getTranslations('Lessons');

  return (
    // The dashboard shell is pinned to the viewport from lg: this pane owns the scroll, as on the course home.
    <div
      data-scroll-pane
      className="under-header relative -mx-3 -my-3 min-h-0 flex-1 px-3 py-3 scrollbar-none lg:overflow-y-auto"
    >
      {/* One form around it all: the filters, the search, the sort and the view. */}
      <LiveForm
        lang={course.lang}
        className="group mx-auto flex w-full max-w-[82.5rem] flex-col gap-7 pb-6"
      >
        <LessonsOverview
          lang={course.lang}
          overview={{
            level: course.level,
            levelTotal: page.levelTotal,
            open: open.total,
            passed: open.counts.status.done,
            soon: soon.total,
            openByKind: open.counts.kind,
            soonByKind: soon.counts.kind,
          }}
        />
        <ResumeLessons cards={resume.items.slice(0, RESUME_COUNT)} lang={course.lang} />

        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-7">
          <FilterRail lang={course.lang} query={shown} counts={page.counts} totals={totals} />

          <div className="flex min-w-0 flex-col gap-4">
            <LessonToolbar query={shown} />
            <section aria-label={t('results')} className="flex min-w-0 flex-col gap-4">
              <ActiveFilters lang={course.lang} query={shown} total={page.total} />
              {page.total === 0 ? (
                <NoLessons lang={course.lang} query={shown} />
              ) : (
                <>
                  <LessonRows page={page} lang={course.lang} query={shown} />
                  <LessonPager page={page} lang={course.lang} query={shown} />
                </>
              )}
            </section>
            <ComingSoon total={soon.total} byKind={soon.counts.kind} />
          </div>
        </div>
      </LiveForm>
    </div>
  );
}
