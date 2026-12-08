import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { LanguageSchema, SERVER_EVENTS } from '@ft/shared';

import { NewToday } from '@/components/gamification';
import { RefreshOn } from '@/components/refresh-on';
import { findCourse, requireCourses } from '@/lib/courses';
import { loadToday } from '@/lib/lessons';
import { DirectLevelPicker } from './direct-level-picker';
import { GoalPicker } from './goal-picker';
import { ChallengeCard, PlacementLink, RankCard, StatTiles } from './course-aside';
import { LevelBar, LevelComplete, TodayCard, UpNext } from './today';

/** Reads the session and the courses on every request. */
export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; lang: string }>;
}): Promise<Metadata> {
  const { locale, lang } = await params;
  // No notFound() here: it could race the page's /login redirect. The page 404s.
  const parsed = LanguageSchema.safeParse(lang);
  if (!parsed.success) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'Course' });
  const languageName = await getTranslations({ locale, namespace: 'Languages' });

  // en reads the name, fr and de pick a whole phrase by code: "Cours d'anglais".
  return { title: t('title', { language: languageName(parsed.data), lang: parsed.data }) };
}

export default async function CoursePage({ params }: { params: Promise<{ lang: string }> }) {
  // First, so an anonymous visitor gets /login and not a 404 or onboarding.
  const { courses } = await requireCourses();

  const { lang } = await params;
  const t = await getTranslations('Course');
  const languageName = await getTranslations('Languages');

  // Not a learnable language is a wrong URL, not a course still to start.
  const parsed = LanguageSchema.safeParse(lang);
  if (!parsed.success) {
    notFound();
  }

  // Only this page, not a layout: placement below it must stay reachable.
  const course = findCourse(courses, parsed.data);
  if (course === null || course.level === null) {
    redirect(`/onboarding?lang=${parsed.data}`);
  }

  // Once, after the guard: a course that cannot open never asks for its day.
  // Memoised, so the header's streak reads the same answer.
  const today = await loadToday(course.lang);
  if (today === 'signed-out') {
    redirect('/login');
  }

  // No ready lesson in the level: nothing to propose, so no goal to reach.
  const empty = today.progress.total === 0;
  const chip = 'inline-flex h-8 items-center rounded-full bg-fill-2 px-3 text-[13px] font-medium';

  return (
    // One pane: from lg the shell leaves the scrolling to the page, below it the
    // shell scrolls. The column wraps under the main one when they do not fit.
    <div className="relative flex flex-wrap items-start gap-6 [scrollbar-width:none] lg:-m-3 lg:h-[calc(100%+1.5rem)] lg:overflow-y-auto lg:p-3 [&::-webkit-scrollbar]:hidden">
      {/* Any course's change, not only this one's: the switcher lists them all. */}
      <RefreshOn events={[SERVER_EVENTS.COURSE_UPDATED]} />

      <div className="flex min-w-0 flex-[999_1_600px] flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="text-[34px] leading-[1.05] font-bold tracking-[-0.03em] sm:text-[40px]">
            {languageName(course.lang)}
          </h1>
          <div className="flex gap-2">
            <span className={chip}>{t('levelChip', { level: course.level })}</span>
            <span className={chip}>{t('goalChip', { minutes: course.dailyGoal })}</span>
          </div>
        </div>
        <NewToday codes={today.earnedToday} lang={course.lang} />

        {empty ? (
          <p className="rounded-card border border-dashed border-ring p-6 text-ink/70">
            {t('noReadyLessons')}
          </p>
        ) : (
          <>
            {today.progress.complete ? (
              <LevelComplete today={today} lang={course.lang} level={course.level} />
            ) : null}
            <TodayCard today={today} lang={course.lang} level={course.level} />
            <UpNext today={today} lang={course.lang} />
          </>
        )}
        <LevelBar today={today} level={course.level} />
      </div>

      <aside
        aria-label={t('thisCourse')}
        className="flex min-w-0 flex-[1_1_300px] flex-col gap-3 lg:max-w-[360px]"
      >
        <RankCard xp={today.xp} lang={course.lang} />
        {/* With nothing ready to play, no challenge can be done. */}
        {empty ? null : <ChallengeCard challenge={today.challenge} lang={course.lang} />}
        <StatTiles today={today} />
        {/* Both are course settings, so the level changes here, next to the goal. */}
        <section
          aria-label={t('settingsLabel')}
          className="flex flex-col gap-4 rounded-card bg-surface p-5 shadow-raised"
        >
          <DirectLevelPicker lang={course.lang} level={course.level} />
          <GoalPicker lang={course.lang} dailyGoal={course.dailyGoal} />
        </section>
        <PlacementLink lang={course.lang} />
      </aside>
    </div>
  );
}
