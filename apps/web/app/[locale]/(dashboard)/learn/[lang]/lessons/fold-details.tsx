'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Where the folds are menus over the page rather than folds in the phone's sheet. */
const MENU = '(min-width: 64rem)';
const isMenu = () => typeof window !== 'undefined' && window.matchMedia(MENU).matches;

/**
 * A fold the learner opens and closes: from lg a menu under its button, in
 * the phone's sheet a fold in the list.
 *
 * It renders closed, then a fold in the sheet opens on mount while one of its
 * boxes is checked, so the learner sees them. A menu never opens by itself:
 * it would cover the list on every page load. Unticking the last box renders
 * `checked` as false; neither closes under the pointer. A box checked from
 * elsewhere (Back, a link) opens a fold in the sheet, not a menu.
 *
 * A menu closes on a click outside it and on Escape, which gives the focus
 * back to its button; a click inside, on its boxes, leaves it open.
 */
export function FoldDetails({
  checked,
  className,
  children,
}: {
  checked: boolean;
  className: string;
  children: ReactNode;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  // Adjusted while rendering, not in an effect: React's way to follow a prop.
  // Only after hydration does `checked` change, so the window is there to ask.
  const [wasChecked, setWasChecked] = useState(checked);
  if (checked !== wasChecked) {
    setWasChecked(checked);
    if (checked && !isMenu()) setOpen(true);
  }

  // Once, on mount: the sheet's fold opens on its checked boxes.
  useEffect(() => {
    if (checked && !isMenu()) setOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open || !isMenu()) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!details.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      details.current?.querySelector('summary')?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <details
      ref={details}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className={className}
    >
      {children}
    </details>
  );
}
