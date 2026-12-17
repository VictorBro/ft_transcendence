'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  DISCUSSION_LIMITS,
  LessonDiscussionSchema,
  type Language,
  type LessonDiscussionInput,
} from '@ft/shared';

import { FormError, SECONDARY_BUTTON } from '@/components/common/form';
import { Icon } from '@/components/common/icons';
import { isThinking, sendDiscussion } from '@/lib/lesson/discussion-client';
import { useErrorMessage } from '@/lib/i18n/error-message';

import { TutorAnswer, TutorThinking } from './tutor-answer';

/** One earlier turn: the learner's or the tutor's. */
type DiscussionTurn = LessonDiscussionInput['history'][number];

/** The message on its way, and the answer so far. */
interface Asking {
  message: string;
  answer: string;
  /** Set when the answer failed: the reason, translated. The answer so far stays. */
  error: string | null;
}

/**
 * The tutor of the discussion page (#151): the learner asks about the
 * lesson, the answer shows as it comes (#150's stream).
 *
 * The server keeps nothing between two messages: the turns live here, and
 * each message sends them back, the last DISCUSSION_LIMITS.historyTurns.
 * They are gone when the page is: the discussion is never stored.
 *
 * onStale: a 409, the attempt moved on elsewhere. The player reads it again.
 */
