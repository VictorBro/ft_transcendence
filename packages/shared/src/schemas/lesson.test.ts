import { describe, expect, it } from 'vitest';

import { LEVELS, TOPICS } from './item';
import { LEARNABLE_LANGUAGES } from './language';
import {
  DISCUSSION_LIMITS,
  LESSON_ROW_STATUSES,
  THEMES,
  DiscussionTurnSchema,
  FinishResultSchema,
  foldText,
  KIND_COUNTS,
  LESSON_KINDS,
  LESSONS_PER_LEVEL,
  LessonCardSchema,
  LessonIdSchema,
  LessonOutlineEntrySchema,
  LessonOutlineFileSchema,
  LessonPageSchema,
  LessonQuerySchema,
  LessonSummarySchema,
  LessonTitleSchema,
  outlineFileName,
  rowStatus,
  TodaySchema,
  type LessonCard,
  type LessonStatus,
  type LessonOutlineEntry,
} from './lesson';

/**
 * The contract itself. The authored files are checked separately, by
 * apps/api/src/lessons/*-files.spec.ts, which need Node to read them.
 */

const grammarEntry: LessonOutlineEntry = {
  id: 'fr-definite-articles',
  kind: 'grammar',
  topic: 'nouns_and_determiners',
  workingTitle: 'Le, la, les',
  intent: "Choisir l'article défini selon le genre et le nombre du nom.",
};

const vocabularyEntry: LessonOutlineEntry = {
  id: 'fr-cafe-drinks',
  kind: 'vocabulary',
  theme: 'food_and_drink',
  workingTitle: 'Au café : les boissons',
  intent: 'Nommer une dizaine de boissons avec leur article.',
};

/** Any brief: a lesson card must never carry one. */
const brief = { objective: 'Choisir le bon article défini.' };

const card: LessonCard = {
  id: 'fr-definite-articles',
  level: 'A1',
  position: 2,
  kind: 'grammar',
  topic: 'nouns_and_determiners',
  theme: null,
  title: 'Le, la, les',
  summary: 'Choisir le bon article défini selon le genre et le nombre.',
  ready: true,
  status: 'failed',
  score: 55,
  day: '2026-10-12',
  finishedAt: '2026-10-12T07:10:00.000Z',
};

describe('LESSONS_PER_LEVEL and KIND_COUNTS', () => {
  const cases = LEARNABLE_LANGUAGES.flatMap((lang) =>
    LEVELS.map((level) => [lang, level] as const),
  );

  // Every kind at every level, so every daily challenge has lessons to pick from.
  it.each(cases)('%s %s: the counts add up, and every kind has lessons', (lang, level) => {
    const counts = KIND_COUNTS[lang][level];
    const total = LESSON_KINDS.reduce((sum, kind) => sum + counts[kind], 0);
    expect(total).toBe(LESSONS_PER_LEVEL[level]);

    for (const kind of LESSON_KINDS) {
      expect(counts[kind], kind).toBeGreaterThan(0);
    }
  });

  // The tables of #77, cell by cell: a typo that keeps the row sum would pass the test above.
  it('gives German and French the same mix, and English its own', () => {
    const row = (grammar: number, vocabulary: number, functions: number, reading: number) => ({
      grammar,
      vocabulary,
      functions,
      reading,
    });
    const deFr = {
      A1: row(48, 48, 14, 10),
      A2: row(60, 52, 18, 20),
      B1: row(68, 100, 22, 40),
      B2: row(50, 125, 30, 45),
      C1: row(26, 130, 32, 72),
      C2: row(26, 166, 32, 96),
    };
    expect(KIND_COUNTS.de).toEqual(deFr);
    expect(KIND_COUNTS.fr).toEqual(deFr);
    expect(KIND_COUNTS.en).toEqual({
      A1: row(42, 54, 14, 10),
      A2: row(50, 60, 20, 20),
      B1: row(46, 122, 22, 40),
      B2: row(38, 136, 30, 46),
      C1: row(14, 142, 30, 74),
      C2: row(16, 182, 32, 90),
    });
  });
});

