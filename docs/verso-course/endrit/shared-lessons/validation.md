# The validators (`validation/` and `validateLesson.ts`)

> Back to the [README](README.md). Files explained: [`validateLesson.ts`](../../../../packages/shared/src/lessons/validateLesson.ts), [`validation/artifacts.ts`](../../../../packages/shared/src/lessons/validation/artifacts.ts), [`validation/issues.ts`](../../../../packages/shared/src/lessons/validation/issues.ts), [`validation/common.ts`](../../../../packages/shared/src/lessons/validation/common.ts), [`validation/vocabulary.ts`](../../../../packages/shared/src/lessons/validation/vocabulary.ts), [`validation/grammar.ts`](../../../../packages/shared/src/lessons/validation/grammar.ts), [`validation/grammarLength.ts`](../../../../packages/shared/src/lessons/validation/grammarLength.ts), [`validation/functions.ts`](../../../../packages/shared/src/lessons/validation/functions.ts), [`validation/reading.ts`](../../../../packages/shared/src/lessons/validation/reading.ts).

## 0. The idea in one sentence

The schema checks the **shape** ("there is a `ruleIds` field, and it is a list of strings"). The validator checks the **meaning** ("each `ruleId` points to a rule that exists").

**Analogy.** Checking an exam paper in two steps:
1. **the schema** = the secretary checks that the paper has a name, numbered pages, nothing unreadable. If the paper is unreadable, she hands it back right away.
2. **the checks** = the teacher reads and marks **all** the mistakes, not just the first one, so that the student fixes everything in one go.

---

## 1. `issues.ts`: how problems are recorded

A problem = an **`Issue`**:

```ts
interface Issue { path: string; message: string; }
// { path: 'targets.3.examForms', message: '"livre" must include the indefinite article…' }
```

The `path` is the **path** of the field in the file: `targets.3.examForms` = the `examForms` field of the **4th** word (counting from 0). Sometimes a path names a step by its stage (`steps.flashcards`) when that is easier to find.

The **`Issues`** class is a small notebook that we fill in:

| Method | What it does |
|---|---|
| `add(path, message)` | adds a problem |
| `check(ok, path, message)` | adds the problem **if `ok` is false**, and **returns `ok`** |
| `unique(values, path, what)` | adds one problem per value seen twice: `duplicate target ID t2` |

Because `check` returns `ok`, checks can be chained: "if this check passes, then run the next ones".

```ts
if (issues.check(answer !== undefined, path, 'answerOptionId must be one of the options') && answer)
  // here, we know the answer exists
```

**Why not throw an exception?** An exception stops at the first problem. Here, the author (often a language model in the authoring kit) gets **the whole list** and fixes everything in a single pass.

---

## 2. `common.ts`: the small shared tools

| Function | Input → output | Example |
|---|---|---|
| `sum(xs)` | list of numbers → sum | `sum([60, 40]) = 100` |
| `sameSet(a, b)` | two lists → same values, same number of times, any order? | `sameSet(['a','b'], ['b','a']) = true` |
| `checkMinutes(min, sec, issues)` | adds a problem if `min ≠ max(1, round(sec / 60))` | 500 s → 8 min expected |
| `CHARACTER_ONLY` | regex | detects `"written with an é"` |
| `checkMarkNamed(text, path, issues)` | rejects an English explanation that shows the letter without **naming** the accent | `"written with an é"` rejected; it needs `"accent aigu"` |
| `checkExplanations(items, path, issues)` | `checkMarkNamed` on each `answerExplanation` | |
| `checkRichText(text, path, issues)` | checks a long Markdown text in the 3 languages | see below |

`sameSet` uses `'\u0000'` as the separator for the `join`: a character that never appears in an id, so `['a,b']` and `['a', 'b']` are not confused.

### `checkRichText` in detail

For a `{ en, fr, de }` text in simple Markdown:

1. Each version goes through `parseRichText`; each error becomes a problem (`… (restricted Markdown)`).
2. Each version is compared with the **first** one:
   - same **structure** (`richTextShape`, e.g. `p|ul:6`);
   - same **forms** between backticks (`learningForms`, e.g. `` `un livre` ``), because they are in the language being learned and are not translated.