export function Discussion({
  lang,
  id,
  attemptId,
  onStale,
}: {
  lang: Language;
  id: string;
  attemptId: string;
  onStale: (code: string, status: number) => void;
}) {
  const t = useTranslations('Lesson');
  const tError = useTranslations('ErrorPage');
  const errorMessage = useErrorMessage();

  const [turns, setTurns] = useState<DiscussionTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [asking, setAsking] = useState<Asking | null>(null);
  // A message refused before it left (zod, as the API checks it).
  const [invalid, setInvalid] = useState<string | null>(null);
  // After a 429: when the learner may ask again, and the clock that counts down to it.
  const [waitUntil, setWaitUntil] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  // Whose limit it was: the learner's own (llm.tooManyMessages) or everyone's (llm.rateLimited).
  const [waitCode, setWaitCode] = useState('');
  // The running send: Stop aborts it, and so does the page going away.
  const running = useRef<AbortController | null>(null);

  // The section, the box, and whether the page follows the newest message:
  // it does until the learner scrolls up, and again at each message sent.
  const section = useRef<HTMLElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const follow = useRef(true);
  // What a screen reader hears once an answer is over: its text, whole, read
  // off the page so the Markdown is gone. speak: an answer just ended, read it.
  const [spoken, setSpoken] = useState('');
  const speak = useRef(false);
  // Stop reached by keyboard: when it goes, the focus goes back to the box.
  const keyOnStop = useRef(false);

  useEffect(() => () => running.current?.abort(), []);

  // The box docks above the player's action bar, which sticks to the bottom
  // too: it sits as high as that bar is tall, measured, as its text may wrap.
  useEffect(() => {
    const root = section.current;
    const bar = root?.closest('[data-player]')?.querySelector<HTMLElement>('.lesson-task-footer');
    if (!root || !bar) return;
    const observer = new ResizeObserver(() =>
      root.style.setProperty('--tutor-dock-bottom', `${bar.offsetHeight}px`),
    );
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);

  // The learner scrolls up to read: the page stops following until the next message.
  useEffect(() => {
    const scroller = scrollerOf(section.current);
    if (!scroller) return;
    const target = scroller === document.scrollingElement ? window : scroller;
    const onScroll = () => {
      follow.current = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 64;
    };
    target.addEventListener('scroll', onScroll, { passive: true });
    return () => target.removeEventListener('scroll', onScroll);
  }, []);

  // The box grows with its text, up to its max-height (lesson.css), then scrolls.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [draft]);

  useEffect(() => {
    if (waitUntil === null) return;
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= waitUntil) setWaitUntil(null);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [waitUntil]);

  const streaming = asking !== null && asking.error === null;
  // Sent, and no word of the answer yet: the dots, announced once.
  const thinking = isThinking(asking);
  const waiting = waitUntil !== null;
  const busy = streaming || waiting;

  /** Puts an unanswered message back in the box, unless the learner typed another since. */
  const restore = (message: string) => setDraft((current) => (current === '' ? message : current));

  /**
   * Sends one message. fromBox: typed in the box, which it then empties, and
   * gets back when nothing was answered. A suggested prompt leaves the box as it is.
   */
  async function ask(message: string, fromBox: boolean) {
    const parsed = LessonDiscussionSchema.safeParse({
      attemptId,
      message,
      history: turns.slice(-DISCUSSION_LIMITS.historyTurns),
    });
    if (!parsed.success) {
      setInvalid(errorMessage(parsed.error.issues[0]?.message ?? 'request.invalid'));
      return;
    }
    const controller = new AbortController();
    running.current = controller;
    follow.current = true;
    speak.current = false;
    setSpoken('');
    setInvalid(null);
    if (fromBox) setDraft('');
    setAsking({ message: parsed.data.message, answer: '', error: null });

    let answer = '';
    const result = await sendDiscussion(
      lang,
      id,
      parsed.data,
      (text) => {
        answer += text;
        setAsking((current) => current && { ...current, answer });
      },
      controller.signal,
    );
    running.current = null;
    // Whatever the end, words came: they are read out once (the effect below).
    speak.current = answer !== '';

    // Done, or stopped: the answer so far joins the turns. Stopped before
    // any word, the message goes back to the box.
    if (result.ok || controller.signal.aborted) {
      setAsking(null);
      if (answer === '') {
        if (fromBox) restore(parsed.data.message);
      } else
        setTurns((current) => [
          ...current,
          { role: 'user', text: parsed.data.message },
          // The API takes no longer turn: a longer answer goes back cut.
          { role: 'assistant', text: answer.slice(0, DISCUSSION_LIMITS.turnText) },
        ]);
      return;
    }
    if (result.status === 409) {
      speak.current = false;
      setAsking(null);
      onStale(result.code, result.status);
      return;
    }
    if (result.status === 429) {
      // Nothing was asked: the message waits in the box until the countdown ends.
      setAsking(null);
      if (fromBox) restore(parsed.data.message);
      const time = Date.now();
      setNow(time);
      setWaitCode(result.code);
      setWaitUntil(time + (result.retryAfter ?? 60) * 1000);
      return;
    }
    setAsking({
      message: parsed.data.message,
      answer,
      error: errorMessage(result.code, result.status),
    });
  }

  const seconds = waitUntil === null ? 0 : Math.max(1, Math.ceil((waitUntil - now) / 1000));
  // The tutor busy for everyone, or this learner's own limit: the minute's
  // with its countdown, the day's (more than a minute left) without one.
  const waitText =
    waitCode === 'llm.rateLimited'
      ? t('tutorBusy', { seconds })
      : seconds > 60
        ? t('comeBackTomorrow')
        : t('tooManyQuestions', { seconds });
  const prompts = [t('explainMistakes'), t('promptSummary'), t('promptExample')];
  const shown: DiscussionTurn[] = asking
    ? [...turns, { role: 'user', text: asking.message }, { role: 'assistant', text: asking.answer }]
    : turns;
  // The index of an answer cut short by an error, or -1.
  const cut = asking?.error ? shown.length - 1 : -1;

  // The suggestions start a discussion: once one is under way, the box carries it.
  const empty = shown.length === 0;
  // What grows as the discussion goes on: a turn, a piece of the answer, an error.
  const growth = `${shown.length}:${asking?.answer.length ?? 0}:${asking?.error ?? ''}`;

  // An answer over, done, stopped or cut: its text as the page shows it, once.
  // Not while streaming: React may run the effect of an earlier piece late,
  // after speak is set, and the page does not show the whole answer yet.
  useEffect(() => {
    if (streaming || !speak.current) return;
    speak.current = false;
    const answers = section.current?.querySelectorAll('[data-turn="assistant"]');
    setSpoken(answers?.[answers.length - 1]?.textContent ?? '');
  }, [turns, asking, streaming]);

  // Stop gone while it had the keyboard's focus: the box takes it, not the page.
  useLayoutEffect(() => {
    if (streaming || !keyOnStop.current) return;
    keyOnStop.current = false;
    if (document.activeElement === document.body || document.activeElement === null)
      box.current?.focus();
  }, [streaming]);

  // The newest message in sight while the answer comes, unless the learner scrolled up.
  useEffect(() => {
    const scroller = scrollerOf(section.current);
    if (growth.startsWith('0:') || !follow.current || !scroller) return;
    scroller.scrollTop = scroller.scrollHeight;
  }, [growth]);

  return (
    <section ref={section} data-slot="discussion" aria-label={t('tutor')} className="tutor-chat">
      {!empty ? (
        // Not live: the region below reads each answer once, whole, not piece by piece.
        <ol className="tutor-chat-log">
          {shown.map((turn, n) =>
            // The answer not started yet: the dots after the list stand in for it.
            turn.text === '' ? null : (
              <li
                key={n}
                data-turn={turn.role}
                // The failed answer, last of the list: dimmed and trailing off,
                // so it reads as cut short, not finished, above its error.
                data-interrupted={n === cut || undefined}
                // The learner's text as typed, in a bubble on the right; the
                // tutor's in Markdown across the column, its paragraphs from
                // it: no pre-wrap, or every line doubles.
                className={
                  turn.role === 'user'
                    ? 'max-w-[85%] self-end rounded-[20px] bg-fill-2 px-4 py-2.5 whitespace-pre-wrap text-ink'
                    : n === cut
                      ? 'text-ink-2'
                      : 'text-ink'
                }
              >
                <span className="sr-only">{turn.role === 'user' ? t('you') : t('tutor')}: </span>
                {turn.role === 'user' ? (
                  turn.text
                ) : (
                  <TutorAnswer text={turn.text} cut={n === cut} />
                )}
              </li>
            ),
          )}
          {/* Where the answer will start: seen only, announced by the region below. */}
          {thinking ? <TutorThinking /> : null}
        </ol>
      ) : null}

      {/*
        Always there, so a screen reader announces its text when it comes. It says
        the tutor thinks, is emptied at the first word, and gets the answer once it
        is over: said once a message, never once a piece. aria-live, not
        role="status": the 429 countdown keeps the region's one status role.
      */}
      <p aria-live="polite" className="sr-only" data-slot="tutor-status">
        {thinking ? t('tutorThinking') : spoken}
      </p>

      {asking?.error ? (
        <div className="flex flex-wrap items-center gap-3">
          <FormError message={asking.error} />
          <button
            type="button"
            // The box may hold a new message by now: Try again leaves it alone.
            onClick={() => void ask(asking.message, false)}
            className={SECONDARY_BUTTON}
          >
            {tError('tryAgain')}
          </button>
        </div>
      ) : null}

      {/* Docked at the bottom, above the action bar: the suggestions, then the box. */}
      <div className="tutor-chat-dock">
        {waiting ? (
          <p role="status" className="tutor-chat-wait">
            {waitText}
          </p>
        ) : null}

        {empty ? (
          <ul className="tutor-chat-prompts" aria-label={t('suggestions')}>
            {prompts.map((prompt) => (
              <li key={prompt}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={(event) => {
                    // The suggestions go once one is sent: from the keyboard
                    // (no pointer, detail 0), the focus moves on to the box.
                    // Not on a tap, which would open a phone's keyboard.
                    if (event.detail === 0) box.current?.focus();
                    void ask(prompt, false);
                  }}
                  className="tutor-chat-prompt"
                >
                  {prompt}
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <form
          className="tutor-composer field"
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy && draft.trim() !== '') void ask(draft, true);
          }}
        >
          <label className="flex min-w-0 flex-1">
            <span className="sr-only">{t('yourQuestion')}</span>
            <textarea
              ref={box}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                // Enter sends, Shift+Enter starts a new line; not while an input method composes.
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              // Open while the answer comes, so the focus stays here: only a 429 closes it.
              disabled={waiting}
              rows={1}
              maxLength={DISCUSSION_LIMITS.message}
              placeholder={t('yourQuestion')}
              className="tutor-composer-input"
            />
          </label>
          {/*
            Keyed apart: the same <button> turned into Send while the click on Stop
            still runs (the abort answers at once), and the end of that click then
            sent the form. A new element starts its own click, the old one is gone.
            Round, an icon in it: the aria-label names it.
          */}
          {streaming ? (
            <button
              key="stop"
              type="button"
              aria-label={t('stop')}
              title={t('stop')}
              // The second click of a double-click on Send lands here: only single clicks stop.
              onClick={(event) => {
                if (event.detail <= 1) running.current?.abort();
              }}
              // Focused from the keyboard: the box gets the focus back when Stop goes.
              onFocus={(event) => {
                keyOnStop.current = event.currentTarget.matches(':focus-visible');
              }}
              onBlur={(event) => {
                if (event.relatedTarget) keyOnStop.current = false;
              }}
              data-stop=""
              className="tutor-composer-button"
            >
              <Icon name="stop" className="size-4" />
            </button>
          ) : (
            <button
              key="send"
              type="submit"
              aria-label={t('send')}
              title={t('send')}
              disabled={busy || draft.trim() === ''}
              // The same the other way: a double-click on Stop must not send again.
              onClick={(event) => {
                if (event.detail > 1) event.preventDefault();
                // Sent from the keyboard: Stop takes Send's place, so the focus goes to the box.
                else if (event.detail === 0) box.current?.focus();
              }}
              className="tutor-composer-button"
            >
              <Icon name="arrowUp" className="size-4.5" strokeWidth={2.4} />
            </button>
          )}
        </form>
        <FormError message={invalid} />
      </div>
    </section>
  );
}

/** What scrolls the page: the player's scroller, or else the document. */
function scrollerOf(node: HTMLElement | null): Element | null {
  return node?.closest('[data-scroll-root]') ?? document.scrollingElement;
}
