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
 * What searchLessons returns:
 *   items → the lessons of the page that is shown
 *   total → how many lessons matched in all, across every page
 *   page  → the page number that is really shown (it can differ from the one
 *           asked for, see searchLessons)
 */
export type LessonSearchResult = { items: LessonCard[]; total: number; page: number };

/**
 * A function that takes two lessons and says which one comes first.
 * "How sorting works" below explains the number it returns.
 */
type Compare = (a: LessonCard, b: LessonCard) => number;

/**
 * The search behind the "all lessons" page. LessonsService.lessons calls it
 * with every card of the user's current level, the query the user sent
 * (filters, text, sort, group, page), and the course language. It works in
 * 3 steps:
 *
 *   1. Keep: drop every lesson that does not match the filters
 *      (status, kind, topic, theme) or the text the user typed.
 *   2. Sort: put the remaining lessons in the order the user chose.
 *   3. Cut: return only one page of LESSONS_PAGE_SIZE lessons.
 *
 * Example with 45 matching lessons and 20 lessons per page:
 *   page 1 → lessons 1 to 20
 *   page 2 → lessons 21 to 40
 *   page 3 → lessons 41 to 45
 *
 * If the user asks for a page that does not exist (say page 99), they get
 * the last page instead of an empty one. When nothing matches, the last
 * page is page 1, so they get page 1 with an empty list.
 */
export function searchLessons(
  cards: LessonCard[],
  query: LessonQuery,
  lang: Language,
): LessonSearchResult {
  // Steps 1 and 2: keep the lessons that match, then sort them.
  const words = typedWords(query.q);
  const matches = cards
    .filter((card) => matchesFilters(card, query) && matchesText(card, words, lang))
    .sort(compareFor(query));

  // Step 3: cut out one page. 45 lessons / 20 = 2.25, rounded up to 3 pages.
  // Math.max(1, ...) because 0 lessons still make 1 page (an empty one).
  // Then a page number past the end is brought back to the last page.
  const lastPage = Math.max(1, Math.ceil(matches.length / LESSONS_PAGE_SIZE));
  const page = Math.min(query.page, lastPage);
  // Pages are counted from 1, but list indexes from 0: page 1 starts at
  // index 0, page 2 at index 20.
  const start = (page - 1) * LESSONS_PAGE_SIZE;

  return { items: matches.slice(start, start + LESSONS_PAGE_SIZE), total: matches.length, page };
}

/**
 * The filter half of step 1 (keep): returns true when the lesson passes every
 * filter of the query. searchLessons and filterCounts both call it.
 * There are 3: status, kind, and topic-or-theme (one filter, see below).
 *
 * Each filter is a list of values the user checked, and it follows 2 rules:
 *   - An empty list means "no filter", so every lesson passes.
 *     Nothing checked in status → every status is fine.
 *   - Otherwise the lesson passes if it has ANY of the values in the list.
 *     status = [done, failed] → a done lesson passes, a failed one too,
 *     but a todo one does not.
 *
 * The status is the row's (rowStatus): a lesson not ready is soon, never
 * todo, so Not started only lists lessons that can be played.
 */