describe('LessonIdSchema', () => {
  it('accepts <lang>-<words>', () => {
    for (const id of ['de-separable-verbs', 'fr-greetings', 'en-a']) {
      expect(LessonIdSchema.safeParse(id).success, id).toBe(true);
    }
  });

  it('rejects anything else', () => {
    for (const id of [
      'separable-verbs',
      'xx-separable-verbs',
      'de-Separable-verbs',
      'de-separable--verbs',
      'de-separable-verbs-',
      'de-trennbare-verbën',
      'fr-numbers-1-to-10',
      'de_separable_verbs',
      `de-${'a'.repeat(62)}`,
    ]) {
      expect(LessonIdSchema.safeParse(id).success, id).toBe(false);
    }
  });
});

describe('foldText', () => {
  it('lowercases, drops accents and umlauts and spells out the letters NFD cannot split', () => {
    expect(foldText('Élève')).toBe('eleve');
    expect(foldText('Straße')).toBe('strasse');
    expect(foldText('Œuvre')).toBe('oeuvre');
    expect(foldText('Æsthetik')).toBe('aesthetik');
    expect(foldText('Übung')).toBe(foldText('ubung'));
    expect(foldText('Mädchen, schön, Tür')).toBe('madchen, schon, tur');
    expect(foldText('Ça va ?')).toBe('ca va ?');
    // Typed on some keyboards as a plus a combining diaeresis.
    expect(foldText('Ma\u0308dchen')).toBe('madchen');
  });
});

describe('LessonOutlineEntrySchema', () => {
  it('accepts a grammar and a vocabulary entry', () => {
    expect(LessonOutlineEntrySchema.safeParse(grammarEntry).success).toBe(true);
    expect(LessonOutlineEntrySchema.safeParse(vocabularyEntry).success).toBe(true);
  });

  it('rejects a grammar entry without a topic', () => {
    const { topic: _dropped, ...withoutTopic } = grammarEntry;
    expect(LessonOutlineEntrySchema.safeParse(withoutTopic).success).toBe(false);
  });

  it('rejects a vocabulary entry with a topic', () => {
    expect(
      LessonOutlineEntrySchema.safeParse({ ...vocabularyEntry, topic: 'pronouns' }).success,
    ).toBe(false);
  });

  it('rejects a grammar entry with a theme', () => {
    expect(LessonOutlineEntrySchema.safeParse({ ...grammarEntry, theme: 'travel' }).success).toBe(
      false,
    );
  });

  it('rejects an unknown field', () => {
    expect(LessonOutlineEntrySchema.safeParse({ ...grammarEntry, level: 'A1' }).success).toBe(
      false,
    );
  });
});

// The text rules of the stored title and summary: what validateLesson holds
// the lesson files to, and what the API holds every lesson card to.
describe('LessonTitleSchema and LessonSummarySchema', () => {
  const title = (value: unknown) => LessonTitleSchema.safeParse(value).success;

  it('rejects an empty title and a title given as an object', () => {
    expect(title('')).toBe(false);
    expect(title({ fr: 'Le, la, les' })).toBe(false);
  });

  it('rejects line breaks and characters trim() cannot see', () => {
    for (const value of [
      '\u200bLe, la, les',
      'Le, la,\nles',
      'Le,\tla',
      'Le\u200d la',
      '\ufeffLe',
    ]) {
      expect(title(value), value).toBe(false);
    }
    expect(title('Où ? Là !')).toBe(true);
  });

  it('rejects text that is not trimmed, rather than trimming it', () => {
    expect(title(' Le, la, les')).toBe(false);
    expect(title('Le, la, les ')).toBe(false);
  });

  it('limits the title to 80 characters and the summary to 200', () => {
    expect(title('a'.repeat(80))).toBe(true);
    expect(title('a'.repeat(81))).toBe(false);
    expect(LessonSummarySchema.safeParse('a'.repeat(200)).success).toBe(true);
    expect(LessonSummarySchema.safeParse('a'.repeat(201)).success).toBe(false);
  });
});

