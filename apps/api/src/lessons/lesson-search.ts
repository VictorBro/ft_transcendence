import {
  foldText,
  Language,
  LESSON_KINDS,
  LessonCard,
  LessonCounts,
  LessonQuery,
  LESSON_ROW_STATUSES,
  LESSONS_PAGE_SIZE,
  LessonRowStatus,
  rowStatus,
  THEMES,
  TOPICS,
} from '@ft/shared';

/**
 * What the search sends back:
 *   items → the lessons on the page asked for
 *   total → how many lessons matched, on all pages together
 *   page  → the page number really shown (see searchLessons)
 */
export type LessonSearchResult = { items: LessonCard[]; total: number; page: number };

/** A function that tells which of two lessons comes first. See "How sorting works" below. */
type Compare = (a: LessonCard, b: LessonCard) => number;

// ============================================================================
//  UTILS
// ============================================================================

/**
 * Splits the search into normalized words (lowercase, no accents) and removes the empty words.
 * "Coeur  testeur" → ["coeur", "testeur"].
 */
function typedWords(q: string): string[] {
  return foldText(q)
    .split(/\s+/)
    .filter((word) => word !== '');
}

/**
 * German only. It removes the "e" of "ae/oe/ue" so that "maedchen" finds "Mädchen" (normalized to
 * "madchen"). It is not used in French, where "coeur" would become "cour".
 */
export function bareVowels(text: string): string {
  return text.replace(/([aou])e/g, '$1');
}

/**
 * Each typed word must be in the title or in the summary, in any order. A piece of a word is
 * enough, and accents and capitals are ignored. In German, it also tries `bareVowels`. If nothing
 * is typed, everything passes.
 */
function matchesText(card: LessonCard, words: string[], lang: Language): boolean {
  // The user typed nothing: every lesson matches.
  if (words.length === 0) return true;

  const haystacks = [foldText(card.title), foldText(card.summary)];
  return words.every((word) => {
    const bareWord = bareVowels(word);
    return haystacks.some(
      (haystack) =>
        haystack.includes(word) ||
        (lang === 'de' && (haystack.includes(bareWord) || bareVowels(haystack).includes(bareWord))),
    );
  });
}

/**
 * Does the card pass status, kind and topic/theme? Empty filter = everything passes. Otherwise, one
 * of the checked values is enough (OR). Between the filters, it is an AND. Topic and theme are one
 * single filter (OR between them).
 */
function matchesFilters(card: LessonCard, query: LessonQuery): boolean {
  // The 2 rules above, written once. <T> lets it work for statuses and kinds alike.
  const anyOf = <T>(values: T[], value: T) => values.length === 0 || values.includes(value);
  return (
    anyOf(query.status, rowStatus(card)) &&
    anyOf(query.kind, card.kind) &&
    // Topic and theme are ONE filter, an OR between the two lists (#223):
    // grammar lessons have a topic and no theme, the others a theme and no
    // topic, so with an AND between them, Pronouns + Travel would always
    // give 0. Pronouns + Travel keeps the grammar lessons on pronouns and
    // the lessons on travel. Both lists empty → every lesson passes.
    (query.topic.length + query.theme.length === 0 ||
      (card.topic !== null && query.topic.includes(card.topic)) ||
      (card.theme !== null && query.theme.includes(card.theme)))
  );
}

/*
 * How sorting works. `.sort(compare)` takes two lessons, a and b, gives
 * them to compare(a, b), and looks at the answer:
 *   below 0 → a goes first
 *   above 0 → b goes first
 *   0       → a tie: they are equal for this rule, the next rule decides
 *
 * Trick for numbers: a - b gives the smallest first.
 *   a = 3, b = 5 → 3 - 5 = -2, below 0, so 3 goes first.
 * And b - a, or -1 * (a - b), gives the biggest first.
 */

/** The order of the statuses when grouping: failed, todo, done, then soon. */
const STATUS_ORDER: Record<LessonRowStatus, number> = { failed: 0, todo: 1, done: 2, soon: 3 };

/**
 * Puts the lessons not written yet (`ready: false`) after all the others.
 */
const soonLast: Compare = (a, b) => Number(!a.ready) - Number(!b.ready);

/**
 * Give the day, the score or the finish date of the card, or `null` if the lesson is not ready. So
 * we sort on what the row really shows.
 */
const groupDay = (card: LessonCard) => (card.ready ? card.day : null);
const shownScore = (card: LessonCard) => (card.ready ? card.score : null);
const shownFinishedAt = (card: LessonCard) => (card.ready ? card.finishedAt : null);

