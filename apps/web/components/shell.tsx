import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';

/**
 * The frame every page renders in. The route groups differ in four ways
 * and no more: what sits left of the account nav, what the footer is, whether
 * the shell is pinned to the viewport, and the page itself. All four are props,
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

const CONTAINER = 'mx-auto w-full max-w-6xl px-4 sm:px-6';

export interface ShellProps {
  /** Left of the account nav: the wordmark, leading home or into the app. */
  brand: ReactNode;
  /** Right of it. Omitted where there is no session to report. */
  nav?: ReactNode;
  /**
   * Pins the shell to the viewport height instead of letting it grow. Use it
   * for app screens whose panes scroll internally; leave it off for documents
   * that run past the fold and want the footer scrolled to. Only from `lg`:
   * below it the panes stack, and pinning would crush them into a phone screen.
   */
  fill?: boolean;
  footer: ReactNode;
  children: ReactNode;
}

export function Shell({ brand, nav, fill = false, footer, children }: ShellProps) {
  return (
    <div className={`flex min-h-dvh flex-col ${fill ? 'lg:h-dvh' : ''}`}>
      {/* The bar floats in glass, inset from the edges, like the toolbar pill. */}
      <header className="px-2 pt-2 sm:px-4 sm:pt-3">
        <div
          className={`${CONTAINER} glass relative z-50 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-window py-2 sm:px-4`}
        >
          {brand}
          {nav}
        </div>
      </header>

      {/*
        `min-h-0` is what makes `fill` work, from `lg` where the frame is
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
        className={`${CONTAINER} flex-1 ${fill ? 'flex min-h-0 flex-col pt-5 pb-4' : 'py-8 sm:py-12'}`}
      >
        {children}
      </main>

      {footer}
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
    // Below lg the course page's My course button takes its place.
    <Link
      href={href}
      className="flex items-center gap-2 text-lg leading-none font-[650] tracking-[-0.045em] text-ink max-lg:[:root:has([data-course-menu-button])_&]:hidden"
    >
      <VersoMark />
      {t('productName')}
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
