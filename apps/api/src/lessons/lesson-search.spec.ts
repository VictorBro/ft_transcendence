import {
  type Language,
  type LessonCard,
  type LessonCounts,
  type LessonQuery,
  LESSON_PASS_MARK,
  LESSONS_PAGE_SIZE,
} from '@ft/shared';
import { describe, expect, it } from 'vitest';

import { bareVowels, filterCounts, searchLessons } from './lesson-search';

/** A todo grammar card; a score also sets day, finishedAt and the status that follows it. */
const card = (position: number, overrides: Partial<LessonCard> = {}): LessonCard => ({
  id: `fr-lesson-${position}`,
  level: 'A1',
  position,
  kind: 'grammar',
  topic: 'nouns_and_determiners',
  theme: null,
  title: `Lesson ${position}`,
  summary: 'A summary.',
  ready: true,
  status: 'todo',
  score: null,
  day: null,
  finishedAt: null,
  ...overrides,
});

const scored = (
  position: number,
  score: number,
  day: string,
  overrides: Partial<LessonCard> = {},
): LessonCard =>
  card(position, {
    score,
    day,
    finishedAt: `${day}T08:00:00.000Z`,
    status: score >= LESSON_PASS_MARK ? 'done' : 'failed',
    ...overrides,
  });

const theme = (position: number, overrides: Partial<LessonCard> = {}): LessonCard =>
  card(position, { kind: 'vocabulary', topic: null, theme: 'daily_life', ...overrides });

/** A lesson whose files are not there yet: Coming soon. */
const soon = (position: number, overrides: Partial<LessonCard> = {}): LessonCard =>
  card(position, { ready: false, ...overrides });

const query = (overrides: Partial<LessonQuery> = {}): LessonQuery => ({
  q: '',
  status: [],
  kind: [],
  topic: [],
  theme: [],
  sort: 'position',
  dir: 'asc',
  group: 'none',
  view: 'grid',
  page: 1,
  ...overrides,
});

const positions = (cards: LessonCard[], q: Partial<LessonQuery> = {}, lang: Language = 'fr') =>
  searchLessons(cards, query(q), lang).items.map((c) => c.position);

describe('bareVowels', () => {
  it('drops the e after a, o and u', () => {
    expect(bareVowels('maedchen')).toBe('madchen');
    expect(bareVowels('schoen gruen')).toBe('schon grun');
  });

  it('changes nothing without ae, oe or ue', () => {
    expect(bareVowels('hund')).toBe('hund');
    expect(bareVowels('')).toBe('');
  });

  it('leaves every other pair alone, like ee or ie', () => {
    expect(bareVowels('die see')).toBe('die see');
  });
});

