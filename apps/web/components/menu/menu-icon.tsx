/**
 * The header menu's icons, each row's on one 32px tile, so every row's title
 * starts at the same x. Decorative: the row's text names it.
 */
const PATHS = {
  course: (
    <>
      <path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z" />
      <path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z" />
    </>
  ),
  language: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </>
  ),
  friends: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  messages: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  signOut: <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />,
  light: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </>
  ),
  dark: <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />,
  system: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none" />
    </>
  ),
  palette: (
    <>
      <path d="M12 22a10 10 0 1 1 10-10c0 2.5-2 4-4.5 4H16a2 2 0 0 0-1.5 3.3c.4.5.5 1 .3 1.6-.3.7-1.4 1.1-2.8 1.1z" />
      <circle cx="7.5" cy="11.5" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="10.5" cy="7.5" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="8" r="1.25" fill="currentColor" stroke="none" />
    </>
  ),
  chevron: <path d="m9 6 6 6-6 6" />,
  check: <path d="M20 6 9 17l-5-5" />,
};

export type MenuIconName = keyof typeof PATHS;

/** The bare glyph, in the current text colour: for a segment or a chevron. */
export function MenuGlyph({
  name,
  className = 'size-[18px]',
}: {
  name: MenuIconName;
  className?: string;
}) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name]}
    </svg>
  );
}

/** A row's icon, on a small rounded tile as a settings list draws it. */
export function MenuIcon({ name, className = '' }: { name: MenuIconName; className?: string }) {
  return (
    <span
      className={`flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-fill-2 text-ink-2 ${className}`}
    >
      <MenuGlyph name={name} />
    </span>
  );
}

/** One row of the header menu: full width, a thumb's height on a phone. */
export const MENU_ROW =
  'flex min-h-12 w-full min-w-0 cursor-pointer items-center gap-3 rounded-row px-2 text-left text-[15px] text-ink transition-colors hover:bg-fill-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent disabled:opacity-60 sm:min-h-11 sm:text-sm';

/** The chevron at a row's end: the row opens a page. */
export function RowChevron() {
  return <MenuGlyph name="chevron" className="ml-auto size-4 text-ink-3" />;
}