```
en: "These nouns are **masculine**: `un livre`."
de: "Diese Nomen sind **maskulin**: `un livre`."   ✓ same structure, same form
de: "Diese Nomen sind **maskulin**: `ein Buch`."   ✗ learning-language forms differ from en
```

---

## 3. `artifacts.ts`: `validateBrief` and `validateContent`

### 3.1 The types

| Type | Meaning |
|---|---|
| `ArtifactStatus` | `'valid'` (no problem), `'invalid'` (at least one), `'stale'` (no problem, but written from an old version of the plan) |
| `ValidationResult<T>` | `{ status, value?, issues, staleReasons }`; `value` = the parsed file, if it passed its schema |
| `OutlineContext` | `{ entry, lang, level, outlineHash? }`: where the lesson must fit |
| `ContentContext` | `OutlineContext` + `brief` (already validated) + `briefHash?` |

### 3.2 `validateBrief(data, ctx)`, in order

1. `isSupportedKind(ctx.entry.kind)`? Otherwise: `"<kind> lessons have no agreed brief schema yet"`. (The kind comes from the **outline entry**, not from the file: the schema is chosen from what is **planned**.)
2. `briefSchema(kind, lang).safeParse(data)`. If it fails: **we stop**, status `invalid`, each Zod error becomes an `Issue` (its path is joined with dots).
3. `checkEnvelope`: `id`, `kind`, `lang`, `level` and `topic` (grammar) or `theme` (the others) must **equal the outline**.
4. The kind-specific checks: `checkVocabularyBrief`, `checkGrammarBrief`, `checkReadingBrief` or `checkFunctionsBrief`.
5. Stale? If `ctx.outlineHash` is given and differs from `provenance.inputHashes.outline`: a `stale` reason.
6. `finish`: if there are problems → `invalid`; otherwise `stale` or `valid`.

### 3.3 `validateContent(data, ctx)`, in order

1. Supported kind? Otherwise a problem.
2. Kind `vocabulary`? → **rejected**: `"vocabulary lessons have no content file: the brief is the whole lesson"`.
3. `contentSchema(kind, lang).safeParse(data)`. Failure → we stop.
4. `checkEnvelope` (as for the brief).
5. **For all kinds**:
   - unique step ids, unique page ids, unique item ids (across the whole lesson);
   - `checkMinutes`: `estimatedMinutes` = sum of the `estimatedDurationS` of all the pages, in rounded minutes.
6. Kind-specific checks, **comparing against the brief**: `checkGrammarContent`, `checkFunctionsContent` or `checkReadingContent`.
7. Stale? `outlineHash` and `briefHash` compared with `provenance.inputHashes`.
8. `finish`.

Important: **the same `issues` notebook** is passed to all of steps 4 to 6. So a kind-specific check that says "I stop if there are already problems" also sees the envelope problems (this is the case for reading, see §8).

---

## 4. `validateLesson.ts`: the conductor

This is **the** function that the seed, the authoring kit and the API tests call.

```ts
validateLesson(brief: unknown, content: unknown, ctx: OutlineContext): LessonValidation
// LessonValidation =
//   { ok: true, brief, content (null for vocabulary), title, summary }
// | { ok: false, issues }
```

What it adds on top of `validateBrief` and `validateContent`:

- **the files**: a content file is required for everything except vocabulary;
- **the grammar length rules** (`grammarLength.ts`), which both validators leave out on purpose;
- **what the database stores**: the brief's `title` must pass `LessonTitleSchema` (one line, ≤ 80), the `objective[lang]` must pass `LessonSummarySchema` (one line, ≤ 200). Only the version in the **course language** is limited to 200; the others keep the schema's limit (300);
- **brief ↔ content consistency**: the content repeats the brief's `title` and `objective` **word for word**.

### 4.1 How the problems are aggregated

- `inFile('brief', issues)` adds `brief.` in front of each path; `inFile('content', …)` adds `content.`. An empty path becomes just `brief` or `content`.
- **If the brief is `invalid`**: we return **only** its problems. Without a valid brief, the content cannot be checked against it.
- Otherwise we compute two lists, `briefIssues` (title, summary, grammar length) and `contentIssues`, then: `issues = [...brief…, ...content…]` → **the brief first**.
- A `stale` brief is **not** blocking: only `status === 'invalid'` stops (and the seed does not pass any hash anyway).

### 4.2 The full path

