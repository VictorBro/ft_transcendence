# The plan and the score: `plan.ts`, `score.ts`, `outline.ts`

> Part of [lesson-player-core](README.md). PR **#174** (and a small change in #175).
> Files: [plan.ts](../../../../packages/shared/src/lessons/player/plan.ts),
> [score.ts](../../../../packages/shared/src/lessons/player/score.ts),
> [outline.ts](../../../../packages/shared/src/lessons/player/outline.ts),
> [motherTongue.ts](../../../../packages/shared/src/lessons/player/motherTongue.ts),
> [articleHint.ts](../../../../packages/shared/src/lessons/player/articleHint.ts). All mine.

---

## 1. What it is for

A lesson file is written for **authors**: steps, pages, items. Each item type has its own shape (a
gap has `before`, `after` and `accepted`; a matching board has `pairs`...). To score answers, we need
something simpler and the same for every item: a list of **answers to give**, each with its key.

That is the **plan**: the lesson as a flat list of pages, and on each page a list of **units**. One
unit = one answer = 0, ½ or 1 point. Then the **score** is easy: add the points.

### Technical words

| Word | Simple explanation |
|---|---|
| **Unit** | One answer to give. Four kinds: `text` (typed), `choice` (one option), `order` (tokens in order), `spot` (find the wrong word and correct it). |
| **Accepted answers** | The list of answers that count as right for a typed unit (`{ answers: ['il'] }`). The first one is the "teaching answer". |
| **Mother tongue** | The language of the native prompts and explanations for this attempt. |
| **Unicode normalisation** | The same letter can be stored in two ways: `é` as one character (NFC) or as `e` + an accent mark (NFD). Normalising picks one form so a comparison works. |
| **Ligature / digraph** | `œ` written as `oe`, `ä` as `ae`, `ß` as `ss`. |
| **Plurale tantum** | A noun that only exists in the plural, like "des ciseaux" (scissors). |
| **Outline** | The list of sections and points of a lesson, shown on the start page and in the sidebar. |

---

## 2. The code, piece by piece

### 2.1 The shapes: a page and a unit

```ts
export type PageRole = 'presentation' | 'practice' | 'discussion' | 'examIntro' | 'exam';

export type PlanUnit =
  | (UnitBase & { kind: 'text'; accepted: AcceptedAnswers; noun?: NounGender })
  | (UnitBase & { kind: 'choice'; options: Option[]; correct: string[] })
  | (UnitBase & { kind: 'order'; tokens: Option[]; acceptedOrders: string[][]; distractors?: string[] })
  | (UnitBase & {
      kind: 'spot';
      tokens: Option[];
      faultyTokenId: string;
      correction: { mode: 'type' | 'select'; accepted: AcceptedAnswers; choices: string[] };
    });
```

- `PlanUnit` is a **discriminated union**: the field `kind` tells which shape it is. TypeScript then
  knows, inside `case 'choice':`, that `unit.options` exists.
- Every unit also has (in `UnitBase`) an `id` like `<pageId>/<itemId>`, a `prompt`, the teaching
  `answer` and an `explanation` in en, fr and de.
- `correct: string[]` is a list because some choices have several right options. Example: in a
  person matching, "parle" is right for both "je" and "il".

A page has a **role**:

