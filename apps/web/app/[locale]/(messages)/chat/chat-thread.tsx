'use client';

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { MessageTextSchema, SERVER_EVENTS, type MessagePage, type PublicUser } from '@ft/shared';

import { Link } from '@/i18n/navigation';
import { FormError, SECONDARY_BUTTON } from '@/components/common/form';
import { Icon } from '@/components/common/icons';
import { AvatarWithDot } from '@/components/realtime/presence-dot';
import {
  markRead,
  sendMessage,
  useServerEvent,
  useSocketStatus,
  useUnreadCounts,
} from '@/components/realtime/tab-socket';
import { fetchEarlierMessages, fetchNewestMessages } from '@/lib/chat/conversations-client';
import { useErrorMessage } from '@/lib/i18n/error-message';
import {
  addEarlier,
  catchUp,
  dayIn,
  knownZone,
  mergeMessages,
  threadDays,
  type ThreadItem,
} from '@/lib/chat/thread';

import { FriendStatus } from './conversation-list';

// How far from the end of the pane still counts as reading the newest message.
const NEAR_END_PX = 80;
// The tallest the box grows as lines are added, in pixels, before it scrolls.
const COMPOSER_MAX_PX = 160;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * One conversation: the messages, oldest first, and the box to write in. The
 * props are where it starts; from there it keeps itself current: every
 * dm:message for this conversation, and the newest page again on each
 * connect, for whatever came while the tab was away.
 */
export function ChatThread({
  user,
  online,
  page: rendered,
  me,
  timeZone,
}: {
  user: PublicUser;
  /** Whether this friend was online at render. Undefined for someone no longer a friend: no dot, no box. */
  online?: boolean;
  /** The newest page at render. */
  page: MessagePage;
  me: string;
  /** The reader's, for the times. */
  timeZone: string;
}) {
  const t = useTranslations('MessagesPage');
  const errorMessage = useErrorMessage();
  const status = useSocketStatus();
  const counts = useUnreadCounts();
  const visible = usePageVisible();
  const [page, setPage] = useState(rendered);
  const [earlier, setEarlier] = useState<{ loading: boolean; error: string | null }>({
    loading: false,
    error: null,
  });
  const pane = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  // Set before a change that should end on the newest message, and used up
  // once it is on screen. Set for the first paint too.
  const stick = useRef(true);
  // What the thread holds, for the catch-up to read when it starts: a ref, so
  // a new message does not start it again.
  const shown = useRef(page.messages);
  // The message that was first before Load earlier, to bring back to the top.
  const anchor = useRef<string | null>(null);
  const headingId = useId();
  const friend = online !== undefined;

  useServerEvent(SERVER_EVENTS.DM_MESSAGE, ({ userId, message }) => {
    if (userId !== user.id) return;
    stick.current ||= message.senderId === me || atNewest(pane.current, bottom.current);
    setPage((held) => ({ ...held, messages: mergeMessages(held.messages, [message]) }));
  });

  useEffect(() => {
    shown.current = page.messages;
  }, [page.messages]);

  // On every connect, the first included and on mount when already connected:
  // a message sent while the tab was away, or before this listened, comes in
  // with the newest page.
  useEffect(() => {
    if (status !== 'connected') return;
    let current = true;
    // Taken now: a message heard during the fetch says nothing about the gap.
    const before = shown.current;
    void fetchNewestMessages(user.id).then((result) => {
      if (!current || !result.ok) return;
      stick.current ||= atNewest(pane.current, bottom.current);
      setPage((held) => catchUp(held, result.data, before));
    });
    return () => {
      current = false;
    };
  }, [status, user.id]);

  // Read while it is in front of the reader. Every read is answered with a
  // snapshot, a new `counts` even when unchanged, so a message that landed
  // while the read was out gets read too.
  useEffect(() => {
    if (visible && status === 'connected' && (counts?.[user.id] ?? 0) > 0) markRead(user.id);
  }, [visible, status, counts, user.id]);

  // After paint, so it runs after Next's own scroll to the top of a new page.
  useEffect(() => {
    if (!stick.current) return;
    stick.current = false;
    showNewest(pane.current, bottom.current);
  }, [page.messages]);

  // After Load earlier, the message that was first goes back to the top, where
  // the reader was: left alone, the older page pushes it down. Before paint, so
  // the jump never shows.
  useLayoutEffect(() => {
    const id = anchor.current;
    if (id === null) return;
    anchor.current = null;
    pane.current?.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ block: 'start' });
  }, [page.messages]);

  async function loadEarlier(cursor: string) {
    const first = page.messages[0]?.id ?? null;
    setEarlier({ loading: true, error: null });
    const result = await fetchEarlierMessages(user.id, cursor);
    if (result.ok) {
      anchor.current = first;
      setPage((held) => addEarlier(held, cursor, result.data));
    }
    setEarlier({
      loading: false,
      error: result.ok ? null : errorMessage(result.code, result.status),
    });
  }

  const cursor = page.nextCursor;

  return (
    <section
      aria-labelledby={headingId}
      className="flex min-h-96 min-w-0 flex-1 flex-col overflow-hidden rounded-window bg-surface lg:min-h-0"
    >
      <header className="flex items-center gap-3.5 px-5 py-4 sm:px-6">
        <AvatarWithDot user={user} online={online} size={44} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 id={headingId} className="truncate text-[17px] font-bold">
            {user.displayName}
          </h2>
          {online === undefined ? null : <FriendStatus user={user} online={online} />}
        </div>
        <Link
          href={`/users/${user.id}`}
          prefetch={false}
          className="inline-flex h-11 shrink-0 items-center rounded-row bg-fill-2 px-3.5 text-sm font-semibold text-ink transition-colors hover:bg-fill-3"
        >
          {t('viewProfile')}
        </Link>
        {/* On a phone, All messages above the thread does it. */}
        <Link
          href="/chat"
          aria-label={t('closeThread')}
          className="grid size-11 shrink-0 place-items-center rounded-row text-ink/60 transition-colors hover:bg-fill-2 hover:text-ink max-lg:hidden"
        >
          <Icon name="close" className="size-[18px]" strokeWidth={2} />
        </Link>
      </header>

      {/* The scrolling pane from `lg`; below it the page scrolls. relative, see Shell.
          The log is pushed to its foot, so a short thread sits over the box. */}
      <div
        ref={pane}
        className="relative flex flex-1 flex-col gap-4 px-4 pt-4 pb-2 sm:px-7 lg:overflow-y-auto"
      >
        {cursor === null ? null : (
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              disabled={earlier.loading}
              onClick={() => void loadEarlier(cursor)}
              className={SECONDARY_BUTTON}
            >
              {t('loadEarlier')}
            </button>
            <FormError message={earlier.error} />
          </div>
        )}
        {page.messages.length === 0 ? (
          <p className="mt-auto text-center text-sm text-ink/60">{t('noMessages')}</p>
        ) : null}
        {/* Always there, so a screen reader hears the first message arrive too. */}
        <div role="log" aria-labelledby={headingId} className="mt-auto flex flex-col gap-2">
          {threadDays(page.messages, me, timeZone).map(({ day, items }) => (
            <div key={day} className="flex flex-col">
              <DayPill day={day} timeZone={timeZone} />
              <ol className="flex flex-col">
                {items.map((item) => (
                  <MessageItem
                    key={item.message.id}
                    item={item}
                    name={user.displayName}
                    timeZone={timeZone}
                  />
                ))}
              </ol>
            </div>
          ))}
        </div>
      </div>

      <div ref={bottom} className="px-3 pt-2 pb-3 sm:px-5 sm:pb-5">
        {friend ? (
          <Composer userId={user.id} name={user.displayName} />
        ) : (
          <p className="rounded-[20px] bg-fill-1 px-5 py-3.5 text-sm text-ink/70">
            {t('onlyFriends')}
          </p>
        )}
      </div>
    </section>
  );
}