describe('searchLessons, text', () => {
  const cards = [
    card(1, { title: 'Le, la, les', summary: 'Les articles définis.' }),
    card(2, { title: 'Au café', summary: 'Commander une boisson.' }),
    card(3, { title: 'Das Mädchen', summary: 'Ein Nomen.' }),
    card(4, { title: 'Neue Wörter', summary: 'Die Steuererklärung.' }),
    card(5, { title: 'Le cœur', summary: 'Un organe.' }),
    card(6, { title: 'La cour', summary: 'Un lieu.' }),
  ];

  it('keeps every card for an empty query', () => {
    expect(positions(cards)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('matches the title or the summary, ignoring case and accents', () => {
    expect(positions(cards, { q: 'CAFE' })).toEqual([2]);
    expect(positions(cards, { q: 'definis' })).toEqual([1]);
  });

  it('matches part of a word', () => {
    expect(positions(cards, { q: 'boiss' })).toEqual([2]);
  });

  it('folds ä and ß, so prateritum finds Präteritum and strasse finds Straße', () => {
    const folded = [
      card(1, { title: 'Das Präteritum', summary: 'Die Vergangenheit.' }),
      card(2, { title: 'Auf der Straße', summary: 'Der Weg.' }),
    ];
    expect(positions(folded, { q: 'prateritum' }, 'de')).toEqual([1]);
    expect(positions(folded, { q: 'strasse' }, 'de')).toEqual([2]);
  });

  it('finds Mädchen from maedchen in German only', () => {
    expect(positions(cards, { q: 'maedchen' }, 'de')).toEqual([3]);
    expect(positions(cards, { q: 'maedchen' })).toEqual([]);
  });

  it('finds a German word with a real ue next to a typed ae or oe', () => {
    expect(positions(cards, { q: 'neue woerter' }, 'de')).toEqual([4]);
    expect(positions(cards, { q: 'steuererklaerung' }, 'de')).toEqual([4]);
  });

  it('finds a typed oe next to an e the lesson already has', () => {
    const storm = [card(1, { title: 'Sturmböen', summary: 'Das Wetter.' })];
    expect(positions(storm, { q: 'sturmboeen' }, 'de')).toEqual([1]);
  });

  it('still tries the word as typed in German, where bareVowels loses it', () => {
    // "erfeuer" is in "dauerfeuer". bareVowels gives "erfeur", in neither
    // "dauerfeuer" nor "daurfeur": only the plain match finds it.
    const fire = [card(1, { title: 'Das Dauerfeuer', summary: 'Ein Wort.' })];
    expect(positions(fire, { q: 'erfeuer' }, 'de')).toEqual([1]);
  });

  it('keeps oe in French, so coeur finds cœur and never cour', () => {
    expect(positions(cards, { q: 'coeur' })).toEqual([5]);
  });

  it('needs every word, in any order', () => {
    expect(positions(cards, { q: 'cœur le' })).toEqual([5]);
    expect(positions(cards, { q: 'coeur cour' })).toEqual([]);
  });

  it('finds one word in the title and another in the summary', () => {
    expect(positions(cards, { q: 'café boisson' })).toEqual([2]);
    expect(positions(cards, { q: 'woerter steuererklaerung' }, 'de')).toEqual([4]);
  });

  it('finds nothing when nothing matches', () => {
    const result = searchLessons(cards, query({ q: 'xyz' }), 'fr');
    expect(result).toEqual({ items: [], total: 0, page: 1 });
  });
});

describe('searchLessons, filters', () => {
  const cards = [
    card(1),
    scored(2, 90, '2026-10-10'),
    scored(3, 40, '2026-10-11'),
    card(4, { topic: 'pronouns' }),
    theme(5),
    theme(6, { kind: 'reading', theme: 'travel' }),
  ];

  it('keeps any of the listed statuses', () => {
    expect(positions(cards, { status: ['done'] })).toEqual([2]);
    expect(positions(cards, { status: ['done', 'failed'] })).toEqual([2, 3]);
  });

  it('keeps any of the listed kinds', () => {
    expect(positions(cards, { kind: ['vocabulary', 'reading'] })).toEqual([5, 6]);
  });

  it('keeps any of the listed topics, and drops cards without one', () => {
    expect(positions(cards, { topic: ['pronouns'] })).toEqual([4]);
    expect(positions(cards, { topic: ['nouns_and_determiners'] })).toEqual([1, 2, 3]);
  });

  it('keeps any of the listed themes, and drops cards without one', () => {
    expect(positions(cards, { theme: ['travel'] })).toEqual([6]);
  });

  // A lesson has a topic or a theme, never both: an AND would always give 0 (#223).
  it('keeps a lesson whose topic or theme is listed', () => {
    expect(positions(cards, { topic: ['pronouns'], theme: ['travel'] })).toEqual([4, 6]);
  });

  it('needs every filter to match', () => {
    expect(positions(cards, { status: ['todo'], topic: ['nouns_and_determiners'] })).toEqual([1]);
    expect(positions(cards, { kind: ['reading'], theme: ['daily_life'] })).toEqual([]);
  });

  it('keeps only the lessons not ready for soon, and only ready ones for todo', () => {
    const rows = [card(1), soon(2), scored(3, 90, '2026-10-10'), soon(4)];
    expect(positions(rows, { status: ['soon'] })).toEqual([2, 4]);
    expect(positions(rows, { status: ['todo'] })).toEqual([1]);
    expect(positions(rows, { status: ['todo', 'soon'] })).toEqual([1, 2, 4]);
  });

  it('reads a lesson no longer ready as soon, even with a result', () => {
    const rows = [scored(1, 90, '2026-10-10', { ready: false })];
    expect(positions(rows, { status: ['soon'] })).toEqual([1]);
    expect(positions(rows, { status: ['done'] })).toEqual([]);
  });

  it('combines filters with the text', () => {
    const named = [card(1, { title: 'Café' }), scored(2, 90, '2026-10-10', { title: 'Café' })];
    expect(positions(named, { q: 'cafe', status: ['done'] })).toEqual([2]);
  });
});

describe('searchLessons, sort', () => {
  // Never started 5 before 1: the position must order them, not the input.
  const cards = [
    scored(3, 40, '2026-10-11'),
    card(5),
    scored(4, 90, '2026-10-12'),
    scored(2, 70, '2026-10-10'),
    card(1),
  ];

  it('sorts by position by default', () => {
    expect(positions(cards)).toEqual([1, 2, 3, 4, 5]);
  });

  it('sorts by position descending', () => {
    expect(positions(cards, { dir: 'desc' })).toEqual([5, 4, 3, 2, 1]);
  });

  it('sorts by score, never started last in both directions', () => {
    expect(positions(cards, { sort: 'score' })).toEqual([3, 2, 4, 1, 5]);
    expect(positions(cards, { sort: 'score', dir: 'desc' })).toEqual([4, 2, 3, 1, 5]);
  });

  it('sorts by finishedAt, never started last in both directions', () => {
    expect(positions(cards, { sort: 'finishedAt' })).toEqual([2, 3, 4, 1, 5]);
    expect(positions(cards, { sort: 'finishedAt', dir: 'desc' })).toEqual([4, 3, 2, 1, 5]);
  });

  it('sorts by finishedAt to the minute, not by day', () => {
    // Same day: 1 finished in the afternoon, 2 in the morning.
    const sameDay = [
      scored(1, 70, '2026-10-12', { finishedAt: '2026-10-12T15:00:00.000Z' }),
      scored(2, 70, '2026-10-12', { finishedAt: '2026-10-12T08:00:00.000Z' }),
    ];
    expect(positions(sameDay, { sort: 'finishedAt' })).toEqual([2, 1]);
    expect(positions(sameDay, { sort: 'finishedAt', dir: 'desc' })).toEqual([1, 2]);
  });

  it('keeps lessons never started in position order, in both directions', () => {
    const neverStarted = [card(3), card(1), card(2)];
    for (const sort of ['score', 'finishedAt'] as const) {
      expect(positions(neverStarted, { sort })).toEqual([1, 2, 3]);
      expect(positions(neverStarted, { sort, dir: 'desc' })).toEqual([1, 2, 3]);
    }
  });

  it('sorts a lesson no longer ready as never started, as its row shows it', () => {
    // Ties with the never-started 3, so position puts it before 3, not after.
    const rows = [
      scored(1, 90, '2026-10-12', { ready: false }),
      card(3),
      scored(2, 40, '2026-10-10'),
    ];
    for (const sort of ['score', 'finishedAt'] as const) {
      expect(positions(rows, { sort, dir: 'desc' })).toEqual([2, 1, 3]);
    }
  });

  it('breaks ties by position ascending, whatever the dir', () => {
    const tied = [
      scored(3, 70, '2026-10-10'),
      scored(1, 70, '2026-10-11'),
      scored(2, 70, '2026-10-12'),
    ];
    expect(positions(tied, { sort: 'score', dir: 'desc' })).toEqual([1, 2, 3]);
  });

  it('does not change the input order', () => {
    const copy = [...cards];
    positions(cards, { sort: 'score' });
    expect(cards).toEqual(copy);
  });
});

describe('searchLessons, group', () => {
  it('groups by status: failed, then todo, then done, then soon', () => {
    const cards = [
      soon(1),
      scored(2, 90, '2026-10-10'),
      card(3),
      scored(4, 40, '2026-10-11'),
      card(5),
    ];
    expect(positions(cards, { group: 'status' })).toEqual([4, 3, 5, 2, 1]);
  });

  it('groups by day, newest first, then never started, then not ready', () => {
    const cards = [
      soon(1),
      card(2),
      scored(3, 90, '2026-10-10'),
      scored(4, 40, '2026-10-12'),
      scored(5, 80, '2026-10-13', { ready: false }),
    ];
    expect(positions(cards, { group: 'day' })).toEqual([4, 3, 2, 1, 5]);
  });

  it('groups by kind in the order of LESSON_KINDS', () => {
    const cards = [
      theme(1, { kind: 'reading' }),
      theme(2, { kind: 'functions' }),
      theme(3),
      card(4),
    ];
    expect(positions(cards, { group: 'kind' })).toEqual([4, 3, 2, 1]);
  });

  it('keeps the group order fixed and applies dir inside each group', () => {
    const cards = [scored(1, 90, '2026-10-10'), card(2), scored(3, 95, '2026-10-11'), card(4)];
    expect(positions(cards, { group: 'status', dir: 'desc' })).toEqual([4, 2, 3, 1]);
    expect(positions(cards, { group: 'status', sort: 'score', dir: 'desc' })).toEqual([2, 4, 3, 1]);
  });
});

describe('searchLessons, pages', () => {
  const many = Array.from({ length: LESSONS_PAGE_SIZE * 2 + 5 }, (_, i) => card(i + 1));

  it('returns one page of LESSONS_PAGE_SIZE and the total', () => {
    const result = searchLessons(many, query(), 'fr');
    expect(result.items).toHaveLength(LESSONS_PAGE_SIZE);
    expect(result.items[0].position).toBe(1);
    expect(result.total).toBe(many.length);
    expect(result.page).toBe(1);
  });

  it('returns the rest on the last page', () => {
    const result = searchLessons(many, query({ page: 3 }), 'fr');
    expect(result.items.map((c) => c.position)).toEqual([41, 42, 43, 44, 45]);
    expect(result.page).toBe(3);
  });

  it('clamps a page past the end to the last page', () => {
    const result = searchLessons(many, query({ page: 99 }), 'fr');
    expect(result.page).toBe(3);
    expect(result.items).toHaveLength(5);
  });

  it('counts the total after the filters, not before', () => {
    const result = searchLessons(many, query({ q: '4' }), 'fr');
    // Lesson 4, 14, 24, 34, and 40 to 45.
    expect(result.total).toBe(10);
  });

  it('is page 1 with no matches', () => {
    expect(searchLessons([], query({ page: 4 }), 'fr')).toEqual({ items: [], total: 0, page: 1 });
  });
});

describe('filterCounts', () => {
  const cards = [
    card(1),
    scored(2, 90, '2026-10-10'),
    scored(3, 40, '2026-10-11'),
    card(4, { topic: 'pronouns', title: 'Les pronoms' }),
    theme(5),
    theme(6, { kind: 'reading', theme: 'travel' }),
  ];
  const counts = (q: Partial<LessonQuery> = {}) => filterCounts(cards, query(q), 'fr');

  // The promise of the counts: each one is the total of the list its box gives.
  it('gives each box the total of the list it would give', () => {
    const checks: [keyof LessonCounts, Partial<LessonQuery>][] = [
      ['status', { kind: ['grammar'] }],
      ['kind', { status: ['todo'], q: 'lesson' }],
      ['topic', { kind: ['grammar', 'reading'], theme: ['travel'] }],
      ['theme', { topic: ['pronouns'] }],
    ];
    for (const [block, q] of checks) {
      for (const [value, count] of Object.entries(counts(q)[block])) {
        const only =
          block === 'topic' || block === 'theme'
            ? { topic: [], theme: [], [block]: [value] }
            : { [block]: [value] };
        const list = searchLessons(cards, query({ ...q, ...only }), 'fr');
        expect({ block, value, count }).toEqual({ block, value, count: list.total });
      }
    }
  });

  it('counts a block as if only that box were checked in it', () => {
    const result = counts({ kind: ['grammar'], status: ['done'] });
    expect(result.kind).toEqual({ grammar: 1, vocabulary: 0, functions: 0, reading: 0 });
    expect(result.status).toMatchObject({ todo: 2, done: 1, failed: 1, soon: 0 });
  });

  it('counts topics and themes as one block', () => {
    const result = counts({ topic: ['pronouns'] });
    expect(result.theme.travel).toBe(1);
    expect(result.topic.nouns_and_determiners).toBe(3);
  });

  it('keeps the typed text in every count', () => {
    const result = counts({ q: 'pronoms' });
    expect(result.kind).toEqual({ grammar: 1, vocabulary: 0, functions: 0, reading: 0 });
  });
});
