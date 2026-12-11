import { HeaderMenu } from '../menu/header-menu';
import { LanguageSwitcher } from '../menu/language-switcher';
import { MenuSettings } from '../menu/menu-settings';
import { SessionNav } from './session-nav';
import { friendPending } from '@/lib/social/friends';
import { currentUser } from '@/lib/auth/session';

/**
 * The right of the header, the same in every shell. Passed to Shell as a
 * prop rather than rendered inside it, because SessionNav reads cookies and
 * Shell also serves error.tsx, a client component that cannot.
 *
 * Signed in, it is the avatar, which opens the account menu. A visitor's
 * items fit one row on a phone too, the sign-up button left to the hero there.
 */
export async function HeaderNav() {
  const user = await currentUser();
  const items = (
    <>
      <LanguageSwitcher />
      <SessionNav />
    </>
  );

  if (user === null) {
    return <div className="flex min-w-0 items-center gap-2 sm:gap-4">{items}</div>;
  }
  // Signed in only, so a visitor costs no extra call.
  return (
    <HeaderMenu
      user={{ avatarUrl: user.avatarUrl, displayName: user.displayName }}
      requests={await friendPending()}
    >
      <MenuSettings />
      <SessionNav />
    </HeaderMenu>
  );
}
