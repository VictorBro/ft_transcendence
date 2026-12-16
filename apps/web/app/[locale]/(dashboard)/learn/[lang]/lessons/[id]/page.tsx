import type { Metadata } from 'next';
import type { CSSProperties } from 'react';
import { SECTION_COLORS } from '@/lib/lesson/navigation';
import { getLocale, getTranslations } from 'next-intl/server';

import { playable, START_FACTS, START_FIELDS } from '@/components/lesson/kinds';
import { Icon, KindTile } from '@/components/common/icons';
import { Link } from '@/i18n/navigation';
import { lessonPaths, lessonStage, lessonTitle, loadLesson } from '@/lib/lesson/lesson';
import { cursorOf } from '@/lib/lesson/cursor';
import { pick } from '@/lib/i18n/localized';
import { FreshOnReturn, LessonActions } from './lesson-actions';

/** Reads the session, the card and the attempt on every request. */
export const dynamic = 'force-dynamic';

type Params = Promise<{ lang: string; id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { lang, id } = await params;
  const title = await lessonTitle(lang, id);
  return title === null ? {} : { title };
}

/**
 * The lesson page, on one screen: what the lesson is and how long it takes
 * as a few large facts beside the Start button, and its route (sections A to
 * D, their points and minutes) as a path in the second column. A strip of
 * the section colours, sized by their minutes, says where the time goes.
 */
export default async function LessonPage({ params }: { params: Params }) {
  const { lang, id } = await params;
  const { lang: course, card, read } = await loadLesson(lang, id);
  const t = await getTranslations('Lesson');
  const kinds = await getTranslations('LessonKinds');
  const languages = await getTranslations('Languages');
  const status = await getTranslations('LessonStatus');
  const locale = await getLocale();
  const { outline } = read;
  const paths = lessonPaths(course, card.id);
  const examPages = outline.pages.filter((page) => page.role === 'exam');
  const questions = examPages.reduce((sum, page) => sum + page.questions, 0);
  const points = outline.sections.reduce((sum, section) => sum + section.points.length, 0);
  const activities = outline.pages.filter((page) => page.role === 'practice').length;
  // Each kind's facts: "8 words".
  const facts = START_FACTS.map((fact) => fact(outline, (key, values) => t(key, values))).filter(
    (fact): fact is string => Boolean(fact),
  );
  const color = (n: number, exam: boolean) =>
    exam ? 'var(--success)' : SECTION_COLORS[n % SECTION_COLORS.length]!;

  return (
    <div className="lesson-view lesson-start">
      <FreshOnReturn lang={course} id={card.id} cursor={cursorOf(read.attempt)} />
      <article className="lesson-start-card">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Link href={`/learn/${course}`} className="lesson-back-link">
            <Icon name="chevronRight" className="size-4 rotate-180" strokeWidth={2} />
            {t('backToCourse')}
          </Link>
          <p className="text-ink-2">
            {languages(course)} · {card.level}
          </p>
          <span className="ml-auto inline-flex h-6 items-center rounded-full bg-fill-2 px-2.5 text-xs font-medium text-ink-2">
            {kinds(card.kind)}
          </span>
        </div>

        <header className="flex items-center gap-5">
          <KindTile
            kind={card.kind}
            className="size-20 rounded-[24px] max-sm:hidden"
            iconClassName="size-10"
          />
          <div className="min-w-0 flex-1">
            <h1 lang={course} className="hyphens-auto">
              {card.title}
            </h1>
            <p className="mt-2 text-[17px] text-ink-2">{pick(outline.objective, locale)}</p>
            {/* "About 14 minutes · 8 words": the minutes and each kind's facts. */}
            <p className="mt-2 flex items-center gap-1.5 text-sm font-medium">
              <Icon name="clock" className="size-4 text-accent" />
              {[t('aboutMinutes', { minutes: outline.minutes }), ...facts].join(' · ')}
            </p>
          </div>
        </header>

        <dl className="lesson-start-facts">
          <div>
            <dt>{t('factDuration')}</dt>
            <dd>{t('factMinutes', { minutes: outline.minutes })}</dd>
          </div>
          {points > 0 ? (
            <div>
              <dt>{t('pointsLabel')}</dt>
              <dd>{points}</dd>
            </div>
          ) : null}
          {activities > 0 ? (
            <div>
              <dt>{t('factActivities')}</dt>
              <dd>{activities}</dd>
            </div>
          ) : null}
          {questions > 0 ? (
            <div>
              <dt>{t('factQuestions')}</dt>
              <dd>{questions}</dd>
            </div>
          ) : null}
          <div>
            <dt>{t('yourStatus')}</dt>
            <dd className="text-[17px]!">
              <span>{status(card.status)}</span>
              {card.score === null ? null : (
                <span className="block text-sm font-normal text-ink-2">
                  {t('best', { score: card.score })}
                </span>
              )}
            </dd>
          </div>
        </dl>

        {START_FIELDS.map((Field, n) => (
          <Field key={n} outline={outline} lang={course} />
        ))}

        <div className="lesson-start-actions">
          <LessonActions
            lang={course}
            id={card.id}
            stage={lessonStage(read.attempt)}
            playable={playable(outline.kind)}
            playPath={paths.play}
            resultsPath={paths.results}
          />
        </div>
      </article>

      <section className="lesson-start-route" aria-labelledby="lesson-outline-heading">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="lesson-outline-heading" className="text-[17px] font-semibold">
            {t('lessonOutline')}
          </h2>
          <span className="text-[13px] text-ink-2">
            {t('sectionCount', { count: outline.sections.length })}
          </span>
        </div>
        {/* Where the time goes, section by section: for the eye, the list says it in words. */}
        <div aria-hidden className="flex h-2 gap-[3px]">
          {outline.sections.map((section, n) => (
            <span
              key={n}
              className="rounded-full"
              style={{
                flexGrow: section.minutes,
                background: color(n, section.points.length === 0),
              }}
            />
          ))}
        </div>
        <ol className="lesson-route">
          {outline.sections.map((section, n) => {
            const exam = section.points.length === 0;
            return (
              <li key={n} style={{ '--point-color': color(n, exam) } as CSSProperties}>
                <span className="lesson-route-letter" aria-hidden="true">
                  {String.fromCharCode(65 + n)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3>{pick(section.title, locale)}</h3>
                    <span className="lesson-time-chip">
                      <Icon name="clock" className="size-3.5" />
                      {t('minutes', { minutes: section.minutes })}
                    </span>
                  </div>
                  {exam ? (
                    <p className="mt-1 text-sm text-ink-2">
                      {t('examOverview', { pages: examPages.length, questions })}
                    </p>
                  ) : (
                    <ol className="mt-1.5 flex flex-wrap gap-1.5">
                      {section.points.map((point) => (
                        <li key={point.number} className="lesson-route-point">
                          <span className="sr-only">{point.number}. </span>
                          {pick(point.title, locale)}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        <p className="lesson-route-note">
          <Icon name="check" className="size-4 shrink-0 text-success" strokeWidth={2.2} />
          {t('routeNote')}
        </p>
      </section>
    </div>
  );
}
