'use client';

import { useSyncExternalStore, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { lessons } from '@ft/shared';

import { pick } from '@/lib/i18n/localized';
import { resultPart } from '@/lib/lesson/result-part';
import { resultScoreTone } from '@/lib/lesson/result-score-tone';

type Results = lessons.player.Results;
const points = (value: number) => (Number.isInteger(value) ? `${value}` : value.toFixed(1));
const tone = (earned: number, possible: number) =>
  resultScoreTone(possible ? (100 * earned) / possible : 0);

const subscribeToHash = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
};
const currentHash = () => window.location.hash;
const serverHash = () => '';

/** Review selection only changes presentation; the saved result and scores stay untouched. */
export function ResultsReview({
  results,
  title,
  caption,
  summary,
  children,
}: {
  results: Results;
  title: string;
  caption: string;
  summary: ReactNode;
  children: ReactNode[];
}) {
  const t = useTranslations('Lesson');
  const locale = useLocale();
  const firstExam = Math.max(
    0,
    results.steps.findIndex((step) => step.role === 'exam'),
  );
  // Native anchors keep deep links, reloads, Back/Forward and the no-script
  // fallback in sync. The server cannot see a fragment; CSS handles it before hydration.
  const hash = useSyncExternalStore(subscribeToHash, currentHash, serverHash);
  const selected = resultPart(hash, results.steps.length, firstExam);
  const step = results.steps[selected];
  const firstPractice = results.steps.findIndex((item) => item.role === 'practice' && item.scored);
  const exams = results.steps.flatMap((item, index) => (item.role === 'exam' ? [index] : []));
  const percent = (earned: number, possible: number) =>
    possible ? Math.round((100 * earned) / possible) : 0;
  const link = (index: number, label: string, earned: number, possible: number, extra: string) => (
    <a
      key={index}
      href={`#part-${index + 1}`}
      aria-current={
        (extra.includes('is-exam') ? step?.role === 'exam' : selected === index)
          ? 'true'
          : undefined
      }
      className={`lesson-result-choice ${extra} ${tone(earned, possible)}`}
    >
      <span className="lesson-result-choice-title">{label}</span>
      <span className="lesson-result-choice-score tabular-nums">
        {points(earned)} / {possible}
      </span>
      <span aria-hidden className="lesson-result-bar">
        <span style={{ width: `${percent(earned, possible)}%` }} />
      </span>
    </a>
  );
  const choice = (index: number, nested = false) => {
    const item = results.steps[index]!;
    return link(
      index,
      pick(item.title, locale),
      item.earned,
      item.possible,
      `${nested ? 'is-nested' : ''} ${index === firstPractice ? 'is-practice-start' : ''}`,
    );
  };
  // The ring draws the score for the eye; the line under the heading says it.
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const share = Math.min(1, Math.max(0, results.score / 100));

  return (
    <div className="lesson-layout lesson-results">
      <section className={`lesson-results-hero ${resultScoreTone(results.score)}`}>
        <div aria-hidden className="lesson-results-ring">
          <svg viewBox="0 0 100 100">
            <circle cx="50" cy="50" r={radius} className="lesson-results-ring-track" />
            <circle
              cx="50"
              cy="50"
              r={radius}
              className="lesson-results-ring-value"
              strokeDasharray={`${share * circumference} ${circumference}`}
            />
          </svg>
          <span>
            {Math.round(results.score)}
            <small>/100</small>
          </span>
        </div>
        <div className="lesson-results-heading">
          <p className="lesson-results-caption">{caption}</p>
          <h1>{t('resultsHeading')}</h1>
          <p className="lesson-results-title">{title}</p>
          <p className="lesson-final-score">
            {t('resultsScore', { score: points(results.score) })}
          </p>
        </div>
        {summary}
      </section>
      <aside className="lesson-sidebar lesson-results-sidebar" aria-label={t('parts')}>
        <h2 className="lesson-results-section-title">{t('parts')}</h2>
        <nav aria-label={t('parts')} className="flex flex-col gap-1.5">
          {link(firstExam, t('finalExam'), results.exam.earned, results.exam.possible, 'is-exam')}
          {exams.length > 1 ? exams.map((index) => choice(index, true)) : null}
          {results.steps.flatMap((item, index) =>
            item.role === 'practice' && item.scored ? [choice(index)] : [],
          )}
        </nav>
      </aside>
      <article className="lesson-main lesson-results-review">
        {children.map((panel, index) => {
          const part = results.steps[index];
          return (
            <div
              key={index}
              id={`part-${index + 1}`}
              data-selected={selected === index}
              className="lesson-result-panel"
            >
              {/* One banner per part, so it names the part on show with or
                  without JavaScript (a menu link shows its part by :target). */}
              <header
                className={`lesson-results-banner ${resultScoreTone(part?.possible ? (100 * part.earned) / part.possible : 0)}`}
              >
                <h2>
                  {part?.role === 'exam' && exams.length === 1
                    ? t('finalExam')
                    : part
                      ? pick(part.title, locale)
                      : t('resultsHeading')}
                </h2>
                <p className="tabular-nums">
                  {points(part?.earned ?? 0)} / {part?.possible ?? 0}
                </p>
              </header>
              {panel}
            </div>
          );
        })}
      </article>
    </div>
  );
}
