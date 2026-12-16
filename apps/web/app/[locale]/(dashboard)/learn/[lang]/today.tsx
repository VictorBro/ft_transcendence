import { getTranslations } from 'next-intl/server';
import { LESSON_MINUTES, type Language, type LessonCard, type Level, type Today } from '@ft/shared';

import { Link } from '@/i18n/navigation';
import { PRIMARY_BUTTON } from '@/components/common/form';
import { Icon, KindTile, MUTED } from '@/components/common/icons';
import { ProgressRing } from '@/components/common/progress-ring';
import { lessonPath } from '@/lib/lesson/lessons';
import { StartLevel } from './start-level';

const HEADING = `text-[13px] font-medium ${MUTED}`;
const CARD = 'rounded-card bg-surface shadow-raised';
/** Past this many lessons a segment each would be too thin to see. */
const MAX_SEGMENTS = 60;
/** Warning and success as text on their soft fill: mixed with ink to read at 4.5:1. */
const WARNING_TEXT = 'text-[color-mix(in_oklab,var(--warning)_55%,var(--ink))]';
const SUCCESS_TEXT = 'text-[color-mix(in_oklab,var(--success)_60%,var(--ink))]';

/** "Grammar · 10 min": what the lesson works on and how long it takes. */
async function LessonMeta({ lesson }: { lesson: LessonCard }) {
  const t = await getTranslations('Course');
  const kind = await getTranslations('LessonKinds');
  return (
    <>
      {kind(lesson.kind)} · {t('lessonMinutes', { minutes: LESSON_MINUTES })}
    </>
  );
}

/**
 * A lesson finished today, in finish order, passed or not: its kind, its
 * title in the course language and its score, green with a check once
 * passed, orange with a circling arrow while it still has to be redone.
 */
