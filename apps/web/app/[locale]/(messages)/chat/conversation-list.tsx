'use client';

import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { SERVER_EVENTS, type Conversation, type Friend, type PublicUser } from '@ft/shared';

import { Link, useRouter } from '@/i18n/navigation';
import { Avatar } from '@/components/common/avatar';
import { Icon } from '@/components/common/icons';
import { AvatarWithDot } from '@/components/realtime/presence-dot';
import {
  useFriendOnline,
  useServerEvent,
  useUnread,
  useUnreadTotal,
} from '@/components/realtime/tab-socket';
import { dayIn, knownZone } from '@/lib/chat/thread';
import { badgeText } from '@/lib/realtime/unread';

/** The small capitals over Online now and Conversations. */
const EYEBROW = 'text-xs font-semibold tracking-[0.08em] text-ink/60 uppercase';

/** Whether a name holds what was typed in Find a friend, case and accents aside. */
const matches = (name: string, query: string) => {
  const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return fold(name).includes(fold(query.trim()));
};

/**
 * The left column: the title with how many messages wait, Find a friend,
 * the friends online now, then every conversation, the latest message first.
 *
 * A new message moves its row up here rather than through RefreshOn: a
 * render costs three or four API calls per tab, and messages come far more
 * often than friend events. Only one from someone not listed yet refreshes
 * the page, since a row needs their name and avatar. A friend opened before
 * the first message is listed too, on top, so the list never says there is
 * nobody beside their thread.
 */
