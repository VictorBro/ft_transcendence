'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';

import { usePathname } from '@/i18n/navigation';
import { Avatar } from '../common/avatar';
import { useScrollLock } from './scroll-lock';
import { MenuBadge } from './unread-badge';

/**
 * The signed-in header's switchers and links, folded behind the avatar so the
 * header stays the wordmark, the tabs and that button on every screen.
 *
 * Open, a backdrop dims and blurs the page and the panel rises over it: a
 * sheet floating at the bottom of a phone, in reach of the thumb, and a card
 * under the button from `sm`. Both are portalled to <body>. Under the header
 * they would be fixed to its glass (a backdrop-filter is a containing block),
 * which is also why ConnectionStatus portals its pill.
 *
 * The panel stays mounted once the page is hydrated, `invisible` when closed,
 * so the badges inside keep their live counts. It eases in and out with
 * opacity and a short rise (globals.css, .header-menu-panel), a fade alone
 * when the reader asks for less motion.
 *
 * Out of the header's DOM, the panel would also be out of its tab order: open,
 * it takes the focus and keeps Tab inside, and Escape gives the focus back to
 * the button.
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
  // Where the card hangs from `sm`: under the button, its right edge on the button's.
  const [anchor, setAnchor] = useState({ top: 72, right: 16 });
  const browser = useSyncExternalStore(noSubscription, onClient, onServer);
  useScrollLock(open);

  // A click anywhere else, the backdrop included, closes it; the card follows
  // the button when the window is resized.
  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (!button.current?.contains(target) && !panel.current?.contains(target)) setOpenOn(null);
    }
    function onResize() {
      const next = anchorOf(button.current);
      if (next) setAnchor(next);
    }
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('resize', onResize);
    // After the panel turns visible: focus cannot land on a hidden element.
    const frame = requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }));
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(frame);
    };
  }, [open]);

  function close() {
    setOpenOn(null);
    button.current?.focus();
  }

  function onPanelKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      close();
      return;
    }
    if (event.key !== 'Tab' || panel.current === null) return;
    // Tab and Shift+Tab go round the panel's controls. A radio group is one
    // stop, as the browser tabs it: only its checked radio counts.
    const stops = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      (element) =>
        !(element instanceof HTMLInputElement && element.type === 'radio' && !element.checked),
    );
    if (stops.length === 0) return;
    const first = stops[0]!;
    const last = stops[stops.length - 1]!;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === panel.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  const style = {
    '--menu-top': `${anchor.top}px`,
    '--menu-right': `${anchor.right}px`,
  } as CSSProperties;

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          if (open) {
            setOpenOn(null);
          } else {
            setAnchor(anchorOf(button.current) ?? anchor);
            setOpenOn(pathname);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && open) close();
        }}
        className="press relative flex size-control-lg shrink-0 cursor-pointer items-center justify-center rounded-full text-ink shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-expanded:ring-2 aria-expanded:ring-accent"
      >
        {/* The account's face, as an app shows it; the button's name is Menu. */}
        <span className="sr-only">{t('menu')}</span>
        <Avatar src={user.avatarUrl} name={user.displayName} size={40} />
        <span className="absolute -top-1.5 -right-1.5 flex">
          <MenuBadge requests={requests} />
        </span>
      </button>

      {browser
        ? createPortal(
            <>
              <div aria-hidden data-open={open} className="header-menu-backdrop" />
              <div
                ref={panel}
                id={panelId}
                role="region"
                aria-label={t('menu')}
                tabIndex={-1}
                data-header-menu
                data-open={open}
                onKeyDown={onPanelKeyDown}
                style={style}
                className="header-menu-panel"
              >
                {/* The sheet's grip: drawn, not draggable. */}
                <span
                  aria-hidden
                  className="mx-auto mb-1 block h-1 w-9 rounded-full bg-fill-3 sm:hidden"
                />
                {children}
              </div>
            </>,
            document.body,
          )
        : null}
    </>
  );
}

/** Under the button, 10px down, the card's right edge on the button's. */
function anchorOf(button: HTMLButtonElement | null): { top: number; right: number } | null {
  const rect = button?.getBoundingClientRect();
  return rect ? { top: rect.bottom + 10, right: window.innerWidth - rect.right } : null;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const noSubscription = () => () => {};
const onClient = () => true;
const onServer = () => false;
