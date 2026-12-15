import type { ReactNode } from 'react';

import { LocaleSync } from '@/components/sync/locale-sync';
import { TimeZoneSync } from '@/components/sync/time-zone-sync';
import { currentUser } from '@/lib/auth/session';

/**
 * The lesson player, full screen: no header, no tab bar, nothing between the
 * learner and the task. The same fixed frame as the Shell, one scroller in
 * it, padded with the safe-area insets so the ✕ clears the notch and the
 * sticky Check button clears the home indicator.
 */
export default async function PlayerLayout({ children }: { children: ReactNode }) {
  // Only reads the session: the page decides what a signed-out visitor gets.
  const user = await currentUser();

  return (
    <>
      {user ? <TimeZoneSync storedTimeZone={user.timeZone} /> : null}
      {user ? <LocaleSync storedLocale={user.locale} /> : null}
      <div data-shell className="fixed inset-0 flex flex-col pr-[var(--sar)] pl-[var(--sal)]">
        <div
          data-scroll-root
          className="relative flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-y-contain"
        >
          <main className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col px-4 pt-[calc(12px+var(--sat))] sm:px-6 sm:pt-[calc(24px+var(--sat))]">
            {children}
          </main>
        </div>
      </div>
    </>
  );
}