/**
 * Compares two values that can be `null` and always puts `null` (never started) at the end, in both
 * sort directions. The direction is flipped only inside the comparison, so the `null`s never come
 * back to the top.
 */
function nullsLast<T>(a: T | null, b: T | null, compare: (a: T, b: T) => number): number {
  if (a === null || b === null) {
    return a === b ? 0 : a === null ? 1 : -1;
  }
  return compare(a, b);
}

/**
 * Smallest to biggest, for numbers and for text. Dates like "2026-10-12" sort correctly as text.
 */
function ascending(a: number | string, b: number | string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * One grouping rule per choice. `none` = no groups. `status` = failed, todo, done, soon. `day` =
 * the newest day first. `kind` = the order of `LESSON_KINDS`. The order of the groups does not
 * change with `dir`.
 */
const GROUPS: Record<LessonQuery['group'], Compare> = {
  none: () => 0,
  status: (a, b) => STATUS_ORDER[rowStatus(a)] - STATUS_ORDER[rowStatus(b)],
  // y before x, to flip it: the newest day first.
  day: (a, b) => soonLast(a, b) || nullsLast(groupDay(a), groupDay(b), (x, y) => ascending(y, x)),
  kind: (a, b) => LESSON_KINDS.indexOf(a.kind) - LESSON_KINDS.indexOf(b.kind),
};

/**
 * Builds the sort function from 3 rules joined with `||`. First the group, then the chosen sort
 * (position, score or finishedAt, multiplied by the direction), then the position when there is a
 * tie.
 */
function compareFor(query: LessonQuery): Compare {
  const sign = query.dir === 'asc' ? 1 : -1;
  const sorts: Record<LessonQuery['sort'], Compare> = {
    position: (a, b) => sign * (a.position - b.position),
    score: (a, b) => nullsLast(shownScore(a), shownScore(b), (x, y) => sign * (x - y)),
    finishedAt: (a, b) =>
      nullsLast(shownFinishedAt(a), shownFinishedAt(b), (x, y) => sign * ascending(x, y)),
  };
  const group = GROUPS[query.group];
  const sort = sorts[query.sort];
  return (a, b) => group(a, b) || sort(a, b) || a.position - b.position;
}

// ============================================================================
//  SEARCH ENGINE
// ============================================================================

/**
 * The number shown next to each box. We act as if this box were the only one checked in its block,
 * without touching the rest. It reuses `matchesFilters` and `matchesText`, so it always agrees with
 * the list. A box at 0 is greyed out.
 */
export function filterCounts(
  cards: LessonCard[],
  query: LessonQuery,
  lang: Language,
): LessonCounts {
  const words = typedWords(query.q);
  const found = cards.filter((card) => matchesText(card, words, lang));
  const each = <T extends string>(values: readonly T[], only: (value: T) => Partial<LessonQuery>) =>
    Object.fromEntries(
      values.map((value) => [
        value,
        found.filter((card) => matchesFilters(card, { ...query, ...only(value) })).length,
      ]),
    ) as Record<T, number>;

  return {
    status: each(LESSON_ROW_STATUSES, (value) => ({ status: [value] })),
    kind: each(LESSON_KINDS, (value) => ({ kind: [value] })),
    topic: each(TOPICS, (value) => ({ topic: [value], theme: [] })),
    theme: each(THEMES, (value) => ({ topic: [], theme: [value] })),
  };
}

/**
 * The search of the all lessons page, in 3 steps. It keeps the cards that pass the filters and the
 * text, sorts them, then cuts one page of 20. A page past the end gives the last page. It returns
 * `items`, `total` and `page`.
 */
export function searchLessons(
  cards: LessonCard[],
  query: LessonQuery,
  lang: Language,
): LessonSearchResult {
  // Step 1 and 2: keep, then sort.
  const words = typedWords(query.q);
  const matches = cards
    .filter((card) => matchesFilters(card, query) && matchesText(card, words, lang))
    .sort(compareFor(query));

  // Step 3: cut. 45 lessons / 20 = 2.25, rounded up to 3 pages.
  // Math.max(1, ...) because 0 lessons still make 1 (empty) page.
  const lastPage = Math.max(1, Math.ceil(matches.length / LESSONS_PAGE_SIZE));
  const page = Math.min(query.page, lastPage);
  // Pages start at 1, but lists start at 0: page 1 starts at 0, page 2 at 20.
  const start = (page - 1) * LESSONS_PAGE_SIZE;

  return { items: matches.slice(start, start + LESSONS_PAGE_SIZE), total: matches.length, page };
}