```mermaid
flowchart TD
  IN["Input: brief, content (unknown), ctx = entry + lang + level"] --> VB["validateBrief(brief, ctx)"]

  subgraph VBS["validateBrief"]
    VB --> K1{"outline kind supported?"}
    K1 -- no --> BI1["invalid: no agreed brief schema"]
    K1 -- yes --> Z1{"brief Zod schema OK?"}
    Z1 -- no --> BI2["invalid: Zod errors"]
    Z1 -- yes --> E1["checkEnvelope: id, kind, lang, level, topic or theme"]
    E1 --> T1["checkVocabularyBrief / checkGrammarBrief / checkFunctionsBrief / checkReadingBrief"]
    T1 --> F1["finish: invalid, stale or valid"]
  end

  BI1 --> STOP1["ok false: brief problems only, prefixed brief."]
  BI2 --> STOP1
  F1 --> D1{"brief invalid?"}
  D1 -- yes --> STOP1
  D1 -- no --> COL["briefIssues: title max 80, objective lang max 200, grammarBriefLengthIssues if grammar"]

  COL --> D2{"content is undefined?"}
  D2 -- yes --> D3{"hasContentFile(kind)?"}
  D3 -- yes --> MISS["contentIssues: a kind lesson needs its content file"]
  D3 -- "no (vocabulary)" --> MERGE
  MISS --> MERGE
  D2 -- no --> VC["validateContent(content, ctx + brief)"]

  subgraph VCS["validateContent"]
    VC --> V0{"vocabulary?"}
    V0 -- yes --> CI0["invalid: no content file for vocabulary"]
    V0 -- no --> Z2{"content Zod schema OK?"}
    Z2 -- no --> CI1["invalid: Zod errors"]
    Z2 -- yes --> E2["checkEnvelope + unique ids + checkMinutes"]
    E2 --> T2["checkGrammarContent / checkFunctionsContent / checkReadingContent, against the brief"]
    T2 --> F2["finish"]
  end

  CI0 --> ADD["contentIssues += problems"]
  CI1 --> ADD
  F2 --> ADD
  ADD --> D4{"content not invalid?"}
  D4 -- no --> MERGE
  D4 -- yes --> SAME["title same as the brief? objective same? grammarContentLengthIssues if grammar"]
  SAME --> MERGE["issues = brief. then content."]
  MERGE --> D5{"issues empty?"}
  D5 -- yes --> OK["ok true: brief, content or null, title, summary"]
  D5 -- no --> KO["ok false: issues"]
```

### 4.3 Real output examples (taken from `validateLesson.test.ts`)

```
content: a functions lesson needs its content file, content/lessons/fr-ordering-at-a-cafe.json
brief.title: Too big: expected string to have <=80 characters
brief.title: must not contain line breaks or invisible characters
brief.objective.fr: Too big: expected string to have <=200 characters
content.title: must equal the brief's title
content.objective: must equal the brief's objective
content.steps.0.pages.0.estimatedDurationS: must be 40 s by FUNCTIONS_PAGE_RULES
brief.id: must equal the outline ID fr-asking-the-way
```

---

## 5. Vocabulary: `checkVocabularyBrief`

This is **the only** check for a vocabulary lesson (there is no content file). It looks at three things (a, b, c), then the duration (d).

**a) The lists**
- unique word ids, unique group ids;
- `targetCount` = number of words;
- each word is in **exactly one** group (`sameSet` of the `targetIds` of all the groups and the word ids).

**b) The forms of each word** (`checkForms`)
- **Noun**:
  - language with gender (fr, de): at least one gender, and only genders of the language (`fr`: masculine/feminine; `de`: + neuter);
  - English: **no** gender (`en nouns have no gender`);
  - a number (`number` not null);
  - fr / de without `articleException`: `examForms` and `teachingForm` **start with the right article** (`articleIssue`: the article must also match the gender and number); the `genderVariants` only have to **start with an article** of the language (`teachingArticle`), with no agreement check;
  - fr / de **with** `articleException`: the `examForms` must **not** have an article (otherwise the exception is pointless);
  - English: `articleException` must be `null`;
  - `term` without an article (`"un livre"` is rejected as a `term`).
- **Non-noun**: no gender, no number, no `articleException`.
- **All**: `teachingForm` ∈ `examForms`, or = `examForms.join(', ')` (the case of the adjective `"espagnol, espagnole"`). Idea: "what we show is what we test".

