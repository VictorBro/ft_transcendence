'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { lessons, type Language } from '@ft/shared';

import { FormError, PRIMARY_BUTTON } from '@/components/common/form';
import { ConfirmDialog } from '@/components/lesson/confirm-dialog';
import { Discussion } from '@/components/lesson/discussion';
import { ITEM_RENDERERS } from '@/components/lesson/kinds';
import type {
  Answer,
  Hold,
  ItemProps,
  ItemView,
  LessonOutline,
  Ref,
  UnitFeedback,
} from '@/components/lesson/types';
import { MATCH_SLIDE_MS } from '@/components/lesson/matching-pairs';
import { stopSpeech } from '@/components/lesson/speech';
import { ItemCard } from '@/components/lesson/units';
import { useRouter } from '@/i18n/navigation';
import { useErrorMessage } from '@/lib/i18n/error-message';
import {
  loadDrafts,
  newerAttempt,
  readAttempt,
  rememberAttempt,
  saveDrafts,
  submitPage,
  clearDrafts,
  loadKept,
  saveKept,
} from '@/lib/lesson/lesson-client';
import { recordPlayerOrigin, playerHasLessonOrigin } from '@/lib/lesson/history';
import { lessonSegments } from '@/lib/lesson/navigation';
import { pick } from '@/lib/i18n/localized';
import { Icon } from '@/components/common/icons';
import { ExamTimer } from './exam-timer';

type AttemptView = lessons.player.AttemptView;
type PageView = NonNullable<AttemptView['current']>;

/** How long the green flash of a page right at once lasts, before the next page. */
const FLASH_MS = 700;
/** The items whose boxes slide level with their partners after Check: the flash waits for them. */
const SLIDING_ITEMS = new Set([
  'vocabulary_matching',
  'function_matching',
  'grammar_person_matching',
  'reading_keyword_matching',
]);

/** The units of a page, by item: what its answers are keyed by. */
const unitRefs = (page: PageView): Ref[] =>
  page.items.flatMap((item) => ('units' in item ? item.units.map((u) => u.ref) : []));

/** A practice page checked: its feedback, and the attempt the server moved to. */
interface Checked {
  feedback: Map<Ref, UnitFeedback>;
  next: AttemptView;
  /** When the check was sent: the time base of the next page. */
  at: number;
}

/**
 * The player: renders the attempt the server sends and never scores.
 * Each move (Check, Continue, Start the exam, Next, the countdown at
 * zero) posts the page at the cursor and renders what comes back. Pages
 * inside the player never touch the history: Back leaves the player.
 */