describe('LessonOutlineFileSchema', () => {
  const file = { lang: 'fr', level: 'A1', entries: [vocabularyEntry, grammarEntry] };

  it('accepts a well-formed file', () => {
    expect(LessonOutlineFileSchema.safeParse(file).success).toBe(true);
  });

  it("rejects an id of another language, on that entry's path", () => {
    const result = LessonOutlineFileSchema.safeParse({
      ...file,
      entries: [vocabularyEntry, { ...grammarEntry, id: 'de-definite-articles' }],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['entries', 1, 'id']);
  });

  it('rejects a duplicate id', () => {
    const result = LessonOutlineFileSchema.safeParse({
      ...file,
      entries: [grammarEntry, { ...vocabularyEntry, id: grammarEntry.id }],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['entries', 1, 'id']);
  });

  it('parses the example of the issue', () => {
    const example = {
      lang: 'fr',
      level: 'A1',
      entries: [
        {
          id: 'fr-greetings',
          kind: 'functions',
          theme: 'personal_identification',
          workingTitle: 'Saluer et dire au revoir',
          intent: 'Dire bonjour, salut et au revoir selon la personne et le moment.',
        },
        grammarEntry,
        {
          id: 'fr-er-verbs-present',
          kind: 'grammar',
          topic: 'verbs_morphology',
          workingTitle: 'Le présent des verbes en -er',
          intent: 'Conjuguer parler, habiter et aimer au présent avec tous les pronoms.',
        },
        vocabularyEntry,
        {
          id: 'fr-reading-an-invitation',
          kind: 'reading',
          theme: 'free_time',
          workingTitle: 'Lire une invitation',
          intent: "Trouver le motif, le jour, l'heure et le lieu dans une courte invitation.",
        },
      ],
    };
    expect(LessonOutlineFileSchema.safeParse(example).success).toBe(true);
  });
});

describe('file names', () => {
  it('name an outline file after its language and level', () => {
    expect(outlineFileName('de', 'A1')).toBe('de-a1.json');
  });
});

describe('LessonCardSchema', () => {
  it('accepts a started and a never started lesson', () => {
    expect(LessonCardSchema.safeParse(card).success).toBe(true);
    expect(
      LessonCardSchema.safeParse({
        ...card,
        id: 'fr-reading-an-invitation',
        kind: 'reading',
        topic: null,
        theme: 'free_time',
        status: 'todo',
        score: null,
        day: null,
        finishedAt: null,
      }).success,
    ).toBe(true);
  });

  // The brief is the lesson page's, not the list's: a card that still carries
  // it fails, rather than shipping it with every row.
  it('has no brief', () => {
    expect(LessonCardSchema.shape).not.toHaveProperty('brief');
    expect(LessonCardSchema.safeParse({ ...card, brief }).success).toBe(false);
  });

  it('keeps every field, null rather than absent', () => {
    const { theme: _dropped, ...withoutTheme } = card;
    expect(LessonCardSchema.safeParse(withoutTheme).success).toBe(false);
  });

  it('rejects a topic on a reading card and a bad day', () => {
    expect(
      LessonCardSchema.safeParse({ ...card, kind: 'reading', theme: 'free_time' }).success,
    ).toBe(false);
    expect(LessonCardSchema.safeParse({ ...card, day: '12/10/2026' }).success).toBe(false);
  });

  // Status is derived from the best score, so a card can never contradict itself.
  it('rejects a status that does not follow the score', () => {
    const at = (score: number, status: LessonStatus) =>
      LessonCardSchema.safeParse({ ...card, score, status }).success;
    expect(at(69, 'failed')).toBe(true);
    expect(at(70, 'done')).toBe(true);
    expect(at(69, 'done')).toBe(false);
    expect(at(70, 'failed')).toBe(false);
    expect(at(10, 'done')).toBe(false);
    expect(at(90, 'failed')).toBe(false);
    expect(at(55, 'todo')).toBe(false);

    const never = { ...card, score: null, day: null, finishedAt: null };
    expect(LessonCardSchema.safeParse({ ...never, status: 'todo' }).success).toBe(true);
    expect(LessonCardSchema.safeParse({ ...never, status: 'done' }).success).toBe(false);
    expect(LessonCardSchema.safeParse({ ...never, status: 'failed' }).success).toBe(false);
  });

  it('sets score, day and finishedAt together or not at all', () => {
    expect(LessonCardSchema.safeParse({ ...card, day: null }).success).toBe(false);
    expect(LessonCardSchema.safeParse({ ...card, finishedAt: null }).success).toBe(false);
    expect(LessonCardSchema.safeParse({ ...card, status: 'todo', score: null }).success).toBe(
      false,
    );
  });

  // The same text rules as the lesson files, so the API never serves what CI rejects.
  it('holds title and summary to the lesson file limits', () => {
    expect(LessonCardSchema.safeParse({ ...card, title: 'Le, la, les ' }).success).toBe(false);
    expect(LessonCardSchema.safeParse({ ...card, title: 'a'.repeat(81) }).success).toBe(false);
    expect(LessonCardSchema.safeParse({ ...card, summary: 'a'.repeat(201) }).success).toBe(false);
  });

  it('needs ready', () => {
    const { ready: _ready, ...withoutReady } = card;
    expect(LessonCardSchema.safeParse(withoutReady).success).toBe(false);
  });
});

describe('rowStatus', () => {
  it('is the status of a ready lesson, and soon for one not ready, result or not', () => {
    expect(rowStatus(card)).toBe('failed');
    expect(rowStatus({ ...card, ready: false })).toBe('soon');
  });
});

describe('LessonQuerySchema', () => {
  const defaults = {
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
  };

  it('defaults every field', () => {
    expect(LessonQuerySchema.parse({})).toEqual(defaults);
  });

  it('cuts q to 100 code points and trims what is left', () => {
    const cut = (q: string) => LessonQuerySchema.parse({ q }).q;
    expect(cut(`${'a'.repeat(99)} b`)).toBe('a'.repeat(99));
    expect(cut(`${'a'.repeat(99)}😀x`)).toBe(`${'a'.repeat(99)}😀`);
    expect(cut(`${'a'.repeat(100)}😀`)).toBe('a'.repeat(100));
    expect(cut('a'.repeat(150))).toHaveLength(100);
  });

  it('reads page from digits only', () => {
    const page = (value: string) => LessonQuerySchema.parse({ page: value }).page;
    expect(page('12')).toBe(12);
    for (const value of ['0x10', '1e2', '2.5', '-3', ' 4', '']) {
      expect(page(value), value).toBe(1);
    }
  });

  it('falls back to the defaults and drops unknown list values', () => {
    expect(LessonQuerySchema.parse({ sort: 'foo', kind: 'grammar,foo', page: '0' })).toEqual({
      ...defaults,
      kind: ['grammar'],
    });
  });

  it('reads a full query', () => {
    expect(
      LessonQuerySchema.parse({
        q: '  articles ',
        status: 'failed,todo,failed,soon',
        topic: 'pronouns',
        theme: 'travel,weather',
        sort: 'score',
        dir: 'desc',
        group: 'day',
        page: '3',
      }),
    ).toEqual({
      q: 'articles',
      status: ['failed', 'todo', 'soon'],
      kind: [],
      topic: ['pronouns'],
      theme: ['travel', 'weather'],
      sort: 'score',
      dir: 'desc',
      group: 'day',
      view: 'grid',
      page: 3,
    });
  });

  it('reads a repeated key like one comma list', () => {
    const status = (value: unknown) => LessonQuerySchema.parse({ status: value }).status;
    expect(status(['done', 'failed'])).toEqual(['done', 'failed']);
    expect(status(['done,failed', 'todo'])).toEqual(['done', 'failed', 'todo']);
    expect(status(['done', 'foo', 'done'])).toEqual(['done']);
    expect(status('done,failed')).toEqual(['done', 'failed']);
  });

  it('cuts q to 100 characters instead of rejecting it', () => {
    expect(LessonQuerySchema.parse({ q: 'a'.repeat(150) }).q).toHaveLength(100);
  });
});

describe('TodaySchema', () => {
  // GET /api/courses/fr/today from #81: French A1, goal 30, one failed redo so far.
  const today = {
    day: '2026-10-12',
    target: 3,
    met: false,
    done: [card],
    proposed: [],
    extra: [],
    streak: { current: 2, best: 2, today: false },
    progress: { total: 120, attempted: 4, passed: 2, needed: 96, comingSoon: 0, complete: false },
    levelAfter: 'A2',
    xp: { total: 150, rank: 2, rankStart: 100, nextRankAt: 300 },
    challenge: { code: 'grammar', done: false },
    earnedToday: ['firstLesson'],
  };

  it('accepts a day, and a last level with nothing after it', () => {
    expect(TodaySchema.safeParse(today).success).toBe(true);
    expect(TodaySchema.safeParse({ ...today, levelAfter: null }).success).toBe(true);
  });

  it('keeps every field, null rather than absent', () => {
    const { levelAfter: _dropped, ...withoutLevelAfter } = today;
    expect(TodaySchema.safeParse(withoutLevelAfter).success).toBe(false);
  });

  it('rejects a card that carries its brief', () => {
    expect(TodaySchema.safeParse({ ...today, done: [{ ...card, brief }] }).success).toBe(false);
  });

  it('rejects an XP total outside its rank, and an unknown code', () => {
    expect(TodaySchema.safeParse({ ...today, xp: { ...today.xp, total: 300 } }).success).toBe(
      false,
    );
    expect(TodaySchema.safeParse({ ...today, earnedToday: ['streak4'] }).success).toBe(false);
  });
});

describe('LessonPageSchema', () => {
  const zeros = <T extends string>(values: readonly T[]) =>
    Object.fromEntries(values.map((value) => [value, 0])) as Record<T, number>;
  const page = {
    day: '2026-10-12',
    levelTotal: 120,
    items: [card],
    total: 1,
    page: 1,
    pageSize: 20,
    counts: {
      status: zeros(LESSON_ROW_STATUSES),
      kind: zeros(LESSON_KINDS),
      topic: zeros(TOPICS),
      theme: zeros(THEMES),
    },
  };

  it('accepts a page of cards', () => {
    expect(LessonPageSchema.safeParse(page).success).toBe(true);
    expect(LessonPageSchema.safeParse({ ...page, items: [], total: 0 }).success).toBe(true);
  });

  it('needs a count for every value of every block', () => {
    const { reading: _dropped, ...kind } = page.counts.kind;
    expect(LessonPageSchema.safeParse({ ...page, counts: { ...page.counts, kind } }).success).toBe(
      false,
    );
  });

  it('rejects page 0 and a bad day', () => {
    expect(LessonPageSchema.safeParse({ ...page, page: 0 }).success).toBe(false);
    expect(LessonPageSchema.safeParse({ ...page, day: '2026-10-12T00:00:00Z' }).success).toBe(
      false,
    );
  });
});

describe('FinishResultSchema', () => {
  const result = {
    countedToday: true,
    doneCount: 3,
    target: 3,
    goalJustMet: true,
    xpGained: 110,
    challengeJustDone: true,
    newAchievements: ['firstLesson'],
  };

  it('accepts the result of a finish', () => {
    expect(FinishResultSchema.safeParse(result).success).toBe(true);
  });

  it('rejects a missing field and a negative count', () => {
    const { goalJustMet: _dropped, ...withoutGoal } = result;
    expect(FinishResultSchema.safeParse(withoutGoal).success).toBe(false);
    expect(FinishResultSchema.safeParse({ ...result, doneCount: -1 }).success).toBe(false);
  });

  it('rejects negative XP: the total never goes down', () => {
    expect(FinishResultSchema.safeParse({ ...result, xpGained: -10 }).success).toBe(false);
  });

  // Strict on purpose: a finish that forgets its rewards fails here rather
  // than reading as one that earned nothing. Stored results from before #95
  // get theirs on the way out of the row (viewOf, attempts.service.ts).
  it('requires each of the three rewards', () => {
    for (const field of ['xpGained', 'challengeJustDone', 'newAchievements'] as const) {
      const { [field]: _dropped, ...without } = result;
      expect(FinishResultSchema.safeParse(without).success, field).toBe(false);
    }
  });
});

describe('DiscussionTurnSchema', () => {
  const turn = (role: string, length: number) => ({ role, text: 'a'.repeat(length) });

  // An earlier turn of the learner's was a message once: no longer than one now.
  it('keeps a learner turn to the length of a message', () => {
    expect(DiscussionTurnSchema.safeParse(turn('user', DISCUSSION_LIMITS.message)).success).toBe(
      true,
    );
    const over = DiscussionTurnSchema.safeParse(turn('user', DISCUSSION_LIMITS.message + 1));
    expect(over.error?.issues).toEqual([
      expect.objectContaining({ path: ['text'], message: 'request.invalid' }),
    ]);
  });

  it('lets a tutor turn be as long as an answer', () => {
    expect(
      DiscussionTurnSchema.safeParse(turn('assistant', DISCUSSION_LIMITS.turnText)).success,
    ).toBe(true);
    expect(
      DiscussionTurnSchema.safeParse(turn('assistant', DISCUSSION_LIMITS.turnText + 1)).success,
    ).toBe(false);
  });
});
