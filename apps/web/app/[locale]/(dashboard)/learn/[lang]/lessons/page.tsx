import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { LanguageSchema, LessonQuerySchema } from '@ft/shared';

import { Link } from '@/i18n/navigation';
import { findCourse, requireCourses } from '@/lib/courses';
import { loadLessonPage } from '@/lib/lessons';
import { Icon } from '@/components/icons';
import {
  ActiveFilters,
  FilterChips,
  LessonFilters,
  LessonPager,
  LessonRows,
  LessonSearch,
  LessonToolbar,
} from './lesson-list';
import { LiveForm } from './live-form';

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
  // default view, and the form shows what the API applies.
  const query = LessonQuerySchema.parse(await searchParams);
  const page = await loadLessonPage(course.lang, query);
  if (page === 'signed-out') {
    redirect('/login');
  }
  // The page really shown: past the end, the API gives the last one.
  const shown = { ...query, page: page.page };
  const t = await getTranslations('Lessons');
  const languageName = await getTranslations('Languages');

  return (
    // The dashboard shell is pinned to the viewport from lg: this pane owns the scroll, as on the course home.
    <div
      data-scroll-pane
      className="under-header relative -mx-3 -my-3 min-h-0 flex-1 px-3 py-3 scrollbar-none [&::-webkit-scrollbar]:hidden lg:overflow-y-auto"
    >
      {/* One form around it all: the search, the chips, the folds and the toolbar. */}
      <LiveForm lang={course.lang} className="group mx-auto flex w-full max-w-6xl flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col">
            <Link
              href={`/learn/${course.lang}`}
              className="inline-flex min-h-11 items-center gap-1 self-start text-sm font-medium text-accent hover:text-accent-press lg:min-h-8"
            >
              <Icon name="arrowRight" className="size-4 rotate-180" strokeWidth={2} />
              {languageName(course.lang)}
            </Link>
            <h1 className="text-[34px] leading-[1.05] font-bold tracking-[-0.03em] sm:text-[40px]">
              {t('heading', { level: course.level })}
            </h1>
          </div>
          <LessonSearch query={shown} />
        </div>

        {/* From lg one panel, a row per filter; on a phone the chips swipe and
            the topics and themes wait in the Filters sheet. */}
        <div className="flex flex-col gap-5 lg:gap-0 lg:rounded-card lg:bg-surface lg:shadow-raised">
          <FilterChips query={shown} counts={page.counts} />
          <LessonFilters query={shown} counts={page.counts} />
        </div>

        <section aria-label={t('results')} className="flex min-w-0 flex-col gap-4">
          <LessonToolbar query={shown} total={page.total} />
          <ActiveFilters lang={course.lang} query={shown} />
          {page.total === 0 ? (
            <div className="flex flex-col items-start gap-2 rounded-card border border-dashed border-ring p-6">
              <p className="font-medium">{t('empty')}</p>
              <p className="text-sm text-ink/70">{t('emptyHint')}</p>
            </div>
          ) : (
            <>
              <LessonRows page={page} lang={course.lang} query={shown} />
              <LessonPager page={page} lang={course.lang} query={shown} />
            </>
          )}
        </section>
      </LiveForm>
    </div>
  );
}