/** Today, Yesterday or the date, over a day of the thread. */
function DayPill({ day, timeZone }: { day: string; timeZone: string }) {
  const t = useTranslations('MessagesPage');
  const format = useFormatter();
  const now = Date.now();
  const label =
    day === dayIn(new Date(now), timeZone)
      ? t('today')
      : day === dayIn(new Date(now - DAY_MS), timeZone)
        ? t('yesterday')
        : // A calendar date: formatted in UTC, it never moves by a day.
          format.dateTime(new Date(`${day}T12:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' });

  return (
    // The server and the browser may disagree on today around midnight: no hydration error.
    <p
      className="mb-3.5 self-center rounded-full bg-fill-2 px-3 py-1 text-[12.5px] font-semibold text-ink/60"
      suppressHydrationWarning
    >
      {label}
    </p>
  );
}

/**
 * One bubble: mine on the right in the accent, theirs on the left in grey.
 * The last of a group carries the time under it and a smaller corner on
 * its author's side; the others keep their time for a screen reader.
 */
function MessageItem({
  item: { message, mine, last },
  name,
  timeZone,
}: {
  item: ThreadItem;
  name: string;
  timeZone: string;
}) {
  const t = useTranslations('MessagesPage');
  const format = useFormatter();
  const corner = last ? (mine ? 'rounded-br-md' : 'rounded-bl-md') : '';

  return (
    <li
      data-id={message.id}
      className={`flex flex-col ${mine ? 'items-end' : 'items-start'} ${last ? 'mb-3.5' : 'mb-1'}`}
    >
      {/* max-w-full in the cap: a word of 1,000 letters wraps rather than widening the page. */}
      <p
        className={`max-w-[85%] rounded-[20px] px-4 py-2.5 text-[15.5px] leading-[1.45] whitespace-pre-wrap wrap-break-word sm:max-w-[62%] ${corner} ${mine ? 'bg-accent text-on-accent' : 'bg-fill-2 text-ink'}`}
      >
        {/* The side tells the eye who wrote it; this tells a screen reader. */}
        <span className="sr-only">{mine ? t('you') : name}: </span>
        {message.text}
      </p>
      {/* The day is in the pill above. The server and the browser may word a
          time a little differently (their ICU data): no hydration error. */}
      <time
        dateTime={message.createdAt}
        className={last ? 'mt-1.5 px-1.5 text-[11.5px] text-ink/55' : 'sr-only'}
        suppressHydrationWarning
      >
        {format.dateTime(new Date(message.createdAt), {
          timeStyle: 'short',
          timeZone: knownZone(timeZone),
        })}
      </time>
    </li>
  );
}

/**
 * The box: Enter sends, Shift+Enter starts a new line. One send at a time:
 * the box is read-only until the ack, so the text cleared after it is the text
 * that was sent. On failure the text stays, to send again. The message joins
 * the thread as a dm:message, which reaches the sending tab before the ack.
 */
function Composer({ userId, name }: { userId: string; name: string }) {
  const t = useTranslations('MessagesPage');
  const errorMessage = useErrorMessage();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const errorId = useId();
  const hintId = useId();
  const input = useRef<HTMLTextAreaElement>(null);

  // The box grows with its lines up to COMPOSER_MAX_PX, then scrolls; it
  // shrinks back once the text is sent.
  useLayoutEffect(() => {
    const box = input.current;
    if (box === null) return;
    box.style.height = 'auto';
    box.style.height = `${Math.min(box.scrollHeight, COMPOSER_MAX_PX)}px`;
  }, [text]);

  async function send() {
    if (sending) return;
    const parsed = MessageTextSchema.safeParse(text);
    if (!parsed.success) {
      setError(errorMessage(parsed.error.issues[0]?.message ?? 'unknown'));
      return;
    }

    setSending(true);
    const result = await sendMessage(userId, parsed.data);
    setSending(false);
    if (!result.ok) {
      setError(errorMessage(result.code));
      return;
    }
    setText('');
    setError(null);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // An Enter that ends an IME composition only confirms the word. Safari ends
    // the composition before this keydown, so there only keyCode 229 tells.
    const { isComposing, keyCode } = event.nativeEvent;
    if (event.key !== 'Enter' || event.shiftKey || isComposing || keyCode === 229) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
      className="flex flex-col gap-2"
    >
      <label htmlFor={inputId} className="sr-only">
        {t('messageLabel')}
      </label>
      <div className="flex items-end gap-2.5 rounded-[24px] bg-fill-2 py-1.5 pr-1.5 pl-5 transition-shadow focus-within:shadow-[inset_0_0_0_1px_var(--accent),0_0_0_4px_var(--accent-soft)]">
        <textarea
          ref={input}
          id={inputId}
          name="message"
          rows={1}
          value={text}
          readOnly={sending}
          onChange={(event) => {
            setText(event.target.value);
            // It was about the text before this change.
            setError(null);
          }}
          onKeyDown={onKeyDown}
          placeholder={t('writeTo', { name })}
          aria-describedby={`${errorId} ${hintId}`}
          className="min-w-0 flex-1 resize-none bg-transparent py-2.5 text-[15.5px] leading-normal text-ink outline-none placeholder:text-ink/50"
        />
        {/* Greyed while there is nothing to send. Enter still submits, so an
            empty or too long text says why. */}
        <button
          type="submit"
          disabled={sending || text.trim() === ''}
          aria-label={t('send')}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-on-accent transition-colors active:bg-accent-press disabled:bg-fill-3 disabled:text-ink/40"
        >
          <Icon name="send" className="size-[18px]" strokeWidth={2.2} />
        </button>
      </div>
      <p id={hintId} className="px-5 text-xs text-ink/50 max-sm:hidden">
        {t('sendHint')}
      </p>
      <div id={errorId}>
        <FormError message={error} />
      </div>
    </form>
  );
}

function subscribeVisibility(watch: () => void): () => void {
  document.addEventListener('visibilitychange', watch);
  return () => document.removeEventListener('visibilitychange', watch);
}

/** Whether the tab is in front: a hidden one must not mark anything read. */
function usePageVisible(): boolean {
  return useSyncExternalStore(
    subscribeVisibility,
    () => document.visibilityState === 'visible',
    () => false,
  );
}

/**
 * At the newest message: the pane scrolled to its end (from `lg`, where it
 * scrolls) and the bottom of the thread on screen (below, where the page does).
 */
function atNewest(pane: HTMLElement | null, bottom: HTMLElement | null): boolean {
  if (pane === null || bottom === null) return false;
  const paneAtEnd = pane.scrollHeight - pane.scrollTop - pane.clientHeight < NEAR_END_PX;
  return paneAtEnd && bottom.getBoundingClientRect().top < window.innerHeight;
}

function showNewest(pane: HTMLElement | null, bottom: HTMLElement | null): void {
  if (pane === null || bottom === null) return;
  pane.scrollTop = pane.scrollHeight;
  bottom.scrollIntoView({ block: 'nearest' });
}