| Role | Meaning | Scored? |
|---|---|---|
| `presentation` | Something to read (an explanation, flashcards). No units. | no |
| `practice` | Exercises, corrected page by page. | yes |
| `discussion` | The page before the exam, where the learner can ask the tutor (Luca's #150 fills it). | no |
| `examIntro` | The info page before the exam. | no |
| `exam` | A timed page, corrected only in the results. | yes |

### 2.2 `buildPlan`: the four steps

```ts
export function buildPlan(lesson: LessonSource, motherTongue: Locale): LessonPlan {
  const kind = kindModule(lesson.brief.kind);
  const content = kind.content(lesson.brief, lesson.content);
  const unitsOf = kind.units(lesson.brief, content, motherTongue);

  let pages: PlanPage[] = [];
  for (const step of content.steps) {
    for (const page of step.pages) {
      const items = page.items as Item[];
      const units = items.flatMap((item) => {
        const id = (suffix = '') => `${page.pageId}/${item.itemId}${suffix}`;
        // ...
        return unitsOf(item, id).map((u) => ({ ...u, ...ruleIds }));
      });
      pages.push({
        index: pages.length,
        pageId: page.pageId,
        // The exam is named the same in every lesson.
        stepLabel: step.role === 'exam' ? PLAYER_COPY.exam : step.label,
        role: step.role === 'exam' ? 'exam' : units.length ? 'practice' : 'presentation',
        timeLimitS: page.timeLimitS,
        // ...
      });
    }
  }
  pages = kind.arrange(pages);
  pages = withExamIntro(withDiscussion(pages));
  pages.forEach((p, n) => (p.index = n));
  // ...
}
```

In plain words:

1. **Ask the kind module** for the playable content (a vocabulary lesson builds it from its brief)
   and for a function that turns each item into units.
2. **Walk every page.** A page with units is `practice`, without units `presentation`, and every page
   of the exam step is `exam`. The exam step always gets the same label ("Final exam").
3. **Let the kind rearrange** its pages (vocabulary interleaves introductions and flashcards).
4. **Add the player's own pages**: a discussion page before the first exam page (unless the kind
   already made one), then the exam info page right before the exam. Number the pages again.

`buildPlan` never says `if (kind === 'grammar')`. Everything kind-specific is in the module (see
[kinds.md](kinds.md)).

### 2.3 Small helpers in `plan.ts`

```ts
export function wordOrder(item) {
  const last = item.acceptedOrders[0].at(-1);
  const stop =
    item.tokens.some((t) => t.tokenId === last && t.text === '.') &&
    item.acceptedOrders.every((o) => o.at(-1) === last)
      ? last
      : undefined;
  // ... the tokens and orders without that full stop
}
```

The full stop that ends every accepted sentence is not a token to place: placing "." last is not a
skill. A `?` or `!`, or punctuation inside the sentence, stays a token.

```ts
export function genderOptions(lang: string): Option[] {
  const genders: Gender[] =
    lang === 'de' ? ['masculine', 'feminine', 'neuter'] : ['masculine', 'feminine'];
  return genders.map((g) => ({ id: g, text: g, lang: 'ui' }));
}
```

Neuter exists only in German. `lang: 'ui'` means the browser shows the word in the interface language
("masculin", "maskulin"...).

### 2.4 The mother tongue

```ts
 *   motherTongue('de', 'fr') → 'de'
 *   motherTongue('fr', 'fr') → 'en'
 *   motherTongue('en', 'en') → 'fr'
export function motherTongue(locale: Locale, lang: Language): Locale {
  return locale !== lang ? locale : SUPPORTED_LOCALES.find((l) => l !== lang)!;
}
```

The native prompts are in the interface language, unless it is the language being learned (a French
interface on the French course would translate French into French). Then it is the first other one.
It is fixed when the attempt starts.

### 2.5 Normalising a typed answer

```ts
export function normalizeAnswer(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[‘’ʼ′`´]/g, "'")
    .replace(/[\s   ]+/g, ' ')
    .trim();
}
```

- `normalize('NFC')`: "é" typed on a Mac and on Windows can be different bytes. NFC makes them equal.
- Every kind of apostrophe becomes `'` (a phone keyboard types `’`).
- Every kind of space (including the no-break spaces French uses before `?`) becomes one space.
- It **keeps** accents and capitals: those are what the half point is about.

### 2.6 Full point, half point, no point

```ts
export function classifyAnswer(response: string, accepted: AcceptedAnswers): Classification {
  const r = normalizeAnswer(response);
  const answers = accepted.answers.map(normalizeAnswer);
  const expected = accepted.answers[0];
  if (r === '') return { outcome: 'unanswered', points: 0, expected };

  const exact = answers.findIndex((a) => a === r);
  if (exact >= 0) return { outcome: 'fully_correct', points: 1, expected: accepted.answers[exact] };

  // An accent is a spelling mistake, also where it makes another word (la, là): half a point.
  const close = answers.findIndex(
    (a) => foldAccents(a) === foldAccents(r) || foldDigraphs(a) === foldDigraphs(r),
  );
  if (close >= 0)
    return { outcome: 'orthography_only', points: 0.5, expected: accepted.answers[close] };
  return { outcome: 'incorrect', points: 0, expected };
}
```