function matchesFilters(card: LessonCard, query: LessonQuery): boolean {
  // The 2 rules above, written once. The generic <T> lets the same helper
  // work for statuses and for kinds.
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

/**
 * The number beside each box: how many lessons the list would have if this
 * box were the only one checked in its block, the text and the other blocks
 * staying as they are (#223). Topic and theme are one block, as in
 * matchesFilters. A box at 0 is greyed out by the page.
 *
 * Example: Grammar is checked in Kind. Vocabulary's number is the lessons
 * with kind = [vocabulary] and the same status, topic, theme and text.
 *
 * It uses the same matchesFilters and matchesText as the list, so a number
 * can never disagree with the list the box gives.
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
 * "Coeur  testeur" → ["coeur", "testeur"]. Split on any run of spaces, and
 * the filter drops the empty word a leading space would leave.
 */
function typedWords(q: string): string[] {
  return foldText(q)
    .split(/\s+/)
    .filter((word) => word !== '');
}

/**
 * Used for German only. People often type "ae", "oe", "ue" when their
 * keyboard has no ä, ö, ü. But foldText turns "Mädchen" into "madchen", so
 * a search for "maedchen" would never find it. bareVowels removes the e
 * after a, o or u, so that both spellings meet:
 *   "maedchen" → "madchen"
 *
 * matchesText uses it in two ways for each typed word:
 * - On the typed word only: "sturmboeen" becomes "sturmboen", which is found
 *   in "Sturmböen" (folded: "sturmboen"). If we also changed the lesson
 *   text, it would become "sturmbon", which does not contain "sturmboen".
 * - On both the word and the lesson text: German also has real "ue", and
 *   one word can hold a real one and a typed one. "steuererklaerung" becomes
 *   "steurerklarung", which is not in "steuererklarung". Changed on both
 *   sides, both become "steurerklarung" and they match.
 *
 * We never use it in French, because there "coeur" would become "cour",
 * which is another word.
 */
export function bareVowels(text: string): string {
  return text.replace(/([aou])e/g, '$1');
}

/**
 * The text half of step 1 (keep): returns true when the lesson contains what
 * the user typed. `words` comes from typedWords, already folded.
 *
 * Think of looking for needles in a haystack. The needles are the words the
 * user typed, and the haystacks are the lesson's title and summary. foldText
 * puts both in lowercase and removes the accents, so "elephant" finds
 * "Éléphant". Part of a word is enough: "boiss" finds "boisson".
 *
 * Every typed word must be found, in any order, each one in the title or in
 * the summary. So "coeur testeur" finds "Le cœur du testeur", but "cour"
 * never finds it.
 *
 * In German, the bareVowels versions are tried too, but only after the plain
 * match, because bareVowels on part of a word can lose a match. "erfeuer" is
 * in "dauerfeuer", but bareVowels turns it into "erfeur", which is in neither
 * "dauerfeuer" nor "daurfeur".
 */
function matchesText(card: LessonCard, words: string[], lang: Language): boolean {
  // The user typed nothing, so every lesson matches.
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

/*
 * How sorting works (step 2). `.sort(compare)` takes two lessons, a and b,
 * passes them to compare(a, b), and looks at the number it gets back:
 *   below 0 → a goes first
 *   above 0 → b goes first
 *   0       → a tie: they are equal for this rule, so the next rule decides
 *
 * A trick for numbers: returning a - b puts the smallest first.
 *   a = 3, b = 5 → 3 - 5 = -2, below 0, so 3 goes first.
 * Returning b - a, or -1 * (a - b), puts the biggest first.
 */

/** The order of the statuses when grouping: failed, todo, done, then soon. */
const STATUS_ORDER: Record<LessonRowStatus, number> = { failed: 0, todo: 1, done: 2, soon: 3 };

/** Lessons not ready go after every ready one: false is 0, true is 1. */
const soonLast: Compare = (a, b) => Number(!a.ready) - Number(!b.ready);

/**
 * What a row shows and sorts on: nothing for a lesson not ready, whatever its
 * result, since its row hides the score and the day.
 */
const groupDay = (card: LessonCard) => (card.ready ? card.day : null);
const shownScore = (card: LessonCard) => (card.ready ? card.score : null);
const shownFinishedAt = (card: LessonCard) => (card.ready ? card.finishedAt : null);

/**
 * Compares two values that can be null, and always puts null at the end.
 *
 * null means the lesson was never started: it has no score, no day and no
 * finish date. Those lessons must always go last, whether the order is
 * small to big or big to small. So we handle null first:
 *   both null → 0  (a tie)
 *   a is null → 1  (a goes after b)
 *   b is null → -1 (b goes after a)
 *   no null   → the given compare(a, b) decides
 *
 * Example, scores from big to small: [90, 55, 40, null].
 * If we flipped the whole result instead, null would jump to the front:
 * [null, 90, 55, 40]. That is why the flip is done only inside `compare`.
 *
 * The generic <T> lets it work for numbers (score) and for text (day,
 * finishedAt).
 */
function nullsLast<T>(a: T | null, b: T | null, compare: (a: T, b: T) => number): number {
  if (a === null || b === null) {
    return a === b ? 0 : a === null ? 1 : -1;
  }
  return compare(a, b);
}

/**
 * Puts the smallest first, for numbers and for text. We cannot use a - b
 * here, because it only works for numbers, so we compare with < and >.
 * Dates like "2026-10-12" sort correctly as text, because the year comes
 * first, then the month, then the day, always with the same number of digits.
 */
function ascending(a: number | string, b: number | string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The grouping rules, one for each value of `group` in the query. compareFor
 * uses the chosen one as its first rule. The order of the groups never
 * changes, even when the user picks big to small (`dir`).
 *   none   → no groups: always a tie, so only the sort decides
 *   status → failed, then todo, then done, then soon (rowStatus)
 *   day    → the newest day first, then never started, then not ready
 *   kind   → the order of LESSON_KINDS
 */
const GROUPS: Record<LessonQuery['group'], Compare> = {
  none: () => 0,
  status: (a, b) => STATUS_ORDER[rowStatus(a)] - STATUS_ORDER[rowStatus(b)],
  // ascending(y, x) instead of (x, y) flips the order, so the newest day comes first.
  day: (a, b) => soonLast(a, b) || nullsLast(groupDay(a), groupDay(b), (x, y) => ascending(y, x)),
  kind: (a, b) => LESSON_KINDS.indexOf(a.kind) - LESSON_KINDS.indexOf(b.kind),
};

/**
 * Builds, from the query, the compare function that searchLessons gives to
 * `.sort()` in step 2. It has 3 rules, tried one after the other, the way a
 * phone book sorts by city, then by last name, then by first name:
 *   1. the group (its order never changes)
 *   2. the sort the user chose, small to big or big to small
 *   3. the position, small to big, if the lessons are still tied
 *
 * The rules are joined with ||. A tie returns 0, and 0 counts as false, so
 * || moves on to the next rule. Any other number stops there and is the answer.
 *
 * `sign` is 1 for small to big (asc) and -1 for big to small (desc), because
 * multiplying by -1 flips the order. For score and finishedAt it is applied
 * inside nullsLast, so the lessons never started stay last in both directions.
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