export function ConversationList({
  conversations,
  friends,
  open,
  timeZone,
}: {
  conversations: Conversation[];
  /** The friends, each online or not at render. Anyone else gets no dot. */
  friends: Friend[];
  /** Whose thread is open beside the list, if any. */
  open: PublicUser | null;
  /** The reader's, for the times. */
  timeZone: string;
}) {
  const t = useTranslations('MessagesPage');
  const router = useRouter();
  const [query, setQuery] = useState('');
  // The last message heard per conversation since the render, which may be later than its own.
  const [heard, setHeard] = useState<Partial<Record<string, string>>>({});

  useServerEvent(SERVER_EVENTS.DM_MESSAGE, ({ userId, message }) => {
    if (conversations.some(({ user }) => user.id === userId)) {
      setHeard((last) => ({ ...last, [userId]: message.createdAt }));
    } else {
      router.refresh();
    }
  });

  const friendsOnline = new Map(friends.map((user) => [user.id, user.online]));
  const latest = ({ user, lastMessageAt }: Conversation) =>
    Math.max(Date.parse(lastMessageAt), Date.parse(heard[user.id] ?? lastMessageAt));
  const rows: { user: PublicUser; unread: number; at: number | null }[] = [...conversations]
    .sort((a, b) => latest(b) - latest(a))
    .map((conversation) => ({
      user: conversation.user,
      unread: conversation.unread,
      at: latest(conversation),
    }));
  if (open !== null && !conversations.some(({ user }) => user.id === open.id)) {
    rows.unshift({ user: open, unread: 0, at: null });
  }
  const shown = rows.filter(({ user }) => matches(user.displayName, query));
  const online = friends.filter((user) => matches(user.displayName, query));

  return (
    <div className="flex flex-col gap-5.5">
      <label className="flex h-11.5 items-center gap-2.5 rounded-[14px] bg-fill-2 px-3.5 transition-shadow focus-within:shadow-[inset_0_0_0_1px_var(--accent),0_0_0_4px_var(--accent-soft)]">
        <Icon name="search" className="size-[18px] shrink-0 text-ink/60" strokeWidth={2} />
        <span className="sr-only">{t('findFriend')}</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('findFriend')}
          className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink/55"
        />
      </label>

      {/* Hidden while nobody in it is online: each friend leaves it as they go. */}
      <section
        aria-labelledby="online-now"
        className="flex flex-col gap-3 [&:not(:has(li))]:hidden"
      >
        <h2 id="online-now" className={EYEBROW}>
          {t('onlineNow')}
        </h2>
        <ul className="flex flex-wrap gap-3.5">
          {online.map((user) => (
            <OnlineFriend key={user.id} user={user} open={user.id === open?.id} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="conversations" className="flex flex-col gap-2">
        <h2 id="conversations" className={EYEBROW}>
          {t('conversations')}
        </h2>
        {rows.length === 0 ? (
          <p className="text-sm text-ink/70">
            {t.rich('noConversations', {
              friends: (chunks) => (
                <Link
                  href="/friends"
                  className="font-medium text-accent underline-offset-4 hover:underline"
                >
                  {chunks}
                </Link>
              ),
            })}
          </p>
        ) : (
          <nav aria-label={t('conversations')}>
            <ul className="flex flex-col gap-1">
              {shown.map(({ user, unread, at }) => (
                <ConversationRow
                  key={user.id}
                  user={user}
                  unread={unread}
                  at={at}
                  online={friendsOnline.get(user.id)}
                  open={user.id === open?.id}
                  timeZone={timeZone}
                />
              ))}
            </ul>
            {shown.length === 0 ? <p className="text-sm text-ink/70">{t('noMatch')}</p> : null}
          </nav>
        )}
      </section>
    </div>
  );
}

/** How many messages wait, beside the title: nothing until the socket has said. */
export function UnreadSummary() {
  const t = useTranslations('MessagesPage');
  const total = useUnreadTotal();

  if (total === undefined) return null;
  return (
    <span className="text-[13px] text-ink/60 tabular-nums">
      {total === 0 ? t('caughtUp') : t('unreadTotal', { count: total })}
    </span>
  );
}

/** A friend online now, as their avatar: it opens their thread. Gone while they are offline. */
function OnlineFriend({ user, open }: { user: Friend; open: boolean }) {
  const t = useTranslations('MessagesPage');
  const live = useFriendOnline(user.id, user.online);

  if (!live) return null;
  return (
    <li>
      {/* No prefetch: a row of people would cost a render each against the rate limit. */}
      <Link
        href={`/chat?with=${user.id}`}
        prefetch={false}
        aria-label={t('messageFriend', { name: user.displayName })}
        className="group/friend flex w-14 flex-col items-center gap-1.5 rounded-row text-[12.5px] text-ink/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <span
          className={`relative rounded-full transition-shadow ${open ? 'shadow-[0_0_0_3px_var(--accent)]' : 'group-hover/friend:shadow-[0_0_0_3px_var(--fill-3)]'}`}
        >
          <Avatar src={user.avatarUrl} name={user.displayName} size={52} />
          <span
            aria-hidden
            className="absolute right-0 bottom-0 size-3.5 rounded-full bg-success ring-3 ring-canvas"
          />
        </span>
        <span className="w-full truncate text-center">{user.displayName}</span>
      </Link>
    </li>
  );
}

function ConversationRow({
  user,
  unread,
  at,
  online,
  open,
  timeZone,
}: {
  user: PublicUser;
  /** The server's count at render. */
  unread: number;
  /** When its last message came, if it has one. */
  at: number | null;
  online: boolean | undefined;
  open: boolean;
  timeZone: string;
}) {
  const t = useTranslations('MessagesPage');
  const count = useUnread(user.id, unread);

  return (
    <li>
      {/* No prefetch: a list of people would cost a render each against the rate limit. */}
      <Link
        href={`/chat?with=${user.id}`}
        prefetch={false}
        aria-current={open ? 'page' : undefined}
        className="flex min-h-16 items-center gap-3 rounded-[16px] px-3 py-2.5 transition-colors hover:bg-fill-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent aria-[current=page]:bg-fill-2"
      >
        <AvatarWithDot user={user} online={online} size={44} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={`truncate text-[15px] ${count > 0 ? 'font-bold' : 'font-semibold'}`}>
            {user.displayName}
          </span>
          {online === undefined ? null : <FriendStatus user={user} online={online} />}
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1.5">
          {at === null ? null : <LastTime at={at} timeZone={timeZone} />}
          {count > 0 ? (
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11.5px] font-bold text-on-accent tabular-nums">
              <span aria-hidden>{badgeText(count)}</span>
              <span className="sr-only">{t('unread', { count })}</span>
            </span>
          ) : null}
        </span>
      </Link>
    </li>
  );
}

/** Online or Offline, in words, live: the dot says it in colour. */
export function FriendStatus({
  user,
  online,
  className = 'text-[13px]',
}: {
  user: PublicUser;
  online: boolean;
  className?: string;
}) {
  const t = useTranslations('FriendsPage');
  const live = useFriendOnline(user.id, online);

  return (
    <span
      aria-hidden
      className={`truncate ${live ? 'text-[color-mix(in_oklab,var(--success)_70%,var(--ink))]' : 'text-ink/60'} ${className}`}
    >
      {t(live ? 'online' : 'offline')}
    </span>
  );
}

/** The time of a row's last message today, its date before. */
function LastTime({ at, timeZone }: { at: number; timeZone: string }) {
  const format = useFormatter();
  const date = new Date(at);
  const today = dayIn(date, timeZone) === dayIn(new Date(), timeZone);

  return (
    // The server and the browser may word it a little differently, or disagree on today around midnight.
    <time
      dateTime={date.toISOString()}
      className="text-xs text-ink/55 tabular-nums"
      suppressHydrationWarning
    >
      {format.dateTime(
        date,
        today
          ? { timeStyle: 'short', timeZone: knownZone(timeZone) }
          : { month: 'short', day: 'numeric', timeZone: knownZone(timeZone) },
      )}
    </time>
  );
}
