/** The room left between a revealed line and the action bar above it. */
export const REVEAL_GAP = 12;

/**
 * How far the player's scroller must move so a line just revealed sits whole
 * right above the sticky action bar. The bar covers the scroller's bottom,
 * so the browser's own scrollIntoView would leave the line under it. The
 * learner may have scrolled up to reread: the newest line is brought back
 * all the same. A line already in full view stays put (0), and one taller
 * than the room between the scroller's top and the bar shows its start.
 */
export function revealDelta(
  line: { top: number; bottom: number },
  view: { top: number; bottom: number },
  gap = REVEAL_GAP,
): number {
  const floor = view.bottom - gap;
  const ceiling = view.top + gap;
  if (line.bottom - line.top > floor - ceiling) return line.top - ceiling;
  return Math.max(0, line.bottom - floor);
}

/**
 * Scrolls the player so `line` sits right above its action bar, smoothly
 * unless the learner asked for less motion. Nothing moves when it is there.
 */
export function revealAboveFooter(line: Element) {
  const scroller = line.closest('[data-scroll-root]');
  if (!scroller) return;
  const footer = line.closest('.lesson-view')?.querySelector('.lesson-task-footer');
  const box = scroller.getBoundingClientRect();
  const bottom = footer ? Math.min(box.bottom, footer.getBoundingClientRect().top) : box.bottom;
  const delta = revealDelta(line.getBoundingClientRect(), { top: box.top, bottom });
  if (Math.abs(delta) < 1) return;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  scroller.scrollBy({ top: delta, behavior: still ? 'auto' : 'smooth' });
}
