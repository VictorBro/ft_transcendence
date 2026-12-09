# The shared lessons: `packages/shared/src/lessons/`

> This folder explains the code in the [`packages/shared/src/lessons/`](../../../../packages/shared/src/lessons/) folder, in plain English. I ported this code into the project (PR #142: port from Bastian's prototype, `bastian-schnitzler/lesson_prototype@928484d`; PR #162: German and English). What is not mine: in `domain/functionsLesson.ts`, `expressionDisplay` and `functionsTerms` (Bastian, PR #174); in `index.ts`, the `player` and `parseRichText` exports (Bastian, PR #174 and #192) and `isSupportedKind` (Luca, PR #201). The goal: to be able to explain it at the oral, in my own words.
>
> The `player/` sub-folder (the lesson player) is **not** covered here.

## Map of this folder

| File | What you find there |
|---|---|
| [README.md](README.md) | The overview (this file) |
| [schemas.md](schemas.md) | Each Zod schema, field by field |
| [validation.md](validation.md) | What each validator checks, and in what order |
| [domain.md](domain.md) | The calculation functions (`parseRichText`, `vocabularyLesson`…) |
| [questions-oral.md](questions-oral.md) | The examiner's likely questions, with answers |

---

## 1. What is a lesson?

Our app teaches languages (French, German, English). A **lesson** is a short course of 8 to 37 minutes (the lessons in `content/` today): you learn, you practise, then you take a timed exam.

A lesson is **one or two JSON files**, written in advance and stored in the repo:

| File | Name | Role | For which kinds |
|---|---|---|---|
| `content/briefs/<id>.json` | the **brief** | the lesson's **plan**: what to teach, how many exercises | all 4 kinds |
| `content/lessons/<id>.json` | the **content** | the **playable lesson**: steps, pages, exercises, answers | grammar, functions, reading |

**Analogy.** The brief is the **recipe** ("3 eggs, 200 g of flour, 20 min in the oven"). The content is the **cake** made by following the recipe. The validator checks that the cake really follows the recipe.

Exception: a **vocabulary** lesson has **no** content file. The brief already holds everything (the words, the gap-fill sentences…). The code builds the playable lesson on its own with [`vocabularyLesson()`](../../../../packages/shared/src/lessons/domain/vocabularyLesson.ts).

Real examples from the repo:

- vocabulary: [`content/briefs/fr-classroom-objects.json`](../../../../content/briefs/fr-classroom-objects.json) (no content);
- grammar: [`content/briefs/fr-er-verbs-present.json`](../../../../content/briefs/fr-er-verbs-present.json) + [`content/lessons/fr-er-verbs-present.json`](../../../../content/lessons/fr-er-verbs-present.json);
- functions: [`content/briefs/fr-greetings-and-goodbyes.json`](../../../../content/briefs/fr-greetings-and-goodbyes.json) + [`content/lessons/fr-greetings-and-goodbyes.json`](../../../../content/lessons/fr-greetings-and-goodbyes.json);
- reading: [`content/briefs/fr-reading-a-magazine-portrait.json`](../../../../content/briefs/fr-reading-a-magazine-portrait.json) + [`content/lessons/fr-reading-a-magazine-portrait.json`](../../../../content/lessons/fr-reading-a-magazine-portrait.json).

### The 4 kinds

| Kind | What it teaches | Example | Sorted by | Files |
|---|---|---|---|---|
| `vocabulary` | a list of words on a theme | "classroom objects" | `theme` | brief only |
| `grammar` | a grammar point | "-er verbs in the present tense" | `topic` | brief + content |
| `functions` | what to say in a situation | "ordering at a café" | `theme` | brief + content |
| `reading` | understanding a short real text | "reading a text message" | `theme` | brief + content |

### Both files have the same "envelope"

Every file starts with the **same 9 fields**: the envelope (`schemaVersion`, `id`, `lang`, `level`, `locales`, `title`, `objective`, `estimatedMinutes`, `provenance`). Then comes `kind`, then `topic` or `theme`, then the **body** specific to the kind.

```mermaid
flowchart LR
  subgraph B["content/briefs/id.json (the plan)"]
    B1["Envelope: 9 fields"] --> B2["kind + topic or theme"] --> B3["Brief body: rules, blocks, words..."]
  end
  subgraph C["content/lessons/id.json (the playable lesson)"]
    C1["Envelope: 9 fields (identical)"] --> C2["kind + topic or theme"] --> C3["Content body: steps, pages, items"]
  end
  B3 -.->|the content follows the plan| C3
```

### A playable lesson = steps → pages → items

```mermaid
flowchart LR
  L["Lesson"] --> S["steps: stages (e.g. flashcards, exam)"]
  S --> P["pages: one screen each"]
  P --> I["items: an exercise or a text"]
```

### Three languages everywhere

- What you **learn** (words, sentences, answers) is in the **course language** (`lang`).
- The **help** (objective, instructions, corrections) is written **in English, French and German** (`{ en, fr, de }`), so the lesson works whatever the interface language.
- The **translations** are in every language **except** the course one. A French course translates into `{ en, de }`, a German course into `{ en, fr }`.

---

## 2. What is this shared package for?

`packages/shared` is a TypeScript library shared by the front end (Next.js) and the back end (NestJS). You import it with `import { lessons } from '@ft/shared'`.

The `lessons/` folder answers a single question: **"is this lesson file correct?"** It has three parts:

| Folder | Role | In one sentence |
|---|---|---|
| [`schemas/`](../../../../packages/shared/src/lessons/schemas/) | the **shape** of the files | "the `title` field exists and is at most 300 characters" |
| [`validation/`](../../../../packages/shared/src/lessons/validation/) | the **meaning** of the files | "every rule cited exists, the exam covers all the rules" |
| [`domain/`](../../../../packages/shared/src/lessons/domain/) | the **calculations** | "a page of 4 cards lasts 40 s", "splitting the Markdown" |

And a conductor: [`validateLesson.ts`](../../../../packages/shared/src/lessons/validateLesson.ts), which checks a whole lesson (brief + content) and returns either `ok` or **the list of all the problems**.

**Why "shared"?** Because **several programs** must apply **exactly the same rules**: if the lesson-writing script accepts a lesson, the seed must accept it too. One single source of truth, no copy.

### Who imports it?

[`index.ts`](../../../../packages/shared/src/lessons/index.ts) only exports what the apps need, under the name `lessons` (never `export *`, because names like `Issue` or `Block` would clash with the rest of the package).

| Who | File | What it uses | Why |
|---|---|---|---|
| The **seed** (fills the database) | [`apps/api/prisma/seed.ts`](../../../../apps/api/prisma/seed.ts) | `lessons.validateLesson` | an invalid lesson **stops the seed**; a valid lesson becomes `ready: true` with its title and summary |
| The **author kit** (writes the lessons with a model) | [`apps/api/scripts/lessons/check-draft.ts`](../../../../apps/api/scripts/lessons/check-draft.ts) | `lessons.validateLesson` | sends the problems back to the model until the lesson passes |
| | [`apps/api/scripts/lessons/times.ts`](../../../../apps/api/scripts/lessons/times.ts) | `vocabularyLesson`, `vocabularyMinutes`, `functionsPageEstimate`, `functionsTimeLimit`, `readingPageEstimate`, `readingSkimSeconds`, `readingTimeLimit`, `readingMinutes` | computes the durations instead of letting the model make them up |
| | [`apps/api/scripts/lessons/complete.ts`](../../../../apps/api/scripts/lessons/complete.ts), [`files.ts`](../../../../apps/api/scripts/lessons/files.ts), [`check.ts`](../../../../apps/api/scripts/lessons/check.ts) | `ARTIFACT_SCHEMA_VERSION`, `hasContentFile` | fills in the envelope, knows whether a content file is expected |
| The **API tests** | [`apps/api/src/lessons/lesson-files.spec.ts`](../../../../apps/api/src/lessons/lesson-files.spec.ts), [`lesson-complete.spec.ts`](../../../../apps/api/src/lessons/lesson-complete.spec.ts) | `validateLesson`, `hasContentFile` | check **every** file in `content/` in CI |
| The **discussion** with the tutor (PR #201, Luca) | [`apps/api/src/lessons/discussion.service.ts`](../../../../apps/api/src/lessons/discussion.service.ts) | `lessons.isSupportedKind`, `lessons.briefSchema` | re-reads the brief stored in the database before writing the tutor's prompt |
| The **front end** (PR #192, Bastian) | [`apps/web/components/lesson/rich-text.tsx`](../../../../apps/web/components/lesson/rich-text.tsx) | `lessons.parseRichText` | displays the explanations in simple Markdown |
| The lesson player | `packages/shared/src/lessons/player/` | schema types, a few constants (`GenderSchema`, `SKIM_FOCUS`, `TRUE_FALSE_LABELS`), `vocabularyLesson`, `functionsTerms`, `COPY` | (out of scope) |

```mermaid
sequenceDiagram
  participant Auteur as Author kit lessons-author
  participant VL as validateLesson
  participant Git as content/ (repo)
  participant Seed as prisma/seed.ts
  participant DB as PostgreSQL
  Auteur->>VL: draft brief + content
  VL-->>Auteur: list of problems
  Auteur->>VL: corrected draft
  VL-->>Auteur: ok
  Auteur->>Git: writes the JSON files
  Seed->>Git: reads outlines, briefs, lessons
  Seed->>VL: validateLesson(brief, content, ctx)
  VL-->>Seed: ok + title + summary + cleaned files
  Seed->>DB: Lesson row, ready = true
```

---

## 3. The file tree

```mermaid
flowchart TD
  R["lessons/"] --> IDX["index.ts: what is exported"]
  R --> VL["validateLesson.ts: checks a whole lesson"]
  R --> VLT["validateLesson.test.ts"]
  R --> SC["schemas/: the shape"]
  R --> VA["validation/: the meaning"]
  R --> DO["domain/: the calculations"]
  R --> PL["player/: out of scope"]

  SC --> SC1["artifactCommon.ts: envelope, texts, ids, durations"]
  SC --> SC2["artifacts.ts: dispatch by kind"]
  SC --> SC3["vocabulary.ts"]
  SC --> SC4["grammar.ts"]
  SC --> SC5["functions.ts"]
  SC --> SC6["reading.ts"]

  VA --> VA1["artifacts.ts: validateBrief, validateContent"]
  VA --> VA2["issues.ts: Issues class"]
  VA --> VA3["common.ts: sum, sameSet, checkMinutes, checkRichText"]
  VA --> VA4["vocabulary.ts: checkVocabularyBrief"]
  VA --> VA5["grammar.ts: checkGrammarBrief, checkGrammarContent"]
  VA --> VA6["grammarLength.ts: length rules"]
  VA --> VA7["functions.ts: checkFunctionsBrief, checkFunctionsContent"]
  VA --> VA8["reading.ts: checkReadingBrief, checkReadingContent"]

  DO --> DO1["richText.ts: parseRichText"]
  DO --> DO2["articles.ts: un, une, der, die, das"]
  DO --> DO3["vocabularyLesson.ts: builds the vocabulary lesson"]
  DO --> DO4["vocabularyAnswers.ts: answers accepted in the exam"]
  DO --> DO5["functionsLesson.ts: functions durations"]
  DO --> DO6["readingLesson.ts: words, reading durations"]
  DO --> DO7["lessonCopy.ts: fixed texts en/fr/de"]
```

## 4. Who depends on whom

An arrow `A --> B` means "A imports B". To keep the drawing readable, the arrows to `schemas/` are missing: each validator imports the schema of its kind (`validation/grammar.ts` → `schemas/grammar.ts`…), and `domain/` also imports types and constants from `schemas/`.

```mermaid
flowchart TD
  VL["validateLesson.ts"] --> VART["validation/artifacts.ts"]
  VL --> SART["schemas/artifacts.ts"]

  VART --> SART
  VART --> VCOM["validation/common.ts"]
  VART --> VISS["validation/issues.ts"]
  VART --> VVOC["validation/vocabulary.ts"]
  VART --> VGRA["validation/grammar.ts"]
  VART --> VFUN["validation/functions.ts"]
  VART --> VREA["validation/reading.ts"]
  VART --> GLEN["validation/grammarLength.ts"]

  SART --> SVOC["schemas/vocabulary.ts"]
  SART --> SGRA["schemas/grammar.ts"]
  SART --> SFUN["schemas/functions.ts"]
  SART --> SREA["schemas/reading.ts"]
  SVOC --> SCOM["schemas/artifactCommon.ts"]
  SGRA --> SCOM
  SFUN --> SCOM
  SREA --> SCOM
  SFUN --> SVOC

  VCOM --> DRT["domain/richText.ts"]
  VVOC --> DVL["domain/vocabularyLesson.ts"]
  VVOC --> DART["domain/articles.ts"]
  VVOC --> VCOM
  VGRA --> VCOM
  VFUN --> DFL["domain/functionsLesson.ts"]
  VFUN --> DART
  VFUN --> DVL
  VFUN --> VCOM
  VREA --> DRL["domain/readingLesson.ts"]
  VREA --> VCOM

  DVL --> DLC["domain/lessonCopy.ts"]
  DVL --> DVA["domain/vocabularyAnswers.ts"]
  DLC --> DART
```

To remember for the oral: **the arrows always point down**. `schemas/` does not know `validation/`. `domain/` does not know `validation/`. Only `validation/` uses both. There is no circular dependency at runtime: `validation/functions.ts` and `validation/vocabulary.ts` import from `validation/artifacts.ts` only the `OutlineContext` type (`import type`, erased at compile time).

---

## 5. The path in 30 seconds (to know by heart)

1. We receive the brief and the content, already read from the JSON, but **not yet checked** (`unknown`).
2. **The Zod schema** checks the **shape** of the brief. If it breaks, we stop: there is no way to go further.
3. **The kind's checks** (grammar, vocabulary…) check the **meaning** of the brief. They **collect all the problems**, not only the first one.
4. If the brief is good, we do the same with the content, **comparing it with the brief**.
5. We add a few "database" rules: title ≤ 80 characters, summary ≤ 200.
6. Result: `{ ok: true, brief, content, title, summary }` or `{ ok: false, issues: [...] }`, each problem with its path (`brief.targets.3.examForms`) and its message.

Details in [validation.md](validation.md).

## 6. Quick glossary

| Term | Meaning |
|---|---|
| **Zod** | a TypeScript library that describes the expected shape of a piece of data and checks it at runtime (version 4 here) |
| **schema** | the description of a shape: "an object with a text field `id`…" |
| **parse / safeParse** | running a piece of data through a schema; `safeParse` does not throw an exception, it returns `{ success, data }` or `{ success, error }` |
| **strict** | a strict object refuses unknown fields (a typo in a field name is caught) |
| **outline** | the plan of a level: the ordered list of lessons (`content/outlines/fr-a1.json`) |
| **entry** | a line of the outline: `{ id, kind, topic?, theme?, workingTitle, intent }` |
| **issue** | a problem found: `{ path, message }` |
| **locale** | an interface language: `en`, `fr`, `de` |
| **mother tongue / native** | the learner's language, into which we translate |
