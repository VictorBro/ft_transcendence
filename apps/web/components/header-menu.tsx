'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { usePathname } from '@/i18n/navigation';
import { Avatar } from './avatar';
import { useScrollLock } from './scroll-lock';
import { MenuBadge } from './unread-badge';

/**
 * The signed-in header's switchers and links, folded behind the avatar so the
 * header stays the wordmark, the tabs and that button on every screen. Open, the panel lies
 * over the page under the header, right-aligned with the button, and a dark
 * backdrop covers the page behind it.
 *
 * Shell's header row is `relative z-50`: the panel is placed against it, and
 * the backdrop, at -z-10 inside that stacking context, dims the page while the
 * wordmark and this button stay lit above it.
 *
 * Closed, the panel is `invisible` rather than display:none. SessionNav renders
 * the fixed "Reconnecting…" pill inside it, which opts back in with `visible`.
 * For the same reason the panel takes no transform or filter: either would make
 * it the containing block of that fixed pill.
 */
export function HeaderMenu({
  children,
  user,
  requests,
}: {
  children: ReactNode;
  /** Who is signed in, for the avatar the button shows. */
  user: { avatarUrl: string | null; displayName: string };
  /** Friend requests waiting, as the server rendered them. */
  requests: number | undefined;
}) {
  const t = useTranslations('SessionNav');
  const pathname = usePathname();
  const panelId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // Open for the page it was opened on: following a link closes it, since the
  // header stays mounted across a navigation.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  useScrollLock(open);

  // A click anywhere else, the backdrop included, closes it.
  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (!button.current?.contains(target) && !panel.current?.contains(target)) setOpenOn(null);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape' && open) {
      setOpenOn(null);
      button.current?.focus();
    }
  }

  return (
    <>
      <div
        aria-hidden
        className={`fixed inset-0 -z-10 bg-black/10 transition-opacity duration-200 ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      />

      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpenOn(open ? null : pathname)}
        onKeyDown={onKeyDown}
        className="press relative flex size-control-lg shrink-0 cursor-pointer items-center justify-center rounded-full text-ink shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-expanded:ring-2 aria-expanded:ring-accent"
      >
        {/* The account's face, as an app shows it; the button's name is Menu. */}
        <span className="sr-only">{t('menu')}</span>
        <Avatar src={user.avatarUrl} name={user.displayName} size={40} />
        <span className="absolute -top-1.5 -right-1.5 flex">
          <MenuBadge requests={requests} />
        </span>
      </button>

      <div
        ref={panel}
        id={panelId}
        data-header-menu
        onKeyDown={onKeyDown}
        className={`${open ? '' : 'invisible'} absolute top-full right-4 left-4 mt-2 flex max-h-[calc(100dvh-96px-var(--sat)-var(--sab))] flex-col gap-0.5 overflow-y-auto overscroll-contain rounded-[18px] bg-glass-strong p-1.5 shadow-float backdrop-blur-[22px] backdrop-saturate-[1.8] [@media(max-height:520px)]:max-h-[55dvh] sm:right-6 sm:left-auto sm:w-80`}
      >
        {children}
      </div>
    </>
  );
}
