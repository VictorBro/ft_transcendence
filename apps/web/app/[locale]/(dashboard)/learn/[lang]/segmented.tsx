'use client';

import { useId } from 'react';

/**
 * A row of choices in a pill, the picked one raised: native radios, so the
 * arrow keys, a screen reader and a form all get the real control. The
 * input covers its whole segment, so a tap anywhere on it is a tap on the
 * radio. Each segment is 44px tall on a phone, 32px from lg where a pointer aims.
 */
export function Segmented<T extends string>({
  label,
  name,
  options,
  value,
  onChange,
  optionLabel,
}: {
  label: string;
  name: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  optionLabel: (value: T) => string;
}) {
  const labelId = useId();

  return (
    <div className="flex flex-col gap-2">
      <span id={labelId} className="text-[13px] font-medium text-ink/70">
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="flex rounded-full bg-fill-2 p-[3px]"
      >
        {options.map((option) => (
          <label
            key={option}
            className="relative flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-full px-2 text-[13px] font-medium whitespace-nowrap text-ink/70 transition-colors hover:text-ink has-checked:bg-surface has-checked:text-ink has-checked:shadow-raised has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-accent lg:min-h-8"
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={option === value}
              onChange={() => onChange(option)}
              className="absolute inset-0 m-0 cursor-pointer appearance-none rounded-full opacity-0"
            />
            {optionLabel(option)}
          </label>
        ))}
      </div>
    </div>
  );
}
