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

/**
 * Secondary text that still reads at 4.5:1 on a card in both palettes: the
 * Verso ink at 70 %. ink-2 is kept for what is decoration only.
 */
export const MUTED = 'text-ink/70';
