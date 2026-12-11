# The lesson contracts and the content checks

> PR **#103** (issue #77: lesson contracts and the content checks) and its follow-up **#114** (a rename,
> and the docs). The shared Zod schemas that say what a lesson outline is and what the API sends about
> lessons, and the two test files that keep the JSON files in `content/` valid.

---

## 1. What it is for

Lessons are planned in JSON files: `content/outlines/<lang>-<level>.json`, one file per language and
level (18 files today), 120 to 320 entries each. The API, the seed, the web app and the authoring
scripts all read the same data. #103 gave them **one** description of it, in
`packages/shared/src/schemas/lesson.ts`, so a bad file fails for whoever wrote it, in CI, and never
reaches a learner.

It has three parts:

1. **Lists and numbers** everyone shares: the lesson kinds, the 14 themes, 10 minutes per lesson, the
   pass mark 70, how many lessons of each kind a level has.
2. **The outline schemas**: one outline entry, one outline file, the id and text rules.
3. **The API schemas**: a lesson card, the today page, the all lessons query and page, the result of a
   finish.

And two test files in the API read every file of `content/` through these schemas.

**Who decided what.** Issue #77 was written by **Victor**. It already fixed the lists, the numbers
(the `KIND_COUNTS` tables), the field names and the main rules (reject untrimmed text, `foldText`,
nullable not optional, every query field falls back to a default). **I wrote the code and the tests**
(#103), and I added these rules during the review: the reserved `<lang>-test-` ids, the card fields
that must agree with each other, line breaks and invisible characters, cutting `q` by code point,
`page` from digits only. If the jury asks "why 70?" or "why 120 lessons?", the honest answer is: it is
the team's plan from #77, I made the code enforce it.

### Technical words

| Word | Plain meaning |
| --- | --- |
| **Contract** | A shape both sides agree on. Here: a Zod schema in `@ft/shared` that the API and the web both import. |
| **Zod schema** | A description of data that can check a value at run time (`safeParse`) and give its TypeScript type (`z.infer`). |
| **`strictObject`** | An object schema that rejects any key it does not list. A typo like `tilte` fails instead of being ignored. |
| **`refine` / `superRefine`** | An extra check on a whole object, for rules between fields (topic or theme, ids unique). |
| **`.catch(x)`** | If parsing fails, use `x` instead of failing. Used for URL parameters. |
| **Outline** | The plan of a level: one line per lesson (id, kind, topic or theme, working title, intent) before the lesson is written. |
| **Brief / lesson file** | The written lesson, in `content/briefs/` and `content/lessons/`. Its schemas are Endrit's (#142), not part of this folder. |
| **Seed** | The script that loads the content files into the database (`apps/api/prisma/seed.ts`). |
| **Fold** | Turning text into a simple form to compare it: lowercase, no accents. `Mädchen` and `madchen` fold the same. |
| **NFD / NFC** | Unicode normal forms. NFD splits `é` into `e` + an accent mark, so the mark can be removed. |
| **Threshold Level** | The Council of Europe list of everyday themes (travel, food, health...). Our 14 themes come from it. |

---

## 2. The files

| File | Role | Author |
| --- | --- | --- |
| [packages/shared/src/schemas/lesson.ts](../../../../packages/shared/src/schemas/lesson.ts) | All the lesson schemas and constants. | **created by me** (#103), renames in #114. Most of the file is still mine (see the list below). |
| [packages/shared/src/schemas/lesson.test.ts](../../../../packages/shared/src/schemas/lesson.test.ts) | Its unit tests (65 today). | **created by me** (#103, #114); tests added later by Endrit (#128), Anaïs (#180), Luca (#196, #201, #227). |
| [apps/api/src/lessons/outline-files.spec.ts](../../../../apps/api/src/lessons/outline-files.spec.ts) | Checks every outline file. | **mine** (#103), except the last test "no working title used twice" (**Victor**, #122). |
| [apps/api/src/lessons/lesson-files.spec.ts](../../../../apps/api/src/lessons/lesson-files.spec.ts) | Checks every written lesson against its outline. | **created by me** (#103), then **mostly rewritten by Endrit** (#142) around his `validateLesson`. Still mine: the file frame, `read()`, the title clash idea; and the "first entries, with no gap" test (#171, see [ready-flag-and-french-a1/](../ready-flag-and-french-a1/README.md)). Not mine: the `validateLesson` checks (Endrit, #142) and the tu/vous test (Endrit, #208). |
| [packages/shared/src/schemas/errors.ts](../../../../packages/shared/src/schemas/errors.ts) | The error codes. | many authors; mine (#103): `course.notPlaced` and `lesson.notFound` (and `lesson.invalidScore`, removed by Anaïs in #190). |
| [packages/shared/src/schemas/index.ts](../../../../packages/shared/src/schemas/index.ts) | Exports all schemas. | many authors; mine (#103): `export * from './lesson'`. |
| [apps/web/messages/en.json](../../../../apps/web/messages/en.json) (and `fr.json`, `de.json`) | The texts of the error codes. | many authors; mine (#103): the `course.notPlaced` and `lesson.notFound` messages. |

**What in `lesson.ts` is mine, and what is not.** I checked it with `git blame` on main (command in
section 6).

- **Mine (#103, #114):** `LESSON_KINDS`, `THEMES`, the constants, `LESSONS_PER_LEVEL`, `KIND_COUNTS`,
  `LessonIdSchema`, the text rules (`text()`, `HIDDEN_CHARACTER`), `foldText`, the classification rule,
  `LessonOutlineEntrySchema`, `checkIds`, `LessonOutlineFileSchema`, `outlineFileName`,
  `CourseDaySchema`, `LessonStatusSchema`, `LessonCardSchema` (all its refines), `TodaySchema` (its
  first shape), `commaList` (first version), `LessonQuerySchema`, `LessonPageSchema` (first shape),
  `FinishResultSchema` (first four fields).
- **Mine, later (#186):** `progress.comingSoon` in `TodaySchema`, see
  [daily-goal-page/](../daily-goal-page/README.md).
- **Not mine:**
  - `export type LessonId` and `export type CourseDay` (Anaïs, #120).
  - The repeated key in `commaList` (`?k=a&k=b`) (Endrit, #128).
  - The new file header and the removal of the brief and draft schemas (Endrit, #142, when he
    ported the prototype's lesson files).
  - `ready` on the card, `LESSON_ROW_STATUSES` and `rowStatus` (Luca, #196).
  - `xp`, `challenge`, `earnedToday` and the three XP fields of `FinishResultSchema` (Anaïs, #180).
  - `LessonCountsSchema` and `counts` (Luca, #227).
  - `DISCUSSION_LIMITS`, `DiscussionTurnSchema`, `LessonDiscussionSchema` (Luca, #201, #241).
- **Gone:** the brief and draft schemas I wrote (`LessonBriefSchema`, `LessonDraftSchema`,
  `LessonDraftEntrySchema`, `LessonDraftFileSchema`, `lessonFileName`) were removed by Endrit in #142;
  `COMPLETE_LANGUAGES` I removed myself in #171; `FinishLessonSchema` was removed by Anaïs in #190.

**Others who use it, not mine:** the seed reads the outlines with `LessonOutlineFileSchema` (Endrit
#142 and others); `apps/api/scripts/check-outlines.ts` (Victor, #122); the API services and DTOs
(Endrit, Luca, Anaïs).

---

## 3. The code, piece by piece

### 3.1 Lists and numbers

```ts
export const LESSON_KINDS = ['grammar', 'vocabulary', 'functions', 'reading'] as const;
export const LessonKindSchema = z.enum(LESSON_KINDS);
export type LessonKind = z.infer<typeof LessonKindSchema>;
```

The same three lines for every list: a `const` array, a Zod enum built from it, a type built from the
enum. The array is the **only** place the values are written. The type `LessonKind` is
`'grammar' | 'vocabulary' | 'functions' | 'reading'`, without writing it again.

```ts
/** One lesson is ten minutes, so a daily goal of 30 minutes is three lessons. */
export const LESSON_MINUTES = 10;
/** Lessons offered beyond the day's target. */
export const EXTRA_COUNT = 3;
/** A best score at or above this passes the lesson. */
export const LESSON_PASS_MARK = 70;
/** The share of a level's lessons a learner must pass to complete it. */
export const LEVEL_PASS_SHARE = 0.8;
```

These numbers live in `@ft/shared` and nowhere else, so the API (the today page, the level progress)
and the web (the labels) can never disagree.

```ts
/** German and French share one mix. */
const DE_FR_KIND_COUNTS: Record<Level, Record<LessonKind, number>> = {
  A1: { grammar: 48, vocabulary: 48, functions: 14, reading: 10 },
  // ...
};

export const KIND_COUNTS: Record<Language, Record<Level, Record<LessonKind, number>>> = {
  de: DE_FR_KIND_COUNTS,
  fr: DE_FR_KIND_COUNTS,
  en: {
    A1: { grammar: 42, vocabulary: 54, functions: 14, reading: 10 },
    // ...
  },
};
```

`Record<Language, ...>` makes TypeScript demand a row for **every** language and level: forget one
and it does not compile. The first version had shares (percentages, `KIND_SHARES`); I changed it to
exact numbers during the review (commit "exact per-language lesson counts"), because the outline
check then has nothing to round.

### 3.2 Ids

```ts
export const LESSON_ID_MAX = 64;
export const LESSON_ID_PATTERN = new RegExp(
  `^(${LEARNABLE_LANGUAGES.join('|')})-[a-z]+(-[a-z]+)*$`,
);
export const LessonIdSchema = z
  .string()
  .max(LESSON_ID_MAX)
  .regex(LESSON_ID_PATTERN, 'expected <lang>-<words>: lowercase letters and hyphens');
```

`fr-er-verbs-present` passes, `fr-A1-verbs`, `fr--x` and `xx-greetings` fail. The pattern is built
from `LEARNABLE_LANGUAGES`, so a new course language is accepted without touching the regex. **No level
in the id**: the id is the database primary key, results point at it, so it must never change, and
a lesson can still move to another level.

### 3.3 One-line text

```ts
const HIDDEN_CHARACTER = /[\p{Cc}​-‍﻿]/u;

function text(max: number) {
  return z
    .string()
    .min(1)
    .max(max)
    .refine((s) => s === s.trim(), 'must not start or end with whitespace')
    .refine(
      (s) => !HIDDEN_CHARACTER.test(s),
      'must not contain line breaks or invisible characters',
    );
}

export const LessonTitleSchema = text(LESSON_TITLE_MAX); // 80
export const LessonSummarySchema = text(LESSON_SUMMARY_MAX); // 200
```

- Untrimmed text is **rejected, not trimmed**. If the schema trimmed it, the file on disk would still
  have the space and the database would not: the file would no longer be the truth.
- `\p{Cc}` is every control character (newline, tab...). `​-‍` are the zero-width space and
  joiners, `﻿` the byte order mark. `trim()` does not remove them, and a model's output can
  contain them. A title with one looks right but compares wrong.

### 3.4 `foldText`

```ts
const FOLDED_LETTERS = { ß: 'ss', œ: 'oe', æ: 'ae' } as const;
// ...
export function foldText(s: string): string {
  return s
    .normalize('NFC')
    .toLowerCase()
    .replace(FOLDED_LETTER, (letter) => FOLDED_LETTERS[letter as FoldedLetter])
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}
```

Step by step for `Straße Œuvre Élève`: NFC first (one code point per letter), lowercase
(`straße œuvre élève`), the three letters NFD cannot split are spelled out (`strasse oeuvre élève`),
NFD splits `é` into `e` + accent, and `\p{M}` (all marks) removes the accents: `strasse oeuvre eleve`.
It is **the only fold** in the project: the outline and lesson file checks, the authoring scripts and
the lesson search (Luca's `lesson-search.ts`) all call it, so "same title" means the same thing
everywhere.

### 3.5 The outline entry and file

```ts
/** Grammar lessons have a topic, every other kind a theme, never both. */
function hasItsClassification(entry: { kind: LessonKind; topic?: unknown; theme?: unknown }): boolean {
  return entry.kind === 'grammar'
    ? entry.topic != null && entry.theme == null
    : entry.theme != null && entry.topic == null;
}

export const LessonOutlineEntrySchema = z
  .strictObject({
    ...classification, // id, kind, topic?, theme?
    workingTitle: LessonTitleSchema,
    intent: LessonSummarySchema,
  })
  .refine(hasItsClassification, CLASSIFICATION_ISSUE);
```

`hasItsClassification` is written once and used twice: on the outline entry and on the lesson card
(where topic and theme are `null` instead of absent, hence `!= null`, which catches both).

```ts
function checkIds(lang: Language, ids: string[], key: string, ctx: z.RefinementCtx): void {
  const seen = new Set<string>();
  ids.forEach((id, index) => {
    if (!id.startsWith(`${lang}-`)) {
      ctx.addIssue({ code: 'custom', message: `id must start with the file's language: ${lang}-`,
        path: [key, index, 'id'] });
    }
    if (seen.has(id)) {
      ctx.addIssue({ code: 'custom', message: 'id used twice', path: [key, index, 'id'] });
    }
    seen.add(id);
  });
}

export const LessonOutlineFileSchema = z
  .strictObject({ lang: LanguageSchema, level: LevelSchema, entries: z.array(LessonOutlineEntrySchema).min(1) })
  .superRefine((file, ctx) => {
    checkIds(file.lang, file.entries.map((entry) => entry.id), 'entries', ctx);
  });
```

The error **path** is `entries.12.id`, not just the file: the author sees which line to fix.
`checkIds` takes a `key` because, when I wrote it, it also checked the `drafts` of the lesson files
(removed in #142).

An entry has **no position and no level**: the level comes from the file, the position is the entry's
place in the array (the seed counts from 1). Moving a line moves the lesson.

### 3.6 The lesson card

```ts
export const LessonCardSchema = z
  .strictObject({
    id: LessonIdSchema,
    level: LevelSchema,
    position: z.number().int().positive(),
    kind: LessonKindSchema,
    topic: TopicSchema.nullable(),
    theme: ThemeSchema.nullable(),
    title: LessonTitleSchema,
    summary: LessonSummarySchema,
    ready: z.boolean(), // Luca, #196
    status: LessonStatusSchema,
    score: ScoreSchema.nullable(),
    day: CourseDaySchema.nullable(),
    finishedAt: z.iso.datetime().nullable(),
  })
  .refine(hasItsClassification, CLASSIFICATION_ISSUE)
  .refine(
    (card) => [card.score, card.day, card.finishedAt].every((field) => (field === null) === (card.score === null)),
    { message: 'score, day and finishedAt are all null or all set', path: ['score'] },
  )
  .refine((card) => card.status === statusOf(card.score), {
    message: `status must follow the score: none is todo, ${LESSON_PASS_MARK} or more is done, less is failed`,
    path: ['status'],
  });
```

- **Strict**, on purpose: the `Lesson` row in the database also stores the brief and the lesson
  content. If a service ever sends the card with its brief, the parse fails instead of shipping that
  data to every list page.
- **Nullable, never optional**: every key is always there; "no value" is `null`. The web never has
  to ask whether a key is missing or empty.
- The two last refines make **impossible cards impossible**: a score without a day, or `done` with
  a score of 55. `statusOf` is the single rule: no score is `todo`, 70 or more is `done`, less is
  `failed`.
- Title and summary reuse the outline's text schemas, so the API accepts no title the files would
  reject.

The API parses every card, today page and lessons page with these schemas **before** it answers
(`lessons.service.ts`, not mine): a bug in a service becomes a 500 on our side, not a broken page.

### 3.7 The query of the all lessons page

```ts
function commaList<const T extends readonly [string, ...string[]]>(values: T) {
  const allowed = new Set<string>(values);
  return z
    .union([z.string(), z.array(z.string())]) // the array: Endrit, #128
    .transform((list) => (Array.isArray(list) ? list.join(',') : list))
    .transform((list) => [
      ...new Set(list.split(',').map((value) => value.trim())
        .filter((value): value is T[number] => allowed.has(value))),
    ])
    .catch([]);
}

export const LessonQuerySchema = z.object({
  q: z.string()
    .transform((q) => [...q.trim()].slice(0, LESSON_QUERY_MAX).join('').trim())
    .catch(''),
  status: commaList(LESSON_ROW_STATUSES),
  kind: commaList(LESSON_KINDS),
  // ...
  sort: z.enum(LESSON_SORTS).catch('position'),
  // Digits only: Number() would read 0x10 as 16 and 1e2 as 100.
  page: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1)).catch(1),
});
```

- The URL is typed by people. **Nothing here ever fails**: every field has a `.catch` default, an
  unknown value in a list is dropped. The API and the page parse the same URL with the same schema,
  so they always agree on what is shown.
- `[...q]` splits by **code point**, not by UTF-16 unit, so cutting at 100 never cuts an emoji in
  half. Trim again after the cut, in case the cut ends on a space.
- `page` uses a regex before `Number()` because `Number('0x10')` is 16 and `Number('1e2')` is 100.
- Lists are comma separated because `apiGet` sets each key once (`apps/web/lib/api/api.ts`).

### 3.8 The content checks

`outline-files.spec.ts` reads every `content/outlines/*.json` and runs, **for each file**:

```ts
it('has exactly as many entries as its level has lessons', () => {
  if (!outline) return;
  expect(outline.entries.length, name).toBe(LESSONS_PER_LEVEL[outline.level]);
});

it('has exactly as many lessons of each kind as its language and level plan', () => {
  if (!outline) return;
  const offenders = LESSON_KINDS.flatMap((kind) => {
    const count = outline.entries.filter((entry) => entry.kind === kind).length;
    const expected = KIND_COUNTS[outline.lang][outline.level][kind];
    return count === expected ? [] : [`${kind}: ${count}, expected ${expected}`];
  });
  expect(offenders, name).toEqual([]);
});

// Spec fixtures use `<lang>-test-` ids and delete them after each run (#79),
// so an authored lesson with that prefix would be wiped with them.
it('uses no id with the reserved <lang>-test- prefix', () => { /* ... */ });
```

plus "matches the schema" and "is named after the language and level it declares". Then across all
files: no id used twice within a language (ids are permanent). `describeIssues` turns a Zod path
into `entries.12 (fr-greetings).theme: ...`, with the id, so the author finds the line.

`if (!outline) return;`: when the schema fails, only the schema test fails, not five tests with the
same cause.

`lesson-files.spec.ts` started (#103) as the same kind of check for my draft files. Endrit rewrote it
in #142 to call his `validateLesson` on each brief and lesson file. What it checks today is described
in the file header; the test that is mine there ("the lessons with files are its first entries, with
no gap", #171) belongs to [ready-flag-and-french-a1/](../ready-flag-and-french-a1/README.md).

### 3.9 #114: the rename

In #103 the written lesson files were `LessonFileSchema` with `LessonEntrySchema`. They held only a
title, a summary and a brief, not exercises, so the name promised too much. #114 renamed them to
`LessonDraftFileSchema` and `LessonDraftEntrySchema` (the file's array to `drafts`), next to the
existing `LessonDraftSchema`, and updated the data model page. These schemas were removed later by
Endrit in #142, when the real lesson files came from the prototype. The commitlint change in #114 is in
[dev-tooling/](../dev-tooling/README.md).

---

## 4. Diagrams

### Who reads the contracts

```mermaid
flowchart LR
  subgraph shared["@ft/shared: schemas/lesson.ts (mine)"]
    C[constants and KIND_COUNTS]
    O[LessonOutlineFileSchema]
    A[LessonCard, Today, LessonQuery, LessonPage, FinishResult]
    F[foldText]
  end
  files[(content/outlines/*.json)] --> spec[outline-files.spec.ts]
  O --> spec
  C --> spec
  O --> seed[prisma/seed.ts]
  files --> seed
  seed --> db[(Lesson table)]
  db --> svc[lessons.service.ts]
  A --> svc
  svc -->|JSON checked before it leaves| web[web: apiGet + same schema]
  A --> web
  F --> search[lesson-search.ts]
  F --> spec
```

### What happens to one outline file in CI

```mermaid
flowchart TD
  R[read the JSON] -->|not JSON| E1[fail: file is not valid JSON]
  R --> P[LessonOutlineFileSchema.safeParse]
  P -->|issues| E2[fail: list each issue as entries.N id.field]
  P -->|ok| N{file name = lang-level.json?}
  N -->|no| E3[fail]
  N -->|yes| T{entries = LESSONS_PER_LEVEL?}
  T -->|no| E4[fail]
  T -->|yes| K{each kind = KIND_COUNTS?}
  K -->|no| E5[fail: grammar 47, expected 48]
  K -->|yes| X{an id starts with lang-test-?}
  X -->|yes| E6[fail]
  X -->|no| OK[pass, then the cross-file checks]
```

### The card rules

```mermaid
flowchart LR
  S{score} -->|null| N[day = null, finishedAt = null, status = todo]
  S -->|0..69| F[day and finishedAt set, status = failed]
  S -->|70..100| D[day and finishedAt set, status = done]
```

---

## 5. A concrete example

**Someone adds a line to `content/outlines/fr-a1.json`** by hand, with two mistakes: a `topic` on a
functions lesson, and a space at the end of the title.

```json
{ "id": "fr-greetings", "kind": "functions", "topic": "pronouns",
  "workingTitle": "Saluer ", "intent": "..." }
```

1. `LessonOutlineEntrySchema` runs. `strictObject` accepts the keys (all are listed).
2. `workingTitle` fails: `must not start or end with whitespace`.
3. The refine `hasItsClassification` fails (functions needs a theme and no topic): `grammar needs a
   topic and no theme, other kinds a theme and no topic`, on the path `kind`.
4. The file now has 121 entries, so "has exactly as many entries as its level has lessons" would
   fail too, but it is skipped because the schema test already failed.
5. CI is red and the message points at `entries.N (fr-greetings).workingTitle` and `.kind`.

I ran the two checks above on this entry: these are the exact messages.

**A service bug on the API side.** A service builds a card with `score: 55, status: 'done'`.
`LessonCardSchema.parse` throws with `status must follow the score: none is todo, 70 or more is done,
less is failed`. The API answers 500 instead of showing a failed lesson as done.

**A hand-edited URL.** `/learn/fr/lessons?q=  Mädchen  &status=done,foo&status=soon&page=0x10&sort=random`
parses to `q: "Mädchen"`, `status: ["done", "soon"]`, `page: 1`, `sort: "position"`. No error page.

---

## 6. Tests

```bash
# The schema tests (65)
pnpm --filter @ft/shared exec vitest run src/schemas/lesson.test.ts

# The content checks over every file of content/ (545 tests today).
# They import the built @ft/shared, so build it first.
pnpm --filter @ft/shared build
pnpm --filter @ft/api exec vitest run src/lessons/outline-files.spec.ts src/lessons/lesson-files.spec.ts

# Who wrote which line of lesson.ts (the list in section 2)
git blame origin/main -- packages/shared/src/schemas/lesson.ts
```

Both run in CI with the rest (`make ci`).

What `lesson.test.ts` checks (mine, from #103):

- every row of `KIND_COUNTS` sums to `LESSONS_PER_LEVEL` with every kind above 0, and the tables of #77
  cell by cell;
- `LessonIdSchema` accepts `<lang>-<words>` and rejects the rest;
- `foldText` on umlauts, accents, ß, œ, æ;
- the outline entry: topic or theme, unknown field, untrimmed and invisible characters, the length
  limits; the outline file: an id of another language, a duplicate id, the example of issue #77;
- the card: never started and started, no brief, null not absent, status follows score, the three
  fields together;
- the query: defaults, `q` cut by code point, `page` from digits only, unknown values dropped;
- the today page, the lessons page and the finish result (first versions).

---

## 7. Concepts to be able to explain

- **One source of truth**: a `const` array gives the Zod enum and the TypeScript type.
- **Validate at the boundary**: content files in CI, API answers before they leave, URL parameters
  when they come in.
- **Reject, do not repair** (untrimmed text) for files, versus **fall back, do not fail**
  (`.catch`) for URLs. Both are deliberate: files must be canonical; a URL must never break a page.
- **Nullable vs optional**, and why the API always sends every key.
- **Refines for rules between fields**, and the error `path` that points at the line to fix.
- **Unicode**: NFC/NFD, combining marks, code points vs UTF-16 units, invisible characters.
- **Making impossible states impossible**: the card refines.
- **Stable ids**: why no level in the id, why `<lang>-test-` is reserved.

---

## 8. Possible questions at the defence

**Q1. Why put the schemas in `packages/shared` and not in the API?**
Because the API, the web, the seed, the tests and the scripts all need them. One package means one
definition: if a field changes, TypeScript shows every place that breaks.

**Q2. Why Zod and not only TypeScript types?**
Types disappear at run time. A JSON file or an HTTP answer is not checked by TypeScript. Zod checks
the real value and gives the type with `z.infer`, so the type and the check cannot drift apart.

**Q3. Why reject a title with a trailing space instead of trimming it?**
If the parser trimmed it, the file and the database would differ, and nobody would fix the file. The
rule was in issue #77 (Victor). I added the invisible characters `trim()` cannot see.

**Q4. And why does the query schema never fail?**
The opposite case: a URL is typed or edited by people. A wrong value should give the default view,
not an error page. Since the API and the page parse it with the same schema, they agree.

**Q5. Why exact counts per kind and not percentages?**
I first used shares and changed to exact numbers in the review. With exact numbers the check has no
rounding, and an author knows exactly what to add: "grammar: 47, expected 48".

**Q6. Why no level in the lesson id?**
The id is the primary key and results point at it. If the level were in it, moving a lesson to
another level would change its id and orphan the results.

**Q7. What is the `<lang>-test-` rule for?**
The API's spec fixtures create lessons with `fr-test-...` ids and delete everything with that prefix
after each run (#79). A real lesson with that prefix would be deleted by the tests.

**Q8. Why is `LessonCardSchema` strict, and why the refines?**
Strict: a card that carries extra data (like the brief) fails the parse instead of leaking. Refines:
a card where `status` disagrees with `score`, or `day` is set without a score, is a bug; the schema
refuses it before the browser sees it.

**Q9. How does `foldText` turn `Mädchen` into `madchen`?**
NFD splits `ä` into `a` + a combining diaeresis, and the regex `\p{M}` removes all combining marks.
`ß`, `œ`, `æ` are not split by NFD, so they are replaced by hand first.

**Q10. Why `[...q]` before `slice`?**
A string's `slice` counts UTF-16 units; an emoji is two. `[...q]` makes an array of code points, so
the cut never splits one.

**Q11. What did #114 change?**
A rename: the written lesson files only held a brief, not a lesson, so `LessonFile` became
`LessonDraftFile`. Those schemas were removed later when Endrit ported the real lesson format (#142).

**Q12. Is `lesson-files.spec.ts` yours?**
I created it, but most of what it checks today is Endrit's (#142, #208). Mine there: the frame and
the "first entries, with no gap" test from #171.
