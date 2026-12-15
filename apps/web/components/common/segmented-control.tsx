'use client';

import { useId, type ReactNode } from 'react';

export interface Segment<T extends string> {
  value: T;
  /** The segment's name, read by a screen reader and shown unless `short` is. */
  label: string;
  /** Shown in place of the label where room is short, e.g. FR. */
  short?: string;
  icon?: ReactNode;
  /** The label's language, when it is named in its own. */
  lang?: string;
}

/**
 * A row of mutually exclusive options, the selected one raised on a sunken
 * track. Native radios underneath, visually hidden: arrow keys move the choice,
 * Tab enters and leaves the group, and a screen reader announces "radio, 2 of
 * 3" with no ARIA of ours.
 */
export function SegmentedControl<T extends string>({
  legend,
  showLegend = false,
  segments,
  value,
  onChange,
  size = 'md',
}: {
  legend: ReactNode;
  /** The legend is the group's name; shown above the track, or for screen readers only. */
  showLegend?: boolean;
  segments: readonly Segment<T>[];
  value: T;
  onChange: (value: T) => void;
  /** md is the menu's full-width track, sm the header's compact one. */
  size?: 'sm' | 'md';
}) {
  const name = useId();

  return (
    <fieldset className="min-w-0">
      <legend className={showLegend ? 'mb-2 px-1 text-[13px] font-medium text-ink-2' : 'sr-only'}>
        {legend}
      </legend>
      <div
        className={`grid auto-cols-fr grid-flow-col gap-0.5 rounded-full bg-fill-2 p-[3px] shadow-[inset_0_0_0_0.5px_var(--hairline)] ${size === 'sm' ? 'h-control-md' : 'h-10'}`}
      >
        {segments.map((segment) => (
          <label
            key={segment.value}
            className={`relative flex min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-full font-medium text-ink-2 transition-[color,background-color,box-shadow] duration-150 ease-verso select-none hover:text-ink has-checked:bg-surface has-checked:text-ink has-checked:shadow-[0_0_0_0.5px_var(--ring),0_1px_3px_rgba(0,0,0,0.12)] has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-accent dark:has-checked:bg-fill-3 ${size === 'sm' ? 'px-2 text-xs' : 'px-2 text-[13px]'}`}
          >
            <input
              type="radio"
              name={name}
              value={segment.value}
              checked={segment.value === value}
              onChange={() => onChange(segment.value)}
              className="sr-only"
            />
            {segment.icon}
            {segment.short === undefined ? (
              <span lang={segment.lang} className="truncate">
                {segment.label}
              </span>
            ) : (
              <>
                <span aria-hidden>{segment.short}</span>
                <span lang={segment.lang} className="sr-only">
                  {segment.label}
                </span>
              </>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