**c) The exercise texts** (`checkExerciseTexts`)
- `genderExplanation` present **if and only if** it is a noun with a gender;
- `gap.referenceTargetIds`: 4 **distinct** ids, including the word itself, all known;
- gap answers **without an article** (except `"un"` for a number, `numeral`);
- **only one** of the 4 references can fill the gap (no answer equals another word's `term`);
- `listeningOptionTargetIds`: 4 distinct, including the word, all known;
- explanations: name the accent (`checkMarkNamed`);
- `examPrompt`: if the word has `genderVariants` and an `examPrompt`, the prompt must **differ** from the 1st translation in **all** languages (otherwise the question does not say which gender is wanted).
- `checkRichText` on the introduction of each group.
- `checkMatchingLabels`: on each matching page (computed by `matchingPages`), two words do not show the same translation.

**d) The duration**: **only if there is no problem so far**, we build the lesson with `vocabularyLesson(b)` and check `estimatedMinutes`. Why "only if"? `vocabularyLesson` assumes a clean brief (it uses `!` on the ids): on a broken brief, it would crash.

---

## 6. Grammar: `checkGrammarBrief`, `checkGrammarContent`, `grammarLength.ts`

### 6.1 The brief

- unique ids: rules, blocks, exercises, exam pages;
- each block cites **known** rules; each exercise practises rules **from its block** (exception: a `grammar_person_matching` can **review** a rule from a **previous** block);
- each rule is **taught** at least once (`rule X is never taught`);
- `checkPronounFormTopic`: the 3 "per person" exercises only for `pronouns`, `verbs_morphology`, `verb_usage`;
- if the topic is in `PERSON_MATCHING_TOPICS[lang]` and the lesson is not exempt: at least one `grammar_person_matching`;
- `newVerbs`: unique infinitives;
- exam: known rules, and **every rule tested** (`the exam does not cover rule X`);
- `estimatedMinutes` = sum (explanations + exercises + feedback + exam pages).

### 6.2 The content follows the brief, step by step

`plannedSteps(brief)` builds the **expected** list of steps:

```
for each block: 1 explanation step, then 1 exercise step per planned exercise
then: feedback, then exam
```

1. Same **number** of steps as planned, otherwise we **stop** (comparing slot by slot would make no sense).
2. For each step (`checkStep`): the right `role` and the right `blockId`;
   - `explanation`: only `grammar_explanation`, with rules from the block;
   - `feedback`: exactly one `production_feedback_placeholder`;
   - `exercise`: only items of the planned `type`, exactly `itemCount` items, one `person_matching` table per page, and `checkRuleCoverage` (the items cover **exactly** the planned rules: no more, no less).
3. Exam pages (`checkExamPage`): the page is in the plan, same `timeLimitS`, same type, same number of items, rules covered. The other pages: `timeLimitS` must be `null`.
4. Each item (`checkGrammarItem`):
   - known rules, unique `tokenId`s;
   - `grammar_explanation`: `checkRichText`;
   - `grammar_gap_choice`: unique choice ids and texts, the answer is one of the choices, **no hint in brackets** in the sentence (it goes in `hint`);
   - `grammar_gap_typing` in the exam: `hint` must be `null`;
   - `grammar_pronoun_form_match`: each row has at least one token with a valid form;
   - `grammar_word_order`: each accepted order uses **each token once**;
   - `grammar_person_matching` (`checkPersonMatching`): persons in order (`1sg,2sg,3sg`, `1pl,2pl,3pl` or all 6), consistent mode, unique prompts; **English exception**: `you are` can appear in 2sg and 2pl;
   - `grammar_error_spotter`: the wrong token exists, the correction is different from the wrong token, `select` mode = 2 to 4 choices with one right answer, `type` mode = no choices.
5. The exam pages = those of the plan (`sameSet`).
6. **"Fresh" exam** (`checkFreshExam`): no exam sentence repeats an example or a practice sentence. Sentences are compared **with the answer filled in**, in lowercase, without punctuation (`comparable`).

### 6.3 The length rules (`grammarLength.ts`)

Why separate? A short lesson is still **correct**. But we don't want it to reach the database. So `validateBrief`/`validateContent` do not call them; **`validateLesson` adds them**. The test `rejects the short … grammar fixture by the length rules` shows the trap: the short fixtures pass the validators on their own, but not `validateLesson`.