async function DoneRow({
  lesson,
  lang,
  level,
}: {
  lesson: LessonCard;
  lang: Language;
  level: Level;
}) {
  const status = await getTranslations('LessonStatus');
  const passed = lesson.status === 'done';
  // A done card always has a score; 0 only keeps the types honest.
  const score = lesson.score ?? 0;

  return (
    <li className="flex items-center gap-3">
      <KindTile kind={lesson.kind} className="size-8 rounded-[10px]" iconClassName="size-[18px]" />
      <span lang={lang} className="min-w-0 flex-1 truncate text-sm font-medium">
        {lesson.title}
      </span>
      {lesson.level === level ? null : (
        <span className="rounded-full bg-fill-2 px-2 py-0.5 text-xs font-medium">
          {lesson.level}
        </span>
      )}
      <span
        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
          passed ? `bg-success-soft ${SUCCESS_TEXT}` : `bg-warning-soft ${WARNING_TEXT}`
        }`}
      >
        <Icon name={passed ? 'check' : 'retry'} className="size-3.5" strokeWidth={2.4} />
        <span className="sr-only">{status(passed ? 'done' : 'failed')}, </span>
        {score}%
      </span>
    </li>
  );
}

/**
 * The day's goal as a ring of lessons done over the target, then the lesson
 * to do next, large, with one button. Met, the ring is full and the next
 * lesson gives way to the day's finished ones. A goal raised after it was met
 * is not met any more, so it proposes the rest.
 */
export async function TodayCard({
  today,
  lang,
  level,
}: {
  today: Today;
  lang: Language;
  level: Level;
}) {
  const t = await getTranslations('Course');
  const next = today.met ? undefined : today.proposed[0];
  const done = today.done.length;

  return (
    <section
      aria-labelledby="today-heading"
      className={`${CARD} flex flex-wrap items-center gap-6 p-5`}
    >
      <h2 id="today-heading" className="sr-only">
        {t('today')}
      </h2>
      <ProgressRing
        value={Math.min(done, today.target)}
        max={today.target}
        label={t('goalBar')}
        size="size-24 sm:size-30"
        stroke={8.5}
        color={today.met ? 'text-success' : 'text-accent'}
      >
        <span className="text-2xl leading-none font-bold tracking-[-0.03em] tabular-nums sm:text-[30px]">
          {done}
          <span className="text-ink/40">/{today.target}</span>
        </span>
        <span className={`mt-1 text-[13px] font-medium ${MUTED}`}>
          {t('ringUnit', { count: today.target })}
        </span>
      </ProgressRing>

      <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-3">
        {next === undefined ? (
          <p className="flex items-center gap-2 text-lg font-semibold">
            <span className="flex size-8 items-center justify-center rounded-full bg-success-soft text-success">
              <Icon name="check" className="size-[18px]" strokeWidth={2.4} />
            </span>
            {t('goalReached')}
          </p>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold tracking-[0.02em] text-accent uppercase">
                {t('nextUp')}
              </span>
              {/* One dot per lesson of the goal, green once done. The ring says it to a screen reader. */}
              <span aria-hidden className="flex gap-1">
                {Array.from({ length: today.target }, (_, n) => (
                  <span
                    key={n}
                    className={`size-2 rounded-full ${n < done ? 'bg-success' : 'bg-fill-3'}`}
                  />
                ))}
              </span>
            </div>
            {/* The one next action, as in the design: a sunken row with its button inline. */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[18px] bg-sunken p-3 pr-3 sm:flex-nowrap">
              <KindTile
                kind={next.kind}
                className="size-12 rounded-[14px]"
                iconClassName="size-[26px]"
              />
              <div className="min-w-0 flex-1">
                <p className={`text-[13px] ${MUTED}`}>
                  <LessonMeta lesson={next} />
                </p>
                <p
                  lang={lang}
                  className="mt-0.5 text-lg leading-[1.2] font-semibold tracking-[-0.02em] sm:text-xl"
                >
                  {next.title}
                </p>
              </div>
              {/* PRIMARY_BUTTON comes from a client module: passed whole, sized by its wrapper. */}
              <div className="w-full shrink-0 sm:w-auto [&>a]:w-full [&>a]:whitespace-nowrap">
                {/* No prefetch: a lesson the learner only sees is not a lesson opened. */}
                <Link href={lessonPath(lang, next.id)} prefetch={false} className={PRIMARY_BUTTON}>
                  {t('start')}
                  <Icon name="arrowRight" className="size-4" strokeWidth={2} />
                </Link>
              </div>
            </div>
          </>
        )}

        {done > 0 ? (
          <ol aria-label={t('doneToday')} className="flex flex-col gap-2">
            {today.done.map((lesson) => (
              <DoneRow key={lesson.id} lesson={lesson} lang={lang} level={level} />
            ))}
          </ol>
        ) : null}
      </div>
    </section>
  );
}

/**
 * What comes after the next lesson: the rest of the goal, then lessons past
 * it, three at most, as small cards. Side by side from sm, a row to swipe
 * below it. Nothing to show, no section.
 */
export async function UpNext({ today, lang }: { today: Today; lang: Language }) {
  const t = await getTranslations('Course');
  const kind = await getTranslations('LessonKinds');
  const lessons = [...(today.met ? [] : today.proposed.slice(1)), ...today.extra].slice(0, 3);

  return (
    <section aria-labelledby="then-heading" className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-3">
        <h2 id="then-heading" className={HEADING}>
          {t('then')}
        </h2>
        {/* Every row of the level, ready or not: the list shows them all. */}
        <Link
          href={`/learn/${lang}/lessons`}
          prefetch={false}
          className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-accent hover:text-accent-press"
        >
          {t('allLessons')}
          <Icon name="arrowRight" className="size-4" strokeWidth={2} />
        </Link>
      </div>
      {lessons.length === 0 ? null : (
        <ol
          data-carousel
          className="relative -mx-3 flex snap-x snap-mandatory scroll-px-3 gap-3 overflow-x-auto px-3 py-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0"
        >
          {lessons.map((lesson) => (
            <li
              key={lesson.id}
              className="flex w-[62%] max-w-60 shrink-0 snap-start sm:w-auto sm:max-w-none"
            >
              <Link
                href={lessonPath(lang, lesson.id)}
                prefetch={false}
                className={`${CARD} flex w-full flex-col gap-2.5 p-4 transition-[translate,box-shadow] hover:-translate-y-0.5 hover:shadow-float focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}
              >
                <span className="flex items-center justify-between">
                  <KindTile kind={lesson.kind} />
                  <span className={`text-xs ${MUTED}`}>
                    {t('lessonMinutes', { minutes: LESSON_MINUTES })}
                  </span>
                </span>
                <span
                  lang={lang}
                  className="line-clamp-2 min-h-[39px] text-[15px] leading-[1.3] font-semibold"
                >
                  {lesson.title}
                </span>
                <span className={`text-xs font-medium ${MUTED}`}>{kind(lesson.kind)}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/**
 * Where the level stands, one segment per lesson: passed, to redo, still to
 * do, then the ones not written yet. The legend under it says the counts in
 * words, so the bar itself is for the eye only.
 */
