import { AppTabs } from './app-tabs';
import { friendPending } from '@/lib/social/friends';
import { currentUser } from '@/lib/auth/session';

/**
 * The app's tabs, for a signed-in user only: a visitor has none of those
 * places. Server rendered, like SessionNav, so the first paint has them.
 */
export async function SessionTabs({ variant }: { variant: 'top' | 'bottom' }) {
  const user = await currentUser();
  if (user === null) return null;
  // The same call as the menu button's: cache() makes it one per render.
  return <AppTabs variant={variant} requests={await friendPending()} />;
}