| Function | Checks |
|---|---|
| `grammarBriefLengthIssues(b)` | ≥ 2 exercises per block; 2 to 4 exam pages; ≥ 22 units planned in practice, ≥ 10 in the exam. The brief only has `itemCount`: an exercise with rows (`pronoun`/`person` in the type name) counts **3 units per item** (an estimate). |
| `grammarContentLengthIssues(c)` | ≥ 22 / ≥ 10 units **actually counted** (`unitCount`: number of rows, 0 for explanation and feedback, otherwise 1); explanation page 45 to 240 s; other page: 6 to 40 s per unit |

---

## 7. Functions: `checkFunctionsBrief`, `checkFunctionsContent`

Key tool: `plain(s)` puts a sentence into a comparable form (lowercase, normalized apostrophes, normalized spaces, final punctuation removed). `contains(text, part)` compares with `plain`.

### 7.1 The brief

- ids unique **together** (expressions + words + roles); unique expression texts, word forms, role labels;
- an expression does not end with `...` or `…` (we set `openEnd: true` instead);
- the example of each expression **contains** the expression; the example of each word contains the word;
- the words follow the vocabulary rules (gender, article in `teachingForm`, `term` without an article);
- the 1st translations are unique per language (they become the matching labels).

### 7.2 The content

`checkFunctionsContent` builds a small `Lesson` object (the brief's ids, shortcuts `pages(stage)`, `items(stage)`, `only(...)`, `role(...)`, `expression(...)`), then:

1. `checkStages`: one step per stage, in the order of `FUNCTIONS_STAGES`, `gender` only if there are gendered nouns, the right `role`. **If this fails, we stop**: you cannot look for "the page of the matching step" if it is not in its place.
2. `checkFlashcards`: one page with all the words (if there are any), then one page with all the expressions.
3. `checkGender`: one page with all the nouns, in the brief's order.
4. `checkModelDialogue`: a single dialogue, roles that **alternate**, each line contains the expressions it cites, **all** the expressions used.
5. `checkMatching`: expressions in balanced pages of 6 max (`chunk`), then the words on their page.
6. `checkWordOrders`, `checkDialogueGaps`, `checkListening`: **one item per page, one item per expression**; correct roles; 4 distinct choices including the answer; the right answer contains the expression.
7. `checkExam`: (translation page with all the words, if there are words) → answer pages (4 to 8 `word_order`, balanced pages of 4 max) → **one** dialogue page with gaps (3 to 10 gaps). Each expression is tested; no exam sentence has been seen before (`practiceSentences`); the translation of a line does not give away the answer.
8. `checkPageTimes`: `estimatedDurationS` = `functionsPageEstimate(...)` **to the second**; `timeLimitS` = `round(estimate × 1.5)` in the exam, `null` elsewhere.

---

## 8. Reading: `checkReadingBrief`, `checkReadingContent`

### 8.1 The brief

- unique keyword ids and terms; 1st translations unique per language;
- `targetWords` of the main document and of the exam within the level's range (`READING_WORDS`);
- unique detail question ids; unique exam types.

### 8.2 The content

1. `checkDocuments`: same `genre` as the brief; one `main` document and one `exam`; **real** word count within the range (`documentWords`); the highlights exist in the text as **whole words** (`highlightRanges`); each keyword is highlighted in `main`; no highlight in `exam`.
2. `checkSteps`: the 6 stages in order, the right role; the `skim`, `detail`, `structure`, `exam` pages show **one** document, **first**, in the right view (`VIEWS`); only the `skim` view has `skimSeconds`.
3. **If a problem already exists, we stop** (including an envelope or minutes problem, because the notebook is shared).
4. `checkKeywordPages`, `checkSkim` (same `focus` as the brief), `checkDetail` (same questions, same order, same types), `checkStructure` (each order uses each chunk once).
5. `checkExam`: 5 questions of the planned types; **no** question repeats a skim or detail question; the exam document does not copy any paragraph of the main one.
6. `checkPageTimes`: duration = `readingPageEstimate(...)`; countdown = `1.5 × duration`, **rounded up to the next multiple of 5** (`readingTimeLimit`).
7. The content's `estimatedMinutes` = the brief's.

---

## 9. FR / DE / EN differences (PR #162)

The prototype only knew French. PR #162 made the rules depend on the language. Almost everything goes through [`domain/articles.ts`](../../../../packages/shared/src/lessons/domain/articles.ts) and two tables in `schemas/grammar.ts`.

| Rule | FR | DE | EN |
|---|---|---|---|
| Translation languages (`nativeLocales`) | `en`, `de` | `en`, `fr` | `fr`, `de` |
| Nouns have a gender (`hasGender`) | yes | yes | **no**: `genders` must be empty |
| Allowed genders (`nounGenders`) | masculine, feminine | masculine, feminine, **neuter** | none |
| Teaching article (`TEACHING_ARTICLES`) | indefinite `un` / `une` / `des` | definite `der` / `die` / `das`, plural `die` | **none** (`null`) |
| `articleException` | allowed (countries, set phrases) | allowed (e.g. `Deutschland`) | must be `null` |
| Articles forbidden at the start of a `term` or a gap answer (`STRIPPED_ARTICLES`) | `le, la, l', les, un, une, des` | `der, die, das, den, dem, des, ein, eine, einen, einem, einer, eines` | `a, an, the` |
| `person_matching` required for | `pronouns`, `verbs_morphology` | `pronouns`, `verbs_morphology` | `pronouns` only |
| Exempt lessons | `fr-imperative-mood` | `de-imperative-du-ihr`, `de-imperative-sie` | none |
| Identical 2sg and 2pl allowed | no | no | **yes** (`you are`) |
| "Gender" step in vocabulary | if nouns | if nouns | never (no gendered nouns) |
| Exam instruction (`examInstruction`) | "… into French, with its article for nouns." | "… into German, with its article for nouns." | "… into English." |

Examples taken from the tests (`German and English courses` in [`validation/artifacts.test.ts`](../../../../packages/shared/src/lessons/validation/artifacts.test.ts)):

```
de, "Tisch" as teachingForm   → "Tisch" must include the definite article der/die/das
de, "die Tisch"               → "die Tisch" uses "die" but a singular masculine noun takes der
de, gap answer "den Tisch"    → typed-gap answer "den Tisch" must be article-free
fr, gender neuter             → fr nouns are masculine or feminine
en, noun with a gender        → en nouns have no gender
```

Why the **indefinite** article in French and the **definite** one in German? The code decides it in `TEACHING_ARTICLES`. The comment in `articles.ts` points to decision `D39` for French. It comes from Bastian's prototype (`bastian-schnitzler/lesson_prototype@928484d`, `docs/SPEC.md`, line D39, "Exam article policy"): nouns are taught and tested with the indefinite article wherever it is grammatical, because `l'` (elided before a vowel, `l'école`) hides the gender, while `un/une` always shows it. Only forms with no possible indefinite article get an exception (proper nouns such as countries, verbs, numbers…). For German, D39 says nothing; my explanation (it is not written in the code): `der/die/das` shows the three genders directly.

---

## 10. The related tests

| File | What it covers |
|---|---|
| [`validateLesson.test.ts`](../../../../packages/shared/src/lessons/validateLesson.test.ts) | full samples accepted; vocabulary without content; missing content; length rules; title 80 / summary 200; brief first; cleaned texts; wrong outline entry |
| [`validation/artifacts.test.ts`](../../../../packages/shared/src/lessons/validation/artifacts.test.ts) | vocabulary and grammar in detail, multilingual contract, German and English, `stale` |
| [`validation/functions.test.ts`](../../../../packages/shared/src/lessons/validation/functions.test.ts) | functions: sample accepted, error cases, durations |
| [`validation/reading.test.ts`](../../../../packages/shared/src/lessons/validation/reading.test.ts) | reading: sample, durations, word count, highlights as whole words, longest lesson per level ≤ 15 min |
| [`domain/richText.test.ts`](../../../../packages/shared/src/lessons/domain/richText.test.ts) | simple Markdown: accepted and rejected |
| [`domain/lessonCopy.test.ts`](../../../../packages/shared/src/lessons/domain/lessonCopy.test.ts) | the fixed French texts address the learner with "tu" (PR #208) |

The tests read fixtures from `packages/shared/test/fixtures/`: `samples/` (full lessons) and `content/` (short lessons, which fail the length rules on purpose). The test **modifies** a valid file (it breaks a field) and checks the expected message.
