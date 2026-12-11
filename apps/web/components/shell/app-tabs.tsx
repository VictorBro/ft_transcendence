'use client';

import { useTranslations } from 'next-intl';

import { Link, usePathname } from '@/i18n/navigation';
import { learnPathLang } from '@/lib/courses/path';
import { Icon, type IconName } from '../common/icons';
import { FriendPendingBadge, UnreadTotalBadge } from '../menu/unread-badge';

type Tab = 'learn' | 'lessons' | 'messages' | 'friends';

const TABS: readonly { id: Tab; icon: IconName }[] = [
  { id: 'learn', icon: 'learn' },
  { id: 'lessons', icon: 'lessons' },
  { id: 'messages', icon: 'messages' },
  { id: 'friends', icon: 'friends' },
];

/** Which tab the page belongs to, from its path without the locale. */
function activeTab(pathname: string): Tab | null {
  if (/^\/learn\/[a-z]{2}\/lessons(?:\/|$)/.test(pathname) || pathname === '/learn/lessons') {
    return 'lessons';
  }
  if (pathname.startsWith('/learn')) return 'learn';
  if (pathname.startsWith('/chat')) return 'messages';
  if (pathname.startsWith('/friends') || pathname.startsWith('/users/')) return 'friends';
  return null;
}

/**
 * The app's four places. The same links twice: from `lg` a glass pill of
 * icon tabs in the header, below it a floating bar at the bottom of the
 * screen, above the home indicator. Each is a real link with its name in text,
 * the current one marked with aria-current.
 *
 * Lessons opens the course in the URL, or /learn/lessons, which sends the
 * learner to the course they last opened.
 */
export function AppTabs({
  variant,
  requests,
}: {
  variant: 'top' | 'bottom';
  /** Friend requests waiting, as the server rendered them. */
  requests: number | undefined;
}) {
  const t = useTranslations('AppTabs');
  const pathname = usePathname();
  const current = activeTab(pathname);
  const lang = learnPathLang(pathname);
  const href: Record<Tab, string> = {
    learn: lang === null ? '/learn' : `/learn/${lang}`,
    lessons: lang === null ? '/learn/lessons' : `/learn/${lang}/lessons`,
    messages: '/chat',
    friends: '/friends',
  };
  const badge = (tab: Tab) =>
    tab === 'messages' ? (
      <UnreadTotalBadge />
    ) : tab === 'friends' ? (
      <FriendPendingBadge rendered={requests} />
    ) : null;

  if (variant === 'top') {
    return (
      <nav
        aria-label={t('label')}
        className="flex items-center gap-1 rounded-full bg-fill-2 p-1 max-lg:hidden"
      >
        {TABS.map(({ id, icon }) => (
          <Link
            key={id}
            href={href[id]}
            aria-current={current === id ? 'page' : undefined}
            className="press relative flex h-control-md items-center gap-1.5 rounded-full px-3.5 text-sm font-medium text-ink/70 transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-[current=page]:bg-surface aria-[current=page]:text-ink aria-[current=page]:shadow-raised"
          >
            <Icon name={icon} className="size-[18px]" />
            {t(id)}
            <span className="absolute -top-1.5 -right-1.5 flex">{badge(id)}</span>
          </Link>
        ))}
      </nav>
    );
  }

  return (
    <nav
      aria-label={t('label')}
      data-tabbar
      className="glass-strong fixed right-[calc(12px+var(--sar))] bottom-[calc(10px+var(--sab))] left-[calc(12px+var(--sal))] z-40 flex h-16 items-center justify-around rounded-window px-1 lg:hidden"
    >
      {TABS.map(({ id, icon }) => (
        <Link
          key={id}
          href={href[id]}
          aria-current={current === id ? 'page' : undefined}
          className="relative flex min-h-11 min-w-16 flex-col items-center justify-center gap-0.5 rounded-row text-[11px] font-medium text-ink/70 focus-visible:outline-2 focus-visible:outline-accent aria-[current=page]:font-semibold aria-[current=page]:text-accent"
        >
          <Icon name={icon} className="size-[22px]" strokeWidth={1.9} />
          {t(id)}
          <span className="absolute top-0 right-2 flex">{badge(id)}</span>
        </Link>
      ))}
    </nav>
  );
}
