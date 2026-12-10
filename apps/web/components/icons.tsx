import type { LessonKind } from '@ft/shared';

/**
 * The redesign's icons, drawn on a 24px grid with a round 1.8px stroke, as in
 * the Verso canvas. Decorative everywhere: the text, a label or an aria-label
 * beside each one names what it stands for.
 */
const STROKED = {
  learn: 'M3 10l9-6 9 6-9 6zM7 12.5V17c3 2 7 2 10 0v-4.5',
  lessons: 'M4 6h16M4 12h16M4 18h10',
  messages: 'M4 5h16v11H9l-5 4z',
  friends:
    'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 1 0 0-6M22 21c0-3-2-5-5-5',
  grammar: 'M4 7V5h16v2M9 19h6M12 5v14',
  vocabulary: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11',
  functions: 'M4 5h16v11H9l-5 4z',
  reading: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  passed: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 12.5l2.5 2.5 4.5-5',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  chevronRight: 'M9 6l6 6-6 6',
  chevronDown: 'M6 9l6 6 6-6',
  arrowRight: 'M5 12h14M13 6l6 6-6 6',
  arrowUp: 'M12 19V5M6 11l6-6 6 6',
  close: 'M6 6l12 12M18 6L6 18',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  retry: 'M19 12a7 7 0 1 1-2-4.9M19 4v4h-4',
  check: 'M5 12.5l4.5 4.5L19 7',
  star: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4l-5.3 3 1.2-6-4.5-4.1 6-.7z',
  lock: 'M7.5 10.5h9a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 18v-5a2.5 2.5 0 0 1 2.5-2.5zM8 10.5V8a4 4 0 0 1 8 0v2.5',
  grid: 'M5.5 4h4A1.5 1.5 0 0 1 11 5.5v4A1.5 1.5 0 0 1 9.5 11h-4A1.5 1.5 0 0 1 4 9.5v-4A1.5 1.5 0 0 1 5.5 4zM14.5 4h4A1.5 1.5 0 0 1 20 5.5v4a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 13 9.5v-4A1.5 1.5 0 0 1 14.5 4zM5.5 13h4a1.5 1.5 0 0 1 1.5 1.5v4A1.5 1.5 0 0 1 9.5 20h-4A1.5 1.5 0 0 1 4 18.5v-4A1.5 1.5 0 0 1 5.5 13zM14.5 13h4a1.5 1.5 0 0 1 1.5 1.5v4a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5v-4a1.5 1.5 0 0 1 1.5-1.5z',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  bubbles:
    'M14 8.5V6.5A2.5 2.5 0 0 0 11.5 4h-6A2.5 2.5 0 0 0 3 6.5v4A2.5 2.5 0 0 0 5.5 13H6v2.5L8.5 13M12.5 9h6a2.5 2.5 0 0 1 2.5 2.5v4a2.5 2.5 0 0 1-2.5 2.5H18v2.5L15 18h-2.5a2.5 2.5 0 0 1-2.5-2.5v-4A2.5 2.5 0 0 1 12.5 9z',
  send: 'M12 19V5M6 11l6-6 6 6',
} as const;

const FILLED = {
  flame:
    'M12 21c-3.9 0-7-2.8-7-6.5 0-2.6 1.6-4.4 3-5.8.4 1.6 1.3 2.6 2.5 3.1C10.2 8.6 12 5.5 14 3c.6 2.6 2.1 4.3 3.4 6 .9 1.2 1.6 2.6 1.6 4.5 0 4.1-3.1 7.5-7 7.5z',
  play: 'M7 4.5v15l12-7.5z',
  stop: 'M9 7h6a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z',
} as const;

export type IconName = keyof typeof STROKED | keyof typeof FILLED;

export function Icon({
  name,
  className = 'size-5',
  strokeWidth = 1.8,
}: {
  name: IconName;
  className?: string;
  strokeWidth?: number;
}) {
  if (name in FILLED) {
    return (
      <svg aria-hidden viewBox="0 0 24 24" className={className} fill="currentColor">
        <path d={FILLED[name as keyof typeof FILLED]} />
      </svg>
    );
  }
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={STROKED[name as keyof typeof STROKED]} />
    </svg>
  );
}

/**
 * One colour per kind of lesson, from the palette's own roles: grammar the
 * accent, vocabulary success, everyday phrases warning, reading the neutral
 * fill and ink. `tile` is the soft square an icon sits in, `dot` the filter
 * chip's marker, `band` the top of a lesson card.
 */
export const KIND_STYLE: Record<LessonKind, { tile: string; dot: string }> = {
  grammar: { tile: 'bg-accent-soft text-accent', dot: 'bg-accent' },
  vocabulary: { tile: 'bg-success-soft text-success', dot: 'bg-success' },
  functions: { tile: 'bg-warning-soft text-warning', dot: 'bg-warning' },
  reading: { tile: 'bg-fill-2 text-ink', dot: 'bg-ink' },
};

/** The kind's icon in its soft square. `size` is the square's Tailwind size. */
export function KindTile({
  kind,
  className = 'size-10 rounded-row',
  iconClassName = 'size-[22px]',
}: {
  kind: LessonKind;
  className?: string;
  iconClassName?: string;
}) {
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center ${KIND_STYLE[kind].tile} ${className}`}
    >
      <Icon name={kind} className={iconClassName} />
    </span>
  );
}

/** The all lessons page's drawing of each kind, on the same grid and stroke. */
const KIND_PATHS: Record<LessonKind, string[]> = {
  grammar: [
    'M6 6.5h3.2a2.3 2.3 0 1 1 4.6 0H17a1 1 0 0 1 1 1v3.2a2.3 2.3 0 1 0 0 4.6V19a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7.5a1 1 0 0 1 1-1z',
  ],
  vocabulary: [
    'M6.2 8h7.6A2.2 2.2 0 0 1 16 10.2v7.6a2.2 2.2 0 0 1-2.2 2.2H6.2A2.2 2.2 0 0 1 4 17.8v-7.6A2.2 2.2 0 0 1 6.2 8z',
    'M8 8V6.2A2.2 2.2 0 0 1 10.2 4h7.6A2.2 2.2 0 0 1 20 6.2v7.6a2.2 2.2 0 0 1-2.2 2.2H16',
    'M7.5 12.5h5M7.5 15.8h3',
  ],
  functions: [
    'M14 8.5V6.5A2.5 2.5 0 0 0 11.5 4h-6A2.5 2.5 0 0 0 3 6.5v4A2.5 2.5 0 0 0 5.5 13H6v2.5L8.5 13',
    'M12.5 9h6A2.5 2.5 0 0 1 21 11.5v4a2.5 2.5 0 0 1-2.5 2.5H18v2.5L15 18h-2.5a2.5 2.5 0 0 1-2.5-2.5v-4A2.5 2.5 0 0 1 12.5 9z',
  ],
  reading: [
    'M12 7C10 5.4 7 5 4 5.5V18c3-.5 6-.1 8 1.5 2-1.6 5-2 8-1.5V5.5C17 5 14 5.4 12 7z',
    'M12 7v12.5',
  ],
};

/** A kind of lesson as a drawing in currentColor. Decorative: its name is always beside it. */
export function KindIcon({ kind, className = 'size-5' }: { kind: LessonKind; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {KIND_PATHS[kind].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/**
 * Secondary text that still reads at 4.5:1 on a card in both palettes: the
 * Verso ink at 70 %. ink-2 is kept for what is decoration only.
 */
export const MUTED = 'text-ink/70';
