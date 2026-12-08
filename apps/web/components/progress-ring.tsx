import type { ReactNode } from 'react';

/**
 * A progress bar drawn as a ring, with what it counts in its middle. It keeps
 * the progressbar role and values, so a screen reader hears the numbers the
 * ring draws; the middle is for the eye only.
 */
export function ProgressRing({
  value,
  max,
  label,
  size,
  stroke,
  color = 'text-accent',
  children,
}: {
  value: number;
  max: number;
  label: string;
  /** Tailwind size classes for the ring, e.g. `size-16`. */
  size: string;
  /** The ring's width, in the 100-unit viewBox. */
  stroke: number;
  color?: string;
  children: ReactNode;
}) {
  const radius = 50 - stroke / 2;
  const circumference = 2 * Math.PI * radius;
  const share = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={`relative shrink-0 ${size}`}
    >
      <svg aria-hidden viewBox="0 0 100 100" className="size-full -rotate-90">
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-fill-2"
        />
        {share > 0 ? (
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${circumference * share} ${circumference}`}
            className={`${color} transition-[stroke-dasharray] duration-500`}
          />
        ) : null}
      </svg>
      <div aria-hidden className="absolute inset-0 flex flex-col items-center justify-center">
        {children}
      </div>
    </div>
  );
}
