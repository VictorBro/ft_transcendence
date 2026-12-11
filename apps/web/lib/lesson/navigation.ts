import type { LessonOutline } from '@/components/lesson/types';

export const SECTION_COLORS = ['#a5b4fc', '#67e8f9', '#f9a8d4', '#fcd34d', '#86efac'];

/** The outline already numbers teaching points; several practice pages can belong to one. */
export function lessonPoints(outline: LessonOutline) {
  const points = outline.sections.flatMap((section, sectionIndex) =>
    section.points.map((point) => ({
      ...point,
      color: SECTION_COLORS[sectionIndex % SECTION_COLORS.length]!,
      pages: [] as number[],
    })),
  );
  let pointIndex = -1;
  outline.pages.forEach((page, index) => {
    if (page.role !== 'presentation' && page.role !== 'practice') return;
    const previous = outline.pages[index - 1];
    if (
      page.role === 'presentation' ||
      previous?.role !== 'practice' ||
      JSON.stringify(previous.step) !== JSON.stringify(page.step)
    ) {
      pointIndex += 1;
    }
    points[pointIndex]?.pages.push(index);
  });
  return points;
}

/**
 * The outline's sections as stretches of pages, for the player's progress
 * bar: each section holds the pages of its points, in order, and the last
 * one (the exam, which has no points) every page after them: the questions,
 * the exam's start and its pages. A page that no point claims joins the
 * section before it, so every page falls in exactly one.
 */
export function lessonSegments(outline: LessonOutline) {
  const points = lessonPoints(outline);
  let next = 0;
  const segments = outline.sections.map((section, n) => {
    const own = points.slice(next, next + section.points.length);
    next += section.points.length;
    return {
      letter: String.fromCharCode(65 + n),
      title: section.title,
      exam: section.points.length === 0,
      pages: own.flatMap((point) => point.pages),
    };
  });
  const owner = new Map<number, number>();
  segments.forEach((segment, n) => segment.pages.forEach((page) => owner.set(page, n)));
  let last = 0;
  outline.pages.forEach((page, index) => {
    const known = owner.get(index);
    if (known !== undefined) {
      last = known;
      return;
    }
    // Past the points: the exam section when there is one, else the section before.
    const examAt = segments.findIndex((segment) => segment.exam);
    const into =
      page.role !== 'presentation' && page.role !== 'practice' && examAt !== -1 ? examAt : last;
    segments[into]?.pages.push(index);
    last = into;
  });
  for (const segment of segments) segment.pages.sort((a, b) => a - b);
  return segments.filter((segment) => segment.pages.length > 0);
}