export async function LevelBar({ today, level }: { today: Today; level: Level }) {
  const t = await getTranslations('Course');
  const status = await getTranslations('LessonStatus');
  const { total, attempted, passed, needed, comingSoon } = today.progress;
  const parts = [
    { key: 'done', count: passed, segment: 'bg-success', dot: 'bg-success' },
    { key: 'failed', count: attempted - passed, segment: 'bg-warning', dot: 'bg-warning' },
    { key: 'todo', count: total - attempted, segment: 'bg-fill-3', dot: 'bg-fill-3' },
    {
      key: 'soon',
      count: comingSoon,
      segment: 'border-[1.5px] border-dashed border-ink/30',
      dot: 'border-[1.5px] border-dashed border-ink/40',
    },
  ] as const;
  const segments = parts.flatMap((part) =>
    Array.from({ length: Math.max(0, part.count) }, () => part.segment),
  );

  return (
    <section aria-labelledby="level-heading" className={`${CARD} flex flex-col gap-3 px-5 py-4`}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="level-heading" className="text-[17px] font-semibold">
          {t('levelHeading', { level })}
        </h2>
        <span className="inline-flex items-center gap-1.5 text-sm tabular-nums">
          <Icon name="passed" className="size-4 self-center text-success" />
          <span aria-hidden>
            <strong className="font-semibold">{passed}</strong>
            <span className={MUTED}>/{needed}</span>
          </span>
          <span className="sr-only">{t('passedOfNeeded', { passed, needed })}</span>
        </span>
      </div>
      {segments.length <= MAX_SEGMENTS ? (
        <div
          aria-hidden
          className="grid gap-[2px] sm:gap-[3px]"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, segments.length)}, minmax(0, 1fr))` }}
        >
          {segments.map((segment, n) => (
            <span key={n} className={`h-3.5 rounded-[4px] ${segment}`} />
          ))}
        </div>
      ) : (
        // Too many lessons for a segment each to stay visible: one bar per status, to scale.
        <div aria-hidden className="flex gap-[3px]">
          {parts.map((part) =>
            part.count > 0 ? (
              <span
                key={part.key}
                className={`h-3.5 min-w-1.5 rounded-[4px] ${part.segment}`}
                style={{ flexGrow: part.count }}
              />
            ) : null,
          )}
        </div>
      )}
      <ul className="flex flex-wrap gap-x-4.5 gap-y-1 text-[13px] text-ink/80">
        {/* Passed always shows, at 0 too: it is the count the level is won by. */}
        {parts.map((part) =>
          part.count > 0 || part.key === 'done' ? (
            <li key={part.key} className="flex items-center gap-1.5">
              <span aria-hidden className={`size-2 rounded-full ${part.dot}`} />
              {status(part.key)}{' '}
              <strong className="font-semibold tabular-nums">{part.count}</strong>
            </li>
          ) : null,
        )}
      </ul>
    </section>
  );
}

/**
 * Shown once every ready lesson of the level is attempted and enough are
 * passed (progress.complete). After C2 there is no next level to start.
 */
export async function LevelComplete({
  today,
  lang,
  level,
}: {
  today: Today;
  lang: Language;
  level: Level;
}) {
  const t = await getTranslations('Course');
  const { progress, levelAfter } = today;

  return (
    <section
      aria-labelledby="level-complete-heading"
      className="flex flex-col gap-4 rounded-card bg-success-soft p-6"
    >
      <h2 id="level-complete-heading" className="text-lg font-semibold">
        {levelAfter === null
          ? t('levelCompleteTop', { level })
          : t('levelComplete', {
              level,
              attempted: progress.attempted,
              total: progress.total,
              passed: progress.passed,
              needed: progress.needed,
            })}
      </h2>
      {levelAfter === null ? null : (
        <div className="flex flex-wrap items-center gap-4">
          <StartLevel lang={lang} level={levelAfter} />
          <Link
            href={`/learn/${lang}/placement`}
            className="inline-flex min-h-11 items-center text-sm font-medium text-accent underline-offset-4 hover:underline"
          >
            {t('takePlacement')}
          </Link>
        </div>
      )}
    </section>
  );
}