export function LessonPlayer({
  lang,
  id,
  outline,
  initial,
  pagePath,
  resultsPath,
}: {
  lang: Language;
  id: string;
  outline: LessonOutline;
  initial: AttemptView;
  pagePath: string;
  resultsPath: string;
}) {
  const t = useTranslations('Lesson');
  const locale = useLocale();
  const router = useRouter();
  const errorMessage = useErrorMessage();

  const [view, setView] = useState(initial);
  // Updated synchronously when the cursor moves: an older hydration read must
  // not rewind the player after a submit has finished and released `sent`.
  const activeView = useRef(initial);
  // When the view was asked for, in this tab's clock: the exam's time left
  // counts from it. The request start, not its arrival, so the tab's
  // deadline is never later than the server's.
  const [receivedAt, setReceivedAt] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Record<Ref, Answer>>({});
  const [checked, setChecked] = useState<Checked | null>(null);
  const [flash, setFlash] = useState(false);
  // How long the flash waits for the matching boxes to arrive, in ms.
  const [flashDelay, setFlashDelay] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The exam page whose countdown reached zero here: it stays locked, even if its post fails.
  const [timedOut, setTimedOut] = useState<number | null>(null);
  // The drafts came from storage: from then on, they go back to it.
  const [loaded, setLoaded] = useState(false);
  // What the page's items hold the main button back with, by their keys.
  const [holds, setHolds] = useState<Record<string, Hold>>({});
  // The first press met a nudge: the items show their notes, the next press sends.
  const [nudged, setNudged] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  // The page's main button: Enter presses it from anywhere but a field of its own.
  const mainButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  // Set when the player moves to another page, so the new page's heading takes the focus.
  const moved = useRef(false);
  // Set once the attempt is over: the drafts are cleared and must not come back.
  const finished = useRef(false);
  // The page index a post is running or done for: a timer at zero and a click cannot both send it.
  const sent = useRef<number | null>(null);
  // The green flash's timer: cleared when the player goes, so it never moves a page no one sees.
  const flashTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (flashTimer.current !== null) window.clearTimeout(flashTimer.current);
    },
    [],
  );

  const page = view.current;
  const slot = { lang, id, attemptId: view.attemptId };

  // After hydration: the newer of the rendered attempt and the one this tab
  // saw last (Forward shows the page as first rendered), and the drafts.
  useEffect(() => {
    const now = Date.now();
    const newer = newerAttempt(lang, id, initial, now);
    activeView.current = newer.view;
    if (newer.view.current === null) {
      router.replace(resultsPath);
      return;
    }
    setView(newer.view);
    setDrafts(loadDrafts({ lang, id, attemptId: newer.view.attemptId }));
    setLoaded(true);
    rememberAttempt(lang, id, newer.view, newer.at);

    const current = newer.view.current;
    if (current.role !== 'exam') {
      setReceivedAt(newer.at);
      return;
    }
    // An exam page: the time left it came with is stale. From the server
    // render it was counted before the HTML, the script and the hydration,
    // which can take longer than the server's grace; from this tab's memory
    // (Back, then Resume or Forward) it is as old as the visit. Read it
    // again, timed from the request, before the countdown shows.
    let live = true;
    const asked = Date.now();
    void readAttempt(lang, id).then((result) => {
      if (
        !live ||
        activeView.current.attemptId !== newer.view.attemptId ||
        activeView.current.current?.index !== current.index
      )
        return;
      const fresh = result.ok ? result.data.attempt : null;
      if (
        sent.current !== null ||
        fresh?.attemptId !== newer.view.attemptId ||
        fresh.current?.index !== current.index
      ) {
        // Moved on meanwhile, or no answer: the view in hand, as it came.
        setReceivedAt((at) => at ?? newer.at);
        return;
      }
      activeView.current = fresh;
      setView(fresh);
      setReceivedAt(asked);
      rememberAttempt(lang, id, fresh, asked);
    });
    return () => {
      live = false;
    };
  }, [lang, id, initial, router, resultsPath]);

  // The drafts follow the learner into storage, once loaded and until the attempt is over.
  useEffect(() => {
    if (!loaded || finished.current) return;
    saveDrafts({ lang, id, attemptId: view.attemptId }, drafts);
  }, [lang, id, view.attemptId, drafts, loaded]);

  // A new page: its heading takes the focus, so a screen reader reads where the learner is.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    heading.current?.focus({ preventScroll: true });
  }, [page?.index]);

  const show = useCallback(
    (next: AttemptView, askedAt: number) => {
      const changedAttempt = next.attemptId !== activeView.current.attemptId;
      if (changedAttempt) {
        // A retake in another tab owns different drafts and countdown state.
        // Update drafts together with the view so the save effect cannot write
        // the previous attempt's answers under the new attempt's key.
        setDrafts(loadDrafts({ lang, id, attemptId: next.attemptId }));
        setTimedOut(null);
        finished.current = false;
      }
      if (flashTimer.current !== null) {
        window.clearTimeout(flashTimer.current);
        flashTimer.current = null;
      }
      activeView.current = next;
      setChecked(null);
      setFlash(false);
      setError(null);
      setHolds({});
      setNudged(false);
      if (next.current === null) {
        finished.current = true;
        clearDrafts({ lang, id, attemptId: next.attemptId });
        // Replaced, so Back from the results goes to the lesson page.
        router.replace(resultsPath);
        return;
      }
      sent.current = null;
      moved.current = true;
      setView(next);
      setReceivedAt(askedAt);
      top.current?.scrollIntoView({ block: 'start' });
    },
    [lang, id, router, resultsPath],
  );

  const hold = useCallback((key: string, value: Hold | null) => {
    setHolds((current) => {
      const before = current[key];
      if (
        before?.kind === value?.kind &&
        before?.message === value?.message &&
        before?.label === value?.label &&
        before?.onStep === value?.onStep
      )
        return current;
      const next = { ...current };
      if (value === null) delete next[key];
      else next[key] = value;
      return next;
    });
  }, []);
  // What a page read aloud stops with it: on Continue, and on the way to the results.
  const pageIndex = view.current?.index;
  useEffect(() => () => stopSpeech(), [pageIndex]);

  // How many choices the digit keys reach on this page (0: none), for their keycaps and hint.
  const [choiceKeys, setChoiceKeys] = useState(0);
  const [listenKeys, setListenKeys] = useState(false);
  useEffect(() => {
    const targets = digitTargets();
    setChoiceKeys(targets.length);
    setListenKeys(targets[0]?.getAttribute('role') !== 'radio');
  }, [view]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => playerKey(event, mainButton.current);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The items' notes for a reload, kept with this attempt's drafts.
  const keep = useMemo(
    () => ({
      load: (key: string) => loadKept({ lang, id, attemptId: view.attemptId }, key),
      save: (key: string, value: string) =>
        saveKept({ lang, id, attemptId: view.attemptId }, key, value),
    }),
    [lang, id, view.attemptId],
  );

  function answer(ref: Ref, value: Answer | undefined) {
    setDrafts((current) => {
      const next = { ...current };
      if (value === undefined) delete next[ref];
      else next[ref] = value;
      return next;
    });
  }

  /** A 409, or a failed post after the countdown: reads the attempt again and renders it. */
  async function reread(code: string, status: number) {
    const asked = Date.now();
    const result = await readAttempt(lang, id);
    if (!result.ok || result.data.attempt === null) {
      setError(errorMessage(result.ok ? code : result.code, result.ok ? status : result.status));
      return;
    }
    rememberAttempt(lang, id, result.data.attempt, asked);
    show(result.data.attempt, asked);
    setError(errorMessage(code, status));
  }

  /** Posts the page at the cursor; `afterZero` when its countdown ran out here. */
  async function post(afterZero = false) {
    if (!page || sent.current === page.index) return;
    sent.current = page.index;
    const refs = new Set(unitRefs(page));
    const answers = Object.fromEntries(
      Object.entries(drafts).filter(([ref]) => refs.has(ref)),
    ) as Record<Ref, Answer>;

    setPending(true);
    setError(null);
    const asked = Date.now();
    const result = await submitPage(lang, id, page.index, view.attemptId, answers);
    setPending(false);

    if (!result.ok) {
      sent.current = null;
      // After the countdown, the server may have closed the page already: its word counts.
      if (result.status === 409 || afterZero || timedOut === page.index) {
        return reread(result.code, result.status);
      }
      setError(errorMessage(result.code, result.status));
      return;
    }

    const { feedback, attempt } = result.data;
    rememberAttempt(lang, id, attempt, asked);
    // The page is locked on the server: its drafts are done with.
    const rest = Object.fromEntries(Object.entries(drafts).filter(([ref]) => !refs.has(ref)));
    saveDrafts(slot, rest);

    if (feedback === null || page.role !== 'practice') {
      setDrafts(rest);
      show(attempt, asked);
      return;
    }

    const byRef = new Map(feedback.map((f) => [f.ref, f]));
    setChecked({ feedback: byRef, next: attempt, at: asked });
    // Right at once on a page whose items all allow it: a green flash, then on.
    const allRight = feedback.every((f) => f.outcome === 'fully_correct');
    const skip = page.items.every((item) => lessons.player.typeSkipsFeedbackWhenRight(item.type));
    if (allRight && skip) {
      // A matching board first slides its boxes into place, as in the prototype.
      const delay = page.items.some((item) => SLIDING_ITEMS.has(item.type)) ? MATCH_SLIDE_MS : 0;
      setFlashDelay(delay);
      setFlash(true);
      flashTimer.current = window.setTimeout(() => {
        flashTimer.current = null;
        setDrafts(rest);
        show(attempt, asked);
      }, delay + FLASH_MS);
    }
  }

  /** The countdown at zero: the page locks here, then its drafts go. */
  function zero() {
    if (page) setTimedOut(page.index);
    void post(true);
  }

  function next() {
    if (!checked) return;
    setDrafts((current) => {
      const refs = page ? new Set(unitRefs(page)) : new Set<string>();
      return Object.fromEntries(Object.entries(current).filter(([ref]) => !refs.has(ref)));
    });
    show(checked.next, checked.at);
  }

  if (page === null) {
    // On the way to the results.
    return null;
  }

  const exam = page.role === 'exam';
  const examPages = outline.pages.filter((p) => p.role === 'exam');
  const examCards =
    exam &&
    page.items.length > 1 &&
    page.items.reduce(
      (n, item) =>
        n +
        ('units' in item
          ? (item.units as { kind: string }[]).filter((u) => u.kind === 'text').length
          : 0),
      0,
    ) > 1;
  // No exam page after this one: Finish the exam.
  const lastExam = exam && !outline.pages.slice(page.index + 1).some((p) => p.role === 'exam');
  // Ran out while the learner was away: the page shows, locked, until Next.
  const ranOut = exam && view.remainingMs === 0;
  const locked = pending || checked !== null || ranOut || timedOut === page.index;

  const props = {
    lang,
    answers: drafts,
    onAnswer: answer,
    feedback: checked?.feedback ?? null,
    locked,
    hold,
    nudged,
    keep,
    outline,
  };
  // Holds only stand before the page is sent: Continue after a Check is never held.
  const pageHolds = checked ? [] : Object.values(holds);
  const blocked = pageHolds.some((h) => h.kind === 'block');
  const nudging = pageHolds.some((h) => h.kind === 'nudge');
  // A step lends the button to an item (Next line) before anything else.
  const step = pageHolds.find((h) => h.kind === 'step' && h.onStep);
  const holdMessage = pageHolds.find((h) => h.message && (h.kind !== 'nudge' || nudged))?.message;
  const rightCount = checked
    ? [...checked.feedback.values()].filter((f) => f.outcome === 'fully_correct').length
    : 0;
  const allRight = checked !== null && rightCount === checked.feedback.size;
  const tally = checked
    ? t('checkedTally', { right: rightCount, total: checked.feedback.size })
    : '';

  const button = (() => {
    if (checked) return { label: t('continue'), onClick: next };
    if (step?.onStep) return { label: step.label ?? t('continue'), onClick: step.onStep };
    switch (page.role) {
      case 'practice':
        return { label: t('check'), onClick: () => void post() };
      case 'examIntro':
        return { label: t('startExam'), onClick: () => void post() };
      case 'exam':
        return { label: lastExam ? t('finishExam') : t('next'), onClick: () => void post() };
      case 'discussion':
        return { label: t('continueToExam'), onClick: () => void post() };
      default:
        return { label: t('continue'), onClick: () => void post() };
    }
  })();

  return (
    <div
      ref={top}
      data-page-index={page.index}
      data-page-role={page.role}
      // open, checked (the feedback shows, Continue next) or flash (on its own to the next page).
      data-state={flash ? 'flash' : checked ? 'checked' : 'open'}
      // Checked: every answer right, or not. The action bar takes its colour.
      data-outcome={checked ? (allRight ? 'right' : 'wrong') : undefined}
      // Full screen, so its foot sticks: lesson.css keys on it.
      data-player=""
      data-choice-keys={choiceKeys > 0 ? '' : undefined}
      className="lesson-view"
      style={{ '--flash-delay': `${flashDelay}ms` } as React.CSSProperties}
    >
      <div className="lesson-layout">
        <div className="lesson-main">
          <PlayerHeader
            outline={outline}
            index={page.index}
            // Checked: the header counts the page's points already.
            practice={checked?.next.practice ?? view.practice}
            exam={exam}
            pagePath={pagePath}
            showScore={page.items.some((item) => 'units' in item && item.units.length > 0)}
          />

          <section className="lesson-task" aria-labelledby="lesson-task-heading">
            <div className="lesson-task-top">
              <div>
                <p className="lesson-task-label">{pick(outline.pages[page.index]!.step, locale)}</p>
                <h1
                  id="lesson-task-heading"
                  ref={heading}
                  tabIndex={-1}
                  className="lesson-task-heading outline-none"
                >
                  {pick(page.instructions, locale)}
                </h1>
              </div>
              {exam && receivedAt !== null && view.remainingMs !== null ? (
                <ExamTimer
                  key={`${view.attemptId}:${page.index}`}
                  deadline={receivedAt + view.remainingMs}
                  ranOut={ranOut}
                  onZero={zero}
                  limitS={outline.pages[page.index]!.limitS ?? 1}
                />
              ) : null}
            </div>

            {ranOut ? (
              <p
                role="status"
                className="rounded-md border border-amber-400/50 bg-amber-400/10 p-3 text-amber-200"
              >
                {t('timeRanOut')}
              </p>
            ) : null}

            {page.role === 'examIntro' ? (
              <ItemCard>
                <h2 className="text-lg font-semibold">{t('exam')}</h2>
                <p className="text-slate-300">
                  {t('examInfo', {
                    pages: examPages.length,
                    questions: examPages.reduce((sum, p) => sum + p.questions, 0),
                  })}
                </p>
                {/* Each exam page with its questions and countdown, as in the mockup. */}
                <ol className="flex flex-col gap-2" aria-label={t('exam')}>
                  {examPages.map((p, n) => (
                    <li
                      key={n}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 px-4 py-3"
                    >
                      <span className="font-medium text-slate-100">
                        {t('examPageTitle', { n: n + 1 })}
                      </span>
                      <span className="text-sm text-slate-400 tabular-nums">
                        {t('examPageDetail', { questions: p.questions, seconds: p.limitS ?? 0 })}
                      </span>
                    </li>
                  ))}
                </ol>
              </ItemCard>
            ) : null}

            {page.role === 'discussion' ? (
              <>
                <p className="text-slate-300">{t('discussionIntro')}</p>
                <Discussion
                  key={view.attemptId}
                  lang={lang}
                  id={id}
                  attemptId={view.attemptId}
                  onStale={(code, status) => void reread(code, status)}
                />
              </>
            ) : null}

            {/* Keyed by page, so the items of a new page start afresh. */}
            <div key={page.index} className="lesson-items">
              {page.items.map((item, n) =>
                examCards ? (
                  // Exam pages with several typed answers: one numbered card per task, as in the mockup.
                  <div key={n} className="lesson-exam-card">
                    <span className="lesson-exam-card-number" aria-hidden="true">
                      {n + 1}.
                    </span>
                    <Item item={item} {...props} />
                  </div>
                ) : (
                  <Item key={n} item={item} {...props} />
                ),
              )}
            </div>

            <div className="lesson-task-footer flex flex-col gap-3">
              <FormError message={error} />
              {page.role === 'discussion' ? (
                <p className="self-end text-sm text-ink/70">{t('tutorOffDuringExam')}</p>
              ) : null}
              <div className="lesson-action-row">
                {checked ? (
                  // For the eye: the sr-only status below already reads the tally out.
                  <p aria-hidden className="lesson-verdict">
                    <span className="lesson-verdict-icon">
                      <Icon
                        name={allRight ? 'check' : 'close'}
                        className="size-5"
                        strokeWidth={2.6}
                      />
                    </span>
                    {allRight ? t('allRight') : tally}
                  </p>
                ) : null}
                {!checked && choiceKeys > 1 ? (
                  <p aria-hidden className="lesson-key-hint">
                    <kbd>1</kbd>–<kbd>{Math.min(9, choiceKeys)}</kbd>{' '}
                    {t(listenKeys ? 'keyListen' : 'keyChoose')}
                  </p>
                ) : null}
                {/* Read out as it changes: "Line 3 of 8", "Flip every card to continue." */}
                <p
                  className="text-ink/70 empty:hidden"
                  role="status"
                  data-hold-message={holdMessage ? '' : undefined}
                >
                  {holdMessage ?? ''}
                </p>
                <kbd aria-hidden className="lesson-key">
                  <svg
                    viewBox="0 0 16 16"
                    className="size-3.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M13 3v5a2 2 0 0 1-2 2H3M6 7l-3 3 3 3" />
                  </svg>
                </kbd>
                <button
                  ref={mainButton}
                  type="button"
                  // The second click of a double-click would land on the next
                  // page's Check (or Next) and send it blank: only single
                  // clicks count. A key press has detail 0.
                  onClick={(event) => {
                    if (event.detail > 1) return;
                    // A nudge lets the first press show its notes; the next one sends.
                    if (nudging && !nudged && !step) {
                      setNudged(true);
                      return;
                    }
                    button.onClick();
                  }}
                  disabled={pending || flash || (blocked && !step)}
                  className={`${PRIMARY_BUTTON} lesson-main-button`}
                >
                  {button.label}
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>

      <p role="status" className="sr-only">
        {flash ? t('allRight') : checked ? tally : ''}
      </p>
    </div>
  );
}

