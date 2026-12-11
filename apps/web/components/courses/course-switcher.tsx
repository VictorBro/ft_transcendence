'use client';

import { useTranslations } from 'next-intl';
import type { Course, Language, Today } from '@ft/shared';

import { usePathname, useRouter } from '@/i18n/navigation';
import { Icon } from '../common/icons';
import { learnPathLang } from '@/lib/courses/path';

/** Not a language code, so it cannot collide with a course. */
const ADD_LANGUAGE = '__add';

/**
 * What the learner studies, as the header's pill: the course code, its
 * language and its level, then the course's streak as a flame and a number.
 * The language is a native select laid over the pill, so the keyboard, a
 * screen reader and the phone's picker all get the real control. Named
 * "Course": i18n.spec.ts matches the locale one by name without `exact`, so a
 * second combobox saying "Language" breaks it.
 */
export function CourseSwitcher({
  courses,
  streaks,
}: {
  courses: Course[];
  streaks: Partial<Record<Language, Today['streak']>>;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations('CourseSwitcher');
  const languageName = useTranslations('Languages');

  // From the URL: a layout does not re-render on navigation within it. A value
  // matching no option would make the browser show the first instead.
  const path = learnPathLang(pathname);
  const course = courses.find((option) => option.lang === path) ?? null;
  const streak = course === null ? undefined : streaks[course.lang];

  function onChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const value = event.target.value;

    router.push(value === ADD_LANGUAGE ? '/onboarding' : `/learn/${value}`);
  }

  return (
    <div className="flex min-w-0 items-center gap-2">
      <label className="press glass-control relative flex h-control-lg min-w-0 items-center gap-2 rounded-full pr-3 pl-2 text-[15px] font-medium text-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
        <span
          aria-hidden
          className="flex size-[22px] shrink-0 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-on-accent uppercase"
        >
          {course?.lang ?? '+'}
        </span>
        <span aria-hidden className="truncate">
          {course === null ? t('none') : languageName(course.lang)}
        </span>
        {course?.level ? (
          <span
            aria-hidden
            className="rounded-full bg-accent-soft px-[7px] py-0.5 text-xs font-semibold text-accent"
          >
            {course.level}
          </span>
        ) : null}
        <Icon name="chevronDown" className="size-3.5 shrink-0 text-ink/70" strokeWidth={2.2} />
        {/* Transparent over the whole pill: the click opens the browser's own list. */}
        <select
          aria-label={t('label')}
          value={course?.lang ?? ''}
          onChange={onChange}
          className="absolute inset-0 cursor-pointer appearance-none rounded-full opacity-0"
        >
          {/* On a 404 under /learn, or off a course page, no course is open. */}
          {course === null ? (
            <option value="" disabled>
              {t('none')}
            </option>
          ) : null}
          {courses.map((option) => (
            <option key={option.lang} value={option.lang}>
              {languageName(option.lang)}
              {option.level === null ? '' : ` · ${option.level}`}
            </option>
          ))}
          <option value={ADD_LANGUAGE}>{t('addLanguage')}</option>
        </select>
      </label>

      {streak === undefined ? null : (
        <span
          className={`inline-flex h-control-lg shrink-0 items-center gap-1.5 rounded-full px-3 text-[15px] font-semibold tabular-nums ${
            streak.current > 0 ? 'bg-warning-soft text-ink' : 'bg-fill-2 text-ink/70'
          }`}
        >
          <Icon
            name="flame"
            className={`size-[18px] ${streak.today ? 'text-warning' : 'text-ink/40'}`}
          />
          <span aria-hidden>{streak.current}</span>
          <span className="sr-only">{t('streak', { count: streak.current })}</span>
        </span>
      )}
    </div>
  );
}