| Typed | Accepted | Outcome | Points |
|---|---|---|---|
| `un café` | `un café` | `fully_correct` | 1 |
| `un cafe` | `un café` | `orthography_only` (accent) | 0.5 |
| `Un café` | `un café` | `orthography_only` (capital) | 0.5 |
| `soeur` | `sœur` | `orthography_only` (ligature) | 0.5 |
| `Strasse` | `Straße` | `orthography_only` (ß) | 0.5 |
| `une café` | `un café` | `incorrect` | 0 |
| (empty) | `un café` | `unanswered` | 0 |

- `foldAccents` lowercases and removes accent marks (NFD splits "é" into "e" + mark, the regex
  `\p{M}` removes the mark).
- `foldDigraphs` also writes `œ` as `oe`, `ä` as `ae`, `ß` as `ss`... A German keyboard-less learner
  can type "Maedchen".
- `expected` is the accepted answer the learner came closest to, so the feedback shows **that** one.

### 2.7 Scoring one unit

```ts
export function scoreUnit(unit: PlanUnit, response: UnitResponse | null | undefined) {
  if (!response || !isAnswered(unit, response))
    // A word spotted with no correction is wrong, not blank: finding the word was half the task.
    return unit.kind === 'spot' && response && 'token' in response && response.token
      ? INCORRECT
      : { outcome: 'unanswered', points: 0 };
  switch (unit.kind) {
    case 'text': { /* classifyAnswer, plus the plurale tantum rule */ }
    case 'choice':
      return right(unit.correct.includes((response as { option: string }).option));
    case 'order': {
      // A repeated word has two tokens: compare the sentences, not the token ids.
      return right(unit.acceptedOrders.some((o) => text(o) === text(order)));
    }
    case 'spot': {
      if (r.token !== unit.faultyTokenId) return INCORRECT;
      // A picked correction is right or wrong; a typed one may have a spelling slip.
      // ...
    }
  }
}
```

- Only **typed** text can get half a point. A choice or an order is right or wrong.
- A word order compares the **sentences**, not the token ids: a sentence with the same word twice
  has two tokens with that text, and either order of them is fine.
- A spot needs the right word **and** the right correction.
- A plurale tantum answered with "des ..." counts only if the gender sent with it is right.

### 2.8 The lesson score

```ts
export function lessonResults(plan: LessonPlan, locked: LockedPoints): LessonResults {
  const units = (role: 'practice' | 'exam') =>
    plan.pages.filter((p) => p.role === role).flatMap((p) => p.units);
  const practice = tally(units('practice'), locked);
  const exam = tally(units('exam'), locked);
  const total =
    practice.possible && exam.possible
      ? (POLICY.practiceWeight * percent(practice) + POLICY.examWeight * percent(exam)) / 100
      : practice.possible
        ? percent(practice)
        : percent(exam);
  // ... one entry per scored step (an exam split in parts gives one per part)
}
```

- Each unit is worth 1 point. A unit not locked counts 0.
- `total = 35 % × practice % + 65 % × exam %`. A lesson with no practice (or no exam) counts the
  other part fully.

Two roundings:

```ts
const exact = (x: number) => Number(x.toFixed(6));
export const roundScore = (total: number) => Math.round(exact(total * 10)) / 10;  // 63.75 → 63.8
export const storedScore = (total: number) => Math.round(exact(total));            // 69.5 → 70
```

`toFixed(6)` first, because floating point is not exact: in a real case of `score.test.ts`
(`fr-ordering-at-a-cafe`, 1/24 in practice and 11.5/12 in the exam) the formula gives
63.74999999999999 instead of 63.75, which would round down to 63.7. The results page shows one
decimal; the database stores a whole number.