/** One item, by the renderer its type has in the registry. */
function Item({ item, ...props }: Omit<ItemProps, 'item'> & { item: ItemView }) {
  const t = useTranslations('Lesson');
  const Renderer = ITEM_RENDERERS[item.type] as React.ComponentType<ItemProps> | undefined;
  if (!Renderer) {
    return (
      <ItemCard>
        <p className="text-slate-400">{t('unavailable')}</p>
      </ItemCard>
    );
  }
  return <Renderer item={item} {...props} />;
}

/** Where a key press belongs to the control under it, not to the player. */
const OWN_KEYS = 'textarea, select, a[href], summary, dialog, [contenteditable="true"]';

/**
 * The player's keys. Enter presses the main button (Check, Continue, Next)
 * from the page or from a choice, and from a typed answer too, where the
 * field is no form's own. 1 to 9 pick the choices of a page with one set of
 * them. Any other control keeps its keys: a button its Enter, a list its
 * arrows, the tutor's box its Enter.
 */
function playerKey(event: KeyboardEvent, main: HTMLButtonElement | null) {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey)
    return;
  const target = event.target instanceof HTMLElement ? event.target : null;
  if (target?.closest(OWN_KEYS)) return;
  const field = target instanceof HTMLInputElement;
  if (field && (target.form !== null || !['text', 'search', ''].includes(target.type))) return;
  const button = target?.closest('button');
  const choice = button?.getAttribute('role') === 'radio';
  if (event.key === 'Enter') {
    if ((button && !choice) || !main || main.disabled) return;
    event.preventDefault();
    main.click();
    return;
  }
  if (field || !/^[1-9]$/.test(event.key)) return;
  const option = digitTargets()[Number(event.key) - 1];
  if (!option || option.matches(':disabled, [aria-disabled="true"]')) return;
  event.preventDefault();
  option.click();
  if (option.getAttribute('role') === 'radio') option.focus();
}

