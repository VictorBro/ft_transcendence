import { getLocale, getTranslations } from 'next-intl/server';
import { SUPPORTED_LOCALES, type Locale } from '@ft/shared';

import { Link } from '@/i18n/navigation';
import { friendPending } from '@/lib/social/friends';
import { currentUser } from '@/lib/auth/session';
import { Avatar } from '../common/avatar';
import { ConnectionStatus } from '../realtime/connection-status';
import { LogOutButton } from '../menu/log-out-button';
import { MENU_ROW, MenuIcon } from '../menu/menu-icon';
import { FriendPendingBadge, UnreadTotalBadge } from '../menu/unread-badge';

/**
 * Server component, so the first paint already knows who is signed in. Doing
 * this in the browser would flash the signed-out nav on every page load.
 *
 * It sits in every shell's header and never on an error page or the 404, so it
 * also opens the tab's live connection, which is why only the signed-in branch
 * renders ConnectionStatus.
 */
export async function SessionNav() {
  const user = await currentUser();
  const t = await getTranslations('SessionNav');

  if (user === null) {
    const locale = (await getLocale()) as Locale;
    const all = await Promise.all(
      SUPPORTED_LOCALES.map(async (lang) => ({
        lang,
        t: await getTranslations({ locale: lang, namespace: 'SessionNav' }),
      })),
    );
    const steady = (key: 'signIn' | 'createAccount') => (
      <SteadyLabel
        current={locale}
        labels={all.map(({ lang, t: tl }) => ({ lang, text: tl(key) }))}
      />
    );

    // On a phone the bar holds the mark, the languages and Sign in; creating
    // an account is the hero's first button, and the sign-in page links to it.
    return (
      <nav aria-label={t('accountNav')} className="flex items-center gap-2 text-sm sm:gap-3">
        <Link
          href="/login"
          className="inline-flex h-control-lg items-center px-1.5 font-medium whitespace-nowrap text-ink underline-offset-4 hover:underline"
        >
          {steady('signIn')}
        </Link>
        <Link
          href="/signup"
          className="press inline-flex h-control-lg items-center rounded-full bg-accent px-4 font-medium whitespace-nowrap text-on-accent shadow-filled active:bg-accent-press max-sm:hidden"
        >
          {steady('createAccount')}
        </Link>
      </nav>
    );
  }

  const friends = await getTranslations('FriendsPage');
  const messages = await getTranslations('MessagesPage');
  // The same call as the menu button's: cache() makes it one per render.
  const requests = await friendPending();

  return (
    <>
      <ConnectionStatus />
      <nav
        aria-label={t('accountNav')}
        className="mt-1.5 flex min-w-0 flex-col gap-0.5 border-t-[0.5px] border-ring pt-1.5"
      >
        <Link href="/profile" className={MENU_ROW}>
          <Avatar src={user.avatarUrl} name={user.displayName} size={24} />
          {/* The name, truncated: a display name may be 32 characters with
            nothing to break on, and the row is as wide as the menu. */}
          <span className="truncate">{user.displayName}</span>
        </Link>
        {/* Each count at its row's end, where a menu shows one. */}
        <Link href="/friends" className={MENU_ROW}>
          <MenuIcon name="friends" />
          {friends('title')}
          <span className="ml-auto flex">
            <FriendPendingBadge rendered={requests} />
          </span>
        </Link>
        <Link href="/chat" className={MENU_ROW}>
          <MenuIcon name="messages" />
          {messages('title')}
          <span className="ml-auto flex">
            <UnreadTotalBadge />
          </span>
        </Link>
        <div aria-hidden className="mx-2.5 my-1.5 border-t-[0.5px] border-ring" />
        <LogOutButton />
      </nav>
    </>
  );
}

/**
 * A label as wide as its longest translation: every one is laid in the same
 * grid cell and only the current one shows. Switching the language then
 * changes the words but not the width, so the bar's buttons stay put under
 * the finger instead of sliding with each language's length.
 */
function SteadyLabel({
  current,
  labels,
}: {
  current: Locale;
  labels: { lang: Locale; text: string }[];
}) {
  return (
    <span className="grid justify-items-center">
      {labels.map(({ lang, text }) => (
        <span
          key={lang}
          lang={lang}
          aria-hidden={lang === current ? undefined : true}
          className={`col-start-1 row-start-1 ${lang === current ? '' : 'invisible'}`}
        >
          {text}
        </span>
      ))}
    </span>
  );
}