### 2.9 The outline

`lessonOutline(plan)` builds what the start page and the sidebar show: the sections (asked from the
kind module), numbered points, minutes per section (at least 1), and one entry per page for the
progress bar. It holds no key, and for a reading lesson neither the genre nor the situation (they
would answer the first question).

---

## 3. Diagrams

### 3.1 `buildPlan`

```mermaid
flowchart TD
  A["{brief, content} from the lesson row"] --> K["kindModule(brief.kind)"]
  K --> C["kind.content: the playable lesson (vocabulary: built from the brief)"]
  C --> W["for each step, for each page"]
  W --> U["kind.units: items become units, ids pageId/itemId"]
  U --> R{"role?"}
  R -->|"exam step"| EX["exam"]
  R -->|"has units"| PR["practice"]
  R -->|"no units"| PS["presentation"]
  EX & PR & PS --> AR["kind.arrange"]
  AR --> D["add the discussion page before the exam, unless the kind made one"]
  D --> I["add the exam info page right before the exam"]
  I --> N["number the pages 0, 1, 2..."]
```

### 3.2 `classifyAnswer`

```mermaid
flowchart TD
  T["typed text"] --> N["normalizeAnswer: NFC, apostrophes, spaces"]
  N --> E{"empty?"}
  E -->|"yes"| UN["unanswered, 0"]
  E -->|"no"| X{"equal to an accepted answer?"}
  X -->|"yes"| FC["fully_correct, 1"]
  X -->|"no"| F{"equal once accents, capitals and digraphs are folded?"}
  F -->|"yes"| OO["orthography_only, 0.5"]
  F -->|"no"| IN["incorrect, 0"]
```

---

## 4. A concrete example: the score of a whole lesson

The test sample lesson `fr-negation-ne-pas` has **25 practice units** and **10 exam units**
(`score.test.ts`, "80 % and 60 % give 67"). A learner gets 20 practice units and 6 exam units right.

1. `practice = { earned: 20, possible: 25 }` → 80 %.
2. `exam = { earned: 6, possible: 10 }` → 60 %.
3. `total = (35 × 80 + 65 × 60) / 100 = (2800 + 3900) / 100 = 67`.
4. `roundScore(67) = 67` on the results page; `storedScore(67) = 67` in `LessonResult`.

With one exam answer "un cafe" instead of "un café", that unit gives 0.5, so the exam is
6.5 / 10 = 65 %, and `total = (2800 + 4225) / 100 = 70.25`, shown as 70.3 and stored as 70.

---

## 5. Possible questions at the defence

**Q: Why one unit per answer and not one per item?**
A: An item can ask several answers (a matching board of 6 rows). With units, every answer is scored
the same way and is worth the same, whatever the item type.

**Q: Why half a point for a missing accent?**
A: The learner knew the word; only the spelling is wrong. Zero would treat "cafe" like a wrong word.
One point would teach that accents do not matter. The value is `POLICY.orthographyCredit = 0.5`.

**Q: Why normalise to NFC before comparing?**
A: "é" can be one character or "e" plus an accent mark. They look the same but are different bytes.
Without NFC, a right answer typed on another keyboard could count as wrong.

**Q: Why does a word order compare sentences and not token ids?**
A: A sentence can use the same word twice (for example "nous nous ..."). Its two tokens have
different ids, but swapping them gives the same sentence, which must be right.

**Q: Why `toFixed(6)` before rounding?**
A: Floating point cannot store some decimals exactly: one real lesson score that should be 63.75 is
computed as 63.74999999999999 and would round down. Cutting to 6 decimals first fixes that, so halves always round up.

**Q: Why is the discussion page added by the player and not written in the lesson files?**
A: It is the same in every lesson, so it belongs to the player. Grammar files already had a
"feedback placeholder" page: the grammar module turns it into the discussion page, keeping its time.

**Q: Why is the mother tongue fixed for an attempt?**
A: The units' prompts and options are built in that language, and the refs depend on the plan. If it
changed mid-attempt, the pages would change under the learner.
