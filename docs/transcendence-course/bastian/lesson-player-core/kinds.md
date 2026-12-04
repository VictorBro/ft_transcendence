# The kind modules: `kinds/*.ts`

> Part of [lesson-player-core](README.md). PR **#174** (all the modules), small additions in **#192**
> (`typeSkipsFeedbackWhenRight`) and **#197** (the order of the functions roles).
> Folder: [kinds/](../../../../packages/shared/src/lessons/player/kinds/).
> Mine: `kind.ts`, `index.ts`, `grammar.ts`, `vocabulary.ts`, `functions.ts`, `reading.ts`,
> `contentFile.ts`, and [readingPlan.ts](../../../../packages/shared/src/lessons/player/readingPlan.ts).
> **Not mine:** Endrit (#203) changed reading's `start` to send the key word count and two doc
> comments of `StartFacts` in `kind.ts`. The lesson builders they call,
> [vocabularyLesson.ts](../../../../packages/shared/src/lessons/domain/vocabularyLesson.ts) and the
> duration code in [functionsLesson.ts](../../../../packages/shared/src/lessons/domain/functionsLesson.ts),
> are **Endrit's** (#142, #162). I only added `expressionDisplay` and `functionsTerms` to
> `functionsLesson.ts` in #174 (ported back from the prototype).

---

## 1. What it is for

There are four kinds of lesson: **grammar**, **vocabulary**, **functions** (phrases for a situation,
with a dialogue) and **reading**. They share most of the player: the plan, the score, the attempt,
the outline. But each kind has its own item types, and a few rules of its own.

The easy way would be `if (kind === 'grammar') ... else if ...` in every shared file. I did the
opposite: each kind has **one module**, an object with the same set of functions (the **hooks**).
The shared files (`plan.ts`, `outline.ts`, `score.ts`) only call these hooks. They never test the
kind. A fifth kind adds one file and one line in `index.ts`.

### Technical words

| Word | Plain meaning |
| --- | --- |
| **Kind** | The type of a lesson: grammar, vocabulary, functions or reading. |
| **Module** (here) | One object per kind that answers the same questions in its own way. |
| **Hook** | One of those questions: a function the shared code calls, like `units` or `section`. |
| **Interface** | A TypeScript description of the shape an object must have. `KindModule` is one. |
| **Generic** (`<B, C, I>`) | A type with blanks. `KindModule<GrammarBrief, GrammarContent, GrammarItem>` fills them for grammar. |
| **Mapped type** | A type built from a list: "one entry for each item type of this kind". |
| **Trait** | A rule of one item type that is not a unit, for example "skip the feedback when right". |
| **Brief** | The short description of a lesson (words, roles, situation). Written first. |
| **Content file** | The full lesson (steps, pages, items). Grammar, functions and reading have one; vocabulary is built from the brief. |
| **Unit** | One scored answer (see [plan-and-score.md](plan-and-score.md)). |
| **Presentation item** | An item with nothing to answer: an explanation, flashcards, a dialogue, a document. |
| **Plurale tantum** | A noun used only in the plural (`des lunettes`). |

---

## 2. The code, piece by piece

### 2.1 The interface: what a kind must answer

In plain words: every kind must say how to get its playable lesson, how to turn its items into units,
whether to reorder pages, the rules of each item type, how the outline groups its pages, what the
start page shows, and how the exam is split in the results.

```ts
// kinds/kind.ts
export interface KindModule<B extends Brief = Brief, C extends LessonContent = LessonContent, I extends Item = Item> {
  content: (brief: B, content: C | null) => C;
  units: (brief: B, content: C, motherTongue: Locale) => UnitBuilder<I>;
  arrange: (pages: PlanPage[]) => PlanPage[];
  traits: { [T in I['type']]: ItemTraits<Extract<I, { type: T }>> };
  section: (page: PlanPage, plan: LessonPlan) => { key: string; title?: LocalizedText };
  pointTitle: (page: PlanPage) => LocalizedText;
  start: (brief: B, plan: LessonPlan) => StartFacts;
  examPart: (page: PlanPage) => ExamPart | undefined;
}
```

| Hook | Who calls it | What it answers |
| --- | --- | --- |
| `content` | `buildPlan` | The playable lesson: the content file, or one built from the brief. |
| `units` | `buildPlan` | For each item, its units. `UnitBuilder` gets the item and an `id()` helper that makes `<pageId>/<itemId><suffix>`. |
| `arrange` | `buildPlan` | Reorders, drops or replaces pages once the units exist. |
| `traits` | `index.ts` | For each item type: what must be revealed, and whether a right page skips its feedback. |
| `section` | `lessonOutline` | Which outline section a page before the exam belongs to. |
| `pointTitle` | `lessonOutline` | The title of a presentation page in the outline. |
| `start` | `lessonOutline` | The facts on the lesson page: number of words, new verbs, situation, roles. |
| `examPart` | `lessonResults` | For a split exam: is this page the translation, the replies or the dialogue? |

`traits` is a **mapped type**: `{ [T in I['type']]: ... }` means "one key for every item type of this
kind". If a kind forgets one type, TypeScript does not compile.

The `units` hooks all end in a `switch (item.type)` with one `case` per type. The function must return
`PlanUnit[]`, so a missing case is also a compile error ("not all code paths return a value").

Two small helpers sit next to the interface:

```ts
// kinds/kind.ts
export const answers = (skipFeedbackWhenRight: boolean) => ({ reveals: () => [], skipFeedbackWhenRight });

export function known<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`${what} is not in the lesson`);
  return value;
}
```

`known` is used when an item names a word, a role or a key word by id. If the brief does not have it,
the plan **throws**. The old prototype fell back to the id itself, which would reach the browser as
text (`"w-cafe"`). The lesson validators already refuse such a lesson, so a throw means a real bug.

`contentFile` does the same for the content file:

```ts
// kinds/contentFile.ts
export function contentFile<C extends LessonContent>(brief: Brief, content: C | null): C {
  if (!content) throw new Error(`Lesson ${brief.id} has no content file`);
  return content;
}
```

### 2.2 The registry: `index.ts`

In plain words: one map from kind to module. It is the **only** place that knows which module goes
with which kind.

```ts
// kinds/index.ts
const KINDS = { vocabulary, grammar, functions, reading } as const;

export function kindModule(kind: SupportedKind): KindModule {
  return KINDS[kind] as unknown as KindModule;
}
```

The cast `as unknown as KindModule` is needed because each module is typed for its own kind
(`KindModule<GrammarBrief, ...>`), and the map holds four different types. It is safe because
`buildPlan` only ever gives a module the lesson it was picked for.

Three helpers read the traits:

```ts
// kinds/index.ts
export function itemTraits(item: Item): ItemTraits { /* looks the type up in every module, throws if none */ }

export function typeSkipsFeedbackWhenRight(type: string): boolean { /* same, by type only; false if unknown */ }

export function skipsFeedbackWhenRight(page: PlanPage): boolean {
  return page.role === 'practice' && page.items.length > 0 &&
    page.items.every((item) => itemTraits(item).skipFeedbackWhenRight);
}
```

- `skipsFeedbackWhenRight(page)`: a practice page where every answer is right goes straight on with
  a green flash. Showing the feedback would only repeat the answers. This is true for boards and items
  with one answer. A page with several answers per item (a gender table) keeps its feedback.
- `typeSkipsFeedbackWhenRight(type)` (added in #192): the browser has only the page view, never the
  item, so it asks by type. `player.tsx` uses it (see [lesson-player-web](../lesson-player-web/README.md)).
- `requiredReveals(page)`: what must be turned or shown before Continue (the cards of a flashcard item,
  the dialogue lines after the first). **Note:** on main today only `plan.test.ts` calls it. The
  browser holds Continue inside the flashcard and dialogue components itself.

### 2.3 Grammar

In plain words: each teaching block has an explanation, then exercises. Grammar uses the content file
as it is. Most item types become units; the explanation and the feedback placeholder have none.

```ts
// kinds/grammar.ts
units: (_brief, _content, motherTongue) => (item, id) => {
  const base = { itemId: item.itemId, itemType: item.type };
  switch (item.type) {
    case 'grammar_gap_choice':
      return [{ ...base, kind: 'choice', id: id(), prompt: { before: item.before, after: item.after },
        options: item.choices.map((c) => ({ id: c.choiceId, text: c.text, lang: 'learning' })),
        correct: [item.answerChoiceId], /* ... */ }];
    // ...
    case 'grammar_explanation':
    case 'production_feedback_placeholder':
      return NO_UNITS;
  }
},
```

| Item type | Units | Unit kind |
| --- | --- | --- |
| `grammar_person_matching` | one per row (`id('/<person>')`) | `choice`; a form shared by several persons (*je parle*, *il parle*) is right for each of them |
| `grammar_pronoun_form_match` | one per row | `choice`; every token whose text is in `validForms` is right |
| `grammar_pronoun_form_typing` | one per row | `text` |
| `grammar_gap_choice` | one | `choice` |
| `grammar_gap_typing` | one | `text` |
| `grammar_word_order` | one | `order` (built by `wordOrder`) |
| `grammar_error_spotter` | one | `spot`; the answer is the sentence with the wrong word corrected |
| `grammar_explanation`, `production_feedback_placeholder` | none | |

`arrange` turns the page of the feedback placeholder into the **discussion page**, and keeps its
planned time:

```ts
// kinds/grammar.ts
arrange: (pages) => {
  const [label, instructions] = PLAYER_COPY.discussion;
  return pages.map((page) =>
    page.items.length > 0 && page.items.every((it) => it.type === 'production_feedback_placeholder')
      ? playerPage('discussion', page.pageId, page.stepId, label, instructions, page.estimatedDurationS)
      : page);
},
```

Outline: one section per teaching block (`page.blockId`), named by its first step. A presentation
point takes the heading of the explanation. The start page lists the brief's `newVerbs`.

### 2.4 Vocabulary

In plain words: vocabulary has **no content file**. The lesson is built from the brief by Endrit's
`vocabularyLesson`. Then I change two things for the player:

1. **No listening.** The listening choices and the dictation are taken out, with the pages and steps
   they leave empty. The exam is the translation only.
2. **Intro, then its cards.** Each group's introduction is followed by that group's flashcards:
   intro 1, cards 1, intro 2, cards 2...

```ts
// kinds/vocabulary.ts
content: (brief) => withoutListening(vocabularyLesson(brief)),
arrange: interleave,
```

```ts
// kinds/vocabulary.ts
function interleave(pages: PlanPage[]): PlanPage[] {
  const intros = pages.filter(isIntro);
  const cards = pages.filter(isCards);
  const merged = Array.from({ length: Math.max(intros.length, cards.length) }, (_, n) => [intros[n], cards[n]])
    .flat()
    .filter((p): p is PlanPage => !!p);
  let next = 0;
  return pages.map((p) => (isIntro(p) || isCards(p) ? merged[next++] : p));
}
```

The last line is the trick: only the **places** of intro and card pages are refilled, in the new
order. Every other page keeps its place. (This was a review fix in #174.)

| Item type | Units |
| --- | --- |
| `vocabulary_matching` | one `choice` per word; the options are the mother-tongue labels |
| `vocabulary_gender_select` | one `choice` per row; options from `genderOptions(lang)`; carries `form` and `translation` for the feedback |
| `vocabulary_typed_gap` | one `text`; the prompt shows the translation |
| `vocabulary_translation_exam` | one `text`; for a noun, also `noun: { genders, pluraleTantum }` |
| listening, introduction, flashcards | none |

For the translation exam, a noun is a **plurale tantum** when the brief says `number: 'plural'`. A
noun with an `articleException` gets no `noun` field.

Outline: one section per group (found from the first target id of the page), then one "Exercises"
section. The start page shows the number of words.

### 2.5 Functions

In plain words: flashcards and a model dialogue, then exercises, then an exam in up to three parts.
Each part is shown on its own in the results.

`units` first builds lookups from the brief. `functionsTerms(brief)` maps every expression and word id
to the text the player shows (an open expression gets " …": *Je voudrais …*).

```ts
// kinds/functions.ts
const terms = functionsTerms(brief);
const term = (id: string) => known(terms.get(id), `Expression or word ${id}`);
const line = (context: { roleId: string; text: string }) => `${roleLabel(context.roleId)}: ${context.text}`;
```

| Item type | Units |
| --- | --- |
| `function_gender_select` | one `choice` per noun (other words are skipped) |
| `function_matching` | one `choice` per pair |
| `function_word_order` | one `order`; an exam reply keeps its `distractors`; the other role's line is the prompt |
| `function_translation_exam` | one `text`; a noun taught with `des` is a plurale tantum (`/^des\s/iu`) |
| `function_listening_choice` | one `choice`; `speak` holds the line that is read aloud |
| `function_dialogue_gap_choice` | one `choice`; a gap takes the expression **without** " …" |
| `function_dialogue_gap_typing` | one `text` per gap line of the exam dialogue |
| `function_flashcards`, `function_dialogue` | none |

`examPart` looks at the item types of an exam page. Only a page with **one** type gets a part:

```ts
// kinds/functions.ts
examPart: (page) => {
  const types = new Set(page.units.map((u) => u.itemType));
  if (types.size !== 1) return undefined;
  if (types.has('function_translation_exam')) return 'translation';
  if (types.has('function_dialogue_gap_typing')) return 'dialogue';
  return types.has('function_word_order') ? 'replies' : undefined;
},
```

`start` (changed in #197) orders the roles **as they first speak** in the model dialogue. The first
speaker stays on the left, in the model dialogue and in the exam dialogue.

```ts
// kinds/functions.ts
const first = dialogue?.type === 'function_dialogue' ? dialogue.lines[0]?.roleId : undefined;
const roles = [...brief.roles].sort((a, b) => Number(b.id === first) - Number(a.id === first));
```

`Number(true)` is 1, so the first speaker sorts to the front. The other role keeps its place.

Outline: `section: (page) => ({ key: page.role })`, so two sections before the exam: what is presented,
then the exercises. They have no title, so the outline joins the point titles with " · ".

### 2.6 Reading

In plain words: the key words (flashcards, matching), the main document (skim, details, order), then
the exam on a second document. The units are built in `readingPlan.ts` (`readingUnits`), with the same
`known` checks.

```ts
// kinds/reading.ts
const KEYWORD_STEPS = new Set(['flashcards', 'matching']);

section: (page) =>
  KEYWORD_STEPS.has(page.stepId)
    ? { key: 'keywords', title: PLAYER_COPY.keywords }
    : { key: 'document', title: PLAYER_COPY.document },
start: (brief) => ({ words: brief.keywords.length }),
```

The start page never shows the **situation** or the **genre** of the document. The skim question asks
"why does she write?", and the situation answers it ("to tell her readers about her three days in
Marseille"). In #174 I sent nothing; Endrit (#203) first added the situation, then took it out again
for this reason and kept only the key word count.

The document page keeps its feedback (`answers(false)`): the feedback points back into the text.

---

## 3. Diagrams

### 3.1 Who calls which hook

```mermaid
flowchart LR
  subgraph shared["shared files (never test the kind)"]
    P["plan.ts<br/>buildPlan"]
    O["outline.ts<br/>lessonOutline"]
    S["score.ts<br/>lessonResults"]
    W["web player.tsx"]
  end
  I["kinds/index.ts<br/>kindModule, itemTraits"]
  subgraph modules["one module per kind"]
    G["grammar.ts"]
    V["vocabulary.ts"]
    F["functions.ts"]
    R["reading.ts → readingPlan.ts"]
  end
  P -->|"content, units, arrange"| I
  O -->|"section, pointTitle, start"| I
  S -->|"examPart"| I
  W -->|"typeSkipsFeedbackWhenRight"| I
  I --> G & V & F & R
  V -.->|"builds lesson"| VL["domain/vocabularyLesson.ts (Endrit)"]
  F -.->|"functionsTerms"| FL["domain/functionsLesson.ts"]
```

### 3.2 Does a right practice page skip its feedback?

```mermaid
flowchart TD
  A["page answered"] --> B{"role is practice?"}
  B -->|"no"| K["show feedback"]
  B -->|"yes"| C{"has items?"}
  C -->|"no"| K
  C -->|"yes"| D{"every item type has<br/>skipFeedbackWhenRight?"}
  D -->|"no (e.g. gender table)"| K
  D -->|"yes"| E{"every answer right?"}
  E -->|"no"| K
  E -->|"yes"| F["green flash, next page"]
```

### 3.3 The vocabulary pages before and after

```mermaid
flowchart LR
  subgraph before["after vocabularyLesson, no listening"]
    b1["intro 1"] --> b2["intro 2"] --> b3["cards 1"] --> b4["cards 2"] --> b5["matching"]
  end
  subgraph after["after interleave"]
    a1["intro 1"] --> a2["cards 1"] --> a3["intro 2"] --> a4["cards 2"] --> a5["matching"]
  end
  before --> after
```

The real page order depends on `vocabularyLesson`; the diagram only shows the rule (the test
"interleaves the introduction and flashcards of several groups" checks it).

---

## 4. A concrete example: `fr-telling-about-your-weekend`

A French A2 functions lesson. Brief: roles `lea` (Léa) then `marc` (Marc), five expressions, no words.
Content file: flashcards, a 10-line dialogue, matching, 5 gap pages, 5 word-order pages, 5 listening
pages, and an exam step with two pages.

1. `kindModule('functions')` returns the functions module.
2. `content` returns the content file (`contentFile`, it exists).
3. `units`:
   - `cards-expressions` and `dialogue` give no units, so they are **presentation** pages.
   - Each gap, word-order and listening page gives one unit, so they are **practice** pages.
   - `exam-replies-1` has 4 `function_word_order` items: 4 `order` units, with distractors.
   - `exam-dialogue` has one `function_dialogue_gap_typing` item with 8 lines, 5 of them with a gap:
     5 `text` units, ids `exam-dialogue/<itemId>/<gapId>`.
4. `arrange` returns the pages as they are. Then `buildPlan` adds the discussion and exam info pages.
5. Traits:
   - The flashcards' reveals are the 5 expression ids. The dialogue's are `line-2` to `line-10` (9 ids).
   - A gap, word-order or listening page that is all right skips its feedback.
6. Outline:
   - Section key `presentation`: "Flashcards · Dialogue".
   - Section key `practice`: "Matching · Dialogue gaps · Word order · Listening".
   - Then the exam section.
7. `start`: line 1 of the dialogue is spoken by `marc`, so the roles become **Marc, Léa**, although the
   brief lists Léa first. The situation is shown too.
8. Results: `examPart(exam-replies-1)` is `replies`, `examPart(exam-dialogue)` is `dialogue`. They
   are two separate parts in the results.

---

## 5. Tests

```bash
pnpm --filter @ft/shared exec vitest run src/lessons/player/plan.test.ts src/lessons/player/outline.test.ts
```

| Test | What it checks about the kinds |
| --- | --- |
| [plan.test.ts](../../../../packages/shared/src/lessons/player/plan.test.ts) | Vocabulary built from the brief, groups interleaved, other pages keep their place, no listening; a missing word id throws; a missing content file throws; grammar's placeholder becomes the discussion page; unit kinds per kind; plurale tantum in vocabulary and functions; exam replies keep distractors; "the kind traits" block (skip feedback, by type, reveals). |
| [outline.test.ts](../../../../packages/shared/src/lessons/player/outline.test.ts) | The sections of each kind; roles ordered by first speaker; reading shows the key word count and neither genre nor situation. |

---

## 6. Concepts to be able to explain

- **Polymorphism without classes**: four objects with the same shape, picked by a map.
- **Open/closed**: the shared files are closed for change; a new kind is added, not edited in.
- **Compile-time completeness**: mapped `traits` and the exhaustive `switch` make a missing item type a
  compile error.
- **Fail fast**: `known` and `contentFile` throw instead of sending ids as text.
- **Generics and the one cast**: why `as unknown as KindModule` is needed and why it is safe.
- **Keep answers off the page**: reading's start facts.

---

## 7. Possible questions at the defence

**Q: Why one module per kind and not `if (kind === ...)`?**
A: The checks would be spread over `plan.ts`, `outline.ts` and `score.ts`. Adding a kind would mean
finding them all. With modules, a kind is one file plus one line in `KINDS`.

**Q: What happens if a new item type is added to grammar but not to the module?**
A: It does not compile. `traits` must have a key for each type, and the `switch` in `units` must return
for each type.

**Q: Why the cast `as unknown as KindModule` in `kindModule`?**
A: Each module has its own generic types, so the map has four different types. The cast lets callers
use one common type. It is safe because `buildPlan` gives a module only its own kind's lesson.

**Q: Why does vocabulary not have a content file?**
A: Its lesson is fully built from the brief by `vocabularyLesson` (Endrit's). I only take out the
listening and reorder the pages.

**Q: Why no listening in vocabulary?**
A: We decided the player would not have listening for vocabulary. The exam is translation only.
`plan.test.ts` checks that no lesson has a vocabulary listening item.

**Q: Why does `interleave` refill only some places?**
A: So that every page that is not an intro or a card stays where the author put it. This came from a
review of #174.

**Q: Why does the reading start page not show the situation?**
A: It answers the skim question. The outline reaches the browser before the attempt starts.

**Q: When does a right page skip its feedback?**
A: Only on a practice page where every item has `skipFeedbackWhenRight`. Boards and one-answer items
do. A gender table has several answers per item, so its feedback stays.

**Q: Why are the functions roles sorted?**
A: So the first speaker of the model dialogue is always on the left, in the dialogue and in the exam.
Before #197 they came in brief order.

**Q: Why throw on a missing id instead of a fallback?**
A: A fallback would show `w-cafe` to a learner. The validators already refuse such lessons, so a throw
points to a real bug.
