import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { UserIdInputSchema } from '@ft/shared';

import { Link } from '@/i18n/navigation';
import { Icon } from '@/components/common/icons';
import { RefreshOn } from '@/components/realtime/refresh-on';
import { loadMessagePage, requireConversations } from '@/lib/chat/conversations';
import { FRIEND_EVENTS, requireFriends } from '@/lib/social/friends';
import { requireUser } from '@/lib/auth/session';
import { ChatThread } from './chat-thread';
import { ConversationList, UnreadSummary } from './conversation-list';

// One key feeds this title, the heading and the link in the account menu.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('MessagesPage');

  return { title: t('title') };
}

// Renders one specific person's conversations, so it must never be prerendered or cached.
export const dynamic = 'force-dynamic';

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ with?: string | string[] }>;
}) {
  const [me, conversations, lists] = await Promise.all([
    requireUser(),
    requireConversations(),
    requireFriends(),
  ]);

  // A hand-edited ?with= is ignored rather than an error, as on /friends: the
  // list alone.
  const parsed = UserIdInputSchema.safeParse((await searchParams).with);
  const withId = parsed.success ? parsed.data : null;
  // Someone you may write to, or share a conversation with: nobody else has a thread here.
  const friend = lists.friends.find((user) => user.id === withId);
  const other = friend ?? conversations.find(({ user }) => user.id === withId)?.user;
  const page = other === undefined ? null : await loadMessagePage(other.id);

  const t = await getTranslations('MessagesPage');
  const threadOpen = other !== undefined;

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      {/* A phone shows the list or the thread, never both. */}
      {threadOpen ? (
        <Link
          href="/chat"
          className="inline-flex min-h-11 items-center gap-1 self-start text-sm font-medium text-accent hover:text-accent-press lg:hidden"
        >
          <Icon name="arrowRight" className="size-4 rotate-180" strokeWidth={2} />
          {t('allMessages')}
        </Link>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col gap-6 lg:flex-row">
        {/* relative: a scrolling pane, see Shell. */}
        <div
          className={`relative flex flex-col gap-5.5 lg:w-[21.25rem] lg:shrink-0 lg:overflow-y-auto lg:scrollbar-none ${threadOpen ? 'max-lg:contents' : ''}`}
        >
          {/* With a thread open on a phone, only for a screen reader: the page keeps its title. */}
          <div
            className={`flex items-baseline justify-between gap-4 ${threadOpen ? 'max-lg:sr-only' : ''}`}
          >
            <h1 className="text-[34px] leading-[1.1] font-extrabold tracking-[-0.03em] sm:text-[40px]">
              {t('title')}
            </h1>
            <UnreadSummary />
          </div>
          <div className={threadOpen ? 'max-lg:hidden' : ''}>
            <ConversationList
              conversations={conversations}
              friends={lists.friends}
              open={other ?? null}
              timeZone={me.timeZone}
            />
          </div>
        </div>

        {other === undefined || page === null ? (
          <section
            aria-labelledby="chat-empty"
            className="flex flex-1 flex-col items-center justify-center gap-4.5 rounded-window bg-surface p-10 text-center max-lg:hidden"
          >
            <span
              aria-hidden
              className="grid size-22 place-items-center rounded-[26px] bg-accent-soft text-accent-ink"
            >
              <Icon name="bubbles" className="size-11" strokeWidth={1.6} />
            </span>
            <h2 id="chat-empty" className="text-[22px] font-bold">
              {t('emptyTitle')}
            </h2>
            <p className="max-w-[23.75rem] text-[15px] leading-normal text-ink/70">
              {t('emptyText')}
            </p>
            <Link
              href="/friends"
              className="inline-flex min-h-11 items-center rounded-row bg-ink px-4.5 text-sm font-bold text-bg transition-opacity hover:opacity-90"
            >
              {t('findFriends')}
            </Link>
          </section>
        ) : (
          // Keyed, so another conversation starts afresh while a refresh keeps this one.
          <ChatThread
            key={other.id}
            user={other}
            online={friend?.online}
            page={page}
            me={me.id}
            timeZone={me.timeZone}
          />
        )}
      </div>

      {/* A friendship that starts or ends changes who may write, and the dots. */}
      <RefreshOn events={FRIEND_EVENTS} />
    </div>
  );
}
