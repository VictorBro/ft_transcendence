import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';

/**
 * The frame every page renders in. The route groups differ in a few ways
 * and no more: what sits left of the account nav, the tabs, what the footer
 * is, whether the page is pinned to the screen, and the page itself. All are props,
 * so the header markup, the gutter and the max width live here once.
 *
 * Deliberately free of data fetching: `nav` is passed in rather than rendering
 * SessionNav directly, which keeps this usable from the error boundary, a
 * client component that cannot read the session.
 *
 * Everything that renders this lives under [locale], which is why Wordmark can
 * use the locale-aware Link. global-error.tsx deliberately does not: it answers
 * when the layout holding the catalogue is what failed, and carries its own
 * markup down to <html>.
 */

/**
 * The one box the header pill and the page share: the pill is drawn edge to
 * edge in it, and the page content starts and ends on the pill's edges.
 */
const CONTAINER = 'mx-auto w-full max-w-[74rem] px-3 sm:px-4';

export interface ShellProps {
  /** Left of the account nav: the wordmark, leading home or into the app. */
  brand: ReactNode;
  /** Right of it. Omitted where there is no session to report. */
  nav?: ReactNode;
  /** The app's tabs in the header, from `lg`. */
  tabs?: ReactNode;
  /** The same tabs as a bar at the bottom of the screen, below `lg`. */
  tabbar?: ReactNode;
  /**
   * Pins the page to the screen's height instead of letting it grow. Use it
   * for app screens whose panes scroll internally; leave it off for documents
   * that run past the fold and want the footer scrolled to. Only from `lg`:
   * below it the panes stack, and pinning would crush them into a phone screen.
   */
  fill?: boolean;
  footer: ReactNode;
  children: ReactNode;
}

/**
 * An app shell, as an installed app on a phone wants it: the frame is fixed to
 * the screen and one box inside it scrolls, never the body. The header floats
 * in glass at the top of that box, so the page scrolls under it; on a phone
 * the tabs float at the bottom, above the home indicator. Every edge keeps
 * clear of the notch, the status bar and the home indicator through the
 * --sat/--sab/--sal/--sar insets (globals.css).
 */
export function Shell({ brand, nav, tabs, tabbar, fill = false, footer, children }: ShellProps) {
  return (
    <div data-shell className="fixed inset-0 flex flex-col pr-[var(--sar)] pl-[var(--sal)]">
      <div
        data-scroll-root
        className={`relative flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-y-contain pb-[var(--sab)] ${
          tabbar ? 'max-lg:pb-[calc(var(--sab)+88px)]' : ''
        } ${fill ? 'lg:overflow-hidden' : ''}`}
      >
        {/* The bar floats in glass, inset from the edges, like the toolbar pill. */}
        {/* Only the pill is painted: the header box around it stays transparent. */}
        {/* Its corners nest: every control at its right end is 40px tall and
            round, 8px in from the edge, so the pill (56px, fully round) curves
            around it at 20 + 8 = 28px. Keep anything new there at 40px: the
            landing hero and --shell-top (globals.css) count on the 56px. */}
        <header
          className={`${CONTAINER} pointer-events-none sticky top-0 z-50 shrink-0 pt-[calc(8px+var(--sat))] sm:pt-[calc(12px+var(--sat))]`}
        >
          <div className="glass-bar pointer-events-auto relative flex items-center justify-between gap-3 rounded-full p-2 pl-4 sm:gap-4 sm:pl-5">
            {brand}
            {tabs}
            {nav}
          </div>
        </header>

        {/*
          `min-h-0` is what makes `fill` work, from `lg` where the page is
          pinned. A flex child defaults to min-height:auto, which refuses to
          shrink below its content, so a tall page pushes the footer off the
          screen and the panes' lg:overflow-y-auto never gets a box to scroll in.
          Setting it here means a page can size itself to the pane with h-full and
          own its own scrolling. `flex flex-col` is for the pages that fill this
          box with a single pane and centre inside it. A pane that scrolls also
          needs `relative`: an sr-only label is absolutely positioned, and with
          no positioned ancestor it escapes the pane and makes the whole page
          scroll, header and footer included.
        */}
        <main
          className={`${CONTAINER} flex-1 ${fill ? 'flex flex-col pt-5 pb-4 lg:min-h-0' : 'py-8 sm:py-12'}`}
        >
          {children}
        </main>

        {footer}
      </div>
      {tabbar}
    </div>
  );
}

/**
 * The wordmark, which doubles as the link home. "Home" differs by shell: the
 * marketing page for a visitor, the app for someone signed in, who otherwise
 * gets thrown out to the landing page with no way back.
 */
export function Wordmark({ href = '/' }: { href?: '/' | '/learn' }) {
  const t = useTranslations('Layout');

  return (
    // On a phone the mark alone, so the course pill and the avatar fit beside it.
    <Link
      href={href}
      className="flex min-h-control-lg items-center gap-2 text-lg leading-none font-[650] tracking-[-0.045em] text-ink"
    >
      <VersoMark />
      <span className="max-sm:sr-only">{t('productName')}</span>
    </Link>
  );
}

/**
 * The Verso symbol from docs-fr/design/assets: two stacked cards, the front one
 * carrying a check. Drawn with the palette's variables so it turns over with
 * the theme. Decorative: the product name beside it is the link's text.
 */
function VersoMark() {
  return (
    <svg aria-hidden viewBox="0 0 64 64" className="size-6 shrink-0">
      <defs>
        <mask id="verso-mark-cut">
          <rect width="64" height="64" fill="#fff" />
          <rect x="1" y="17" width="46" height="46" rx="15" fill="#000" />
        </mask>
      </defs>
      <rect
        x="20"
        y="4"
        width="40"
        height="40"
        rx="12"
        fill="var(--accent)"
        mask="url(#verso-mark-cut)"
      />
      <rect x="4" y="20" width="40" height="40" rx="12" fill="var(--ink)" />
      <path
        d="M15.5 33.5 24 46.5l8.5-13"
        fill="none"
        stroke="var(--bg)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