/**
 * What the digit keys press on the page: the choices of its one question,
 * or else the listen buttons of its word tiles.
 */
function digitTargets(): HTMLElement[] {
  const groups = document.querySelectorAll('.lesson-items [role="radiogroup"]');
  if (groups.length === 1) return [...groups[0]!.querySelectorAll<HTMLElement>('[role="radio"]')];
  if (groups.length > 1) return [];
  return [...document.querySelectorAll<HTMLElement>('.lesson-word-tile button')];
}

/**
 * ✕ (Leave the lesson), the lesson's title and step, the progress bar cut
 * into the outline's sections (A, B, C, then the exam), each as long as its
 * pages' seconds, and the header score. The bar only shows the way: there
 * is no Previous. During the exam the ✕ asks first, and the score stays still.
 */
function PlayerHeader({
  outline,
  index,
  practice,
  exam,
  pagePath,
  showScore,
}: {
  outline: LessonOutline;
  index: number;
  practice: AttemptView['practice'];
  exam: boolean;
  pagePath: string;
  showScore: boolean;
}) {
  const t = useTranslations('Lesson');
  const locale = useLocale();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => recordPlayerOrigin(pagePath), [pagePath]);
  function leave() {
    if (playerHasLessonOrigin(pagePath)) router.back();
    else router.replace(pagePath);
  }
  const hasExam = outline.pages.some((page) => page.role === 'exam' && page.questions > 0);
  const practiceWeight = hasExam ? lessons.player.POLICY.practiceWeight : 100;
  const total = outline.pages.reduce((sum, p) => sum + p.seconds, 0);
  const done = outline.pages.slice(0, index).reduce((sum, p) => sum + p.seconds, 0);
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  const segments = lessonSegments(outline);
  const current = segments.find((segment) => segment.pages.includes(index));

  const close = <Icon name="close" className="size-[18px]" strokeWidth={2.2} />;
  const closeClass =
    'press inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-fill-2 text-ink transition-colors hover:bg-fill-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

  return (
    <div className="lesson-player-header">
      {exam ? (
        <>
          <button
            type="button"
            aria-label={t('leave')}
            onClick={() => dialog.current?.showModal()}
            className={closeClass}
          >
            {close}
          </button>
          <ConfirmDialog
            ref={dialog}
            label={t('leave')}
            no={t('leaveNo')}
            yes={t('leaveYes')}
            onYes={() => {
              dialog.current?.close();
              leave();
            }}
          >
            {t('leaveConfirm')}
          </ConfirmDialog>
        </>
      ) : (
        <button type="button" onClick={leave} aria-label={t('leave')} className={closeClass}>
          {close}
        </button>
      )}
      <div className="lesson-session-meters">
        <p className="lesson-session-line">
          <span lang={outline.lessonId.split('-')[0]} className="lesson-session-title">
            {outline.title}
          </span>
          {current ? (
            <span className="lesson-session-step">
              {current.letter} · {current.exam ? t('finalExam') : pick(current.title, locale)}
            </span>
          ) : null}
          <span className="lesson-progress-percent tabular-nums">
            {t('stepOf', { current: index + 1, total: outline.pages.length })}
          </span>
        </p>
        <div
          role="progressbar"
          aria-label={t('progress')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="lesson-progress"
        >
          {segments.map((segment) => {
            const span = segment.pages.reduce((sum, n) => sum + outline.pages[n]!.seconds, 0);
            const past = segment.pages
              .filter((n) => n < index)
              .reduce((sum, n) => sum + outline.pages[n]!.seconds, 0);
            return (
              <span key={segment.letter} style={{ flexGrow: Math.max(1, span) }}>
                <span style={{ width: `${span === 0 ? 0 : (100 * past) / span}%` }} />
              </span>
            );
          })}
        </div>
      </div>
      {showScore ? (
        <p className="lesson-score">
          <Icon name="star" className="size-4 text-warning" />
          {exam ? <span className="lesson-score-exam">{t('exam')}</span> : null}
          <span data-testid="header-score" className="font-semibold tabular-nums text-ink">
            {t('tally', {
              earned:
                practice.possible === 0
                  ? 0
                  : Math.round((10 * practiceWeight * practice.earned) / practice.possible) / 10,
              possible: 100,
            })}
          </span>
        </p>
      ) : null}
    </div>
  );
}
