# The Zod schemas (`schemas/`)

> Back to the [README](README.md). Files explained: [`artifactCommon.ts`](../../../../packages/shared/src/lessons/schemas/artifactCommon.ts), [`artifacts.ts`](../../../../packages/shared/src/lessons/schemas/artifacts.ts), [`vocabulary.ts`](../../../../packages/shared/src/lessons/schemas/vocabulary.ts), [`grammar.ts`](../../../../packages/shared/src/lessons/schemas/grammar.ts), [`functions.ts`](../../../../packages/shared/src/lessons/schemas/functions.ts), [`reading.ts`](../../../../packages/shared/src/lessons/schemas/reading.ts).

## 0. First, what is Zod?

**Zod** is a TypeScript library. It is used to describe **the expected shape** of a piece of data, then to **check** real data against that shape, **at runtime**.

Why do we need it? TypeScript checks types **at compile time** only. A JSON file read from disk arrives as `unknown`: TypeScript knows nothing about it. Zod does the check at runtime, and **on top of that** it gives you the TypeScript type for free (`z.infer<...>`).

**Analogy.** A schema is the **template** of a letterbox: "a 32 cm slot, no more". You hold up the letter; if it fits, its shape is fine. But the template doesn't read the letter. Reading the letter (checking the meaning) is the job of `validation/`.

The Zod building blocks used here:

| Block | Meaning in plain words |
|---|---|
| `z.string().trim().min(1).max(300)` | a text; spaces at the edges are removed; then 1 to 300 characters |
| `z.number().int().min(5).max(3600)` | an integer between 5 and 3600 |
| `z.literal(2)` | exactly the value `2`, nothing else |
| `z.enum([...])` | one value from a fixed list |
| `z.array(X).min(1).max(6)` / `.length(4)` | a list of X, 1 to 6 elements / exactly 4 |
| `.nullable()` | the value can be `null` (but the field must **exist**) |
| `.optional()` | the field can be **missing** |
| `z.strictObject({...})` | an object with these fields, and **no extra field** (the equivalent of `.strict()`) |
| `z.tuple([a, b, c])` | a fixed-size list, each slot with its own type |
| `z.discriminatedUnion('type', [...])` | "one object among several shapes; the `type` field says which one" |
| `z.iso.datetime()` | an ISO date, e.g. `2026-11-01T18:27:16.433Z` |

### Why `strictObject` everywhere?

A normal Zod object **ignores** unknown fields. A strict object **rejects** them. If an author (or a model) writes `"anwserExplanation"` with a typo, a normal object would ignore it, and the real field would be missing without a sound. Here, the schema says: "unknown field". The test [`validation/artifacts.test.ts`](../../../../packages/shared/src/lessons/validation/artifacts.test.ts) checks, for example, that an old `nativeLanguage` field is rejected.

### What about `superRefine` / `refine`?

**There are none in `lessons/`.** That's a choice. `refine` lets you add a "custom" rule inside a schema (comparing two fields, for example). Here, **all** the rules that compare fields, or that compare the file with its plan, are kept separately, in [`validation/`](validation.md). The comment at the top of `artifactCommon.ts` says it: "These schemas check the shape of a file only".

Advantages:

- the schemas stay readable (you only see the shape in them);
- the meaning checks can **assume** the shape is right (no need to test for `undefined` everywhere);
- we can **collect all the problems** with the `Issues` class, with clear messages.

(The lesson-related `refine`s are outside the folder, in [`packages/shared/src/schemas/lesson.ts`](../../../../packages/shared/src/schemas/lesson.ts): for example `LessonTitleSchema` and `LessonSummarySchema`, which `validateLesson` reuses for the title and the summary.)

### Why are many schemas **functions** `(lang) => schema`?

Translations depend on the course language. A **French** course translates into `{ en, de }`, a **German** course into `{ en, fr }`, an **English** course into `{ fr, de }`. The object's keys change, so the schema has to be **built** for a given language. Hence `vocabularyBriefSchema('fr')`, `grammarContentSchema('de')`, etc.

---

## 1. `artifactCommon.ts`: the common building blocks

This is the **toolbox**. The four lesson kinds build their schemas from these pieces.

### 1.1 The constants

| Name | Value | Why |
|---|---|---|
| `ARTIFACT_SCHEMA_VERSION` | `2` | the format version. A file with another number is rejected. We bump it when the format changes. |
| `TEXT_LIMITS` | `{ label: 120, short: 300, long: 1200, learning: 300 }` | max length of a short title, a help text, a long explanation, a text in the language being learned |

### 1.2 Texts

| Schema | Rule | Example |
|---|---|---|
| `boundedText(max)` (private) | `string().trim().min(1).max(max)` | the base of all texts |
| `SupportTextSchema` | 1 to 300 characters, **one** language (the learner's) | `"book"` |
| `LearningTextSchema` | 1 to 300 characters, in the **language being learned** | `"un livre"` |
| `localizedText(max)` | strict object `{ en, fr, de }`, each text 1 to `max` | see below |
| `LocalizedTextSchema` | `localizedText(300)`: objective, instruction, correction | |
| `LocalizedLabelSchema` | `localizedText(120)`: a small title | |
| `LocalizedLongTextSchema` | `localizedText(1200)`: a long explanation | |

**Watch out for `trim()`.** It doesn't only check: it **changes** the value (it strips the spaces). That's why `validateLesson` returns the **parsed** files, and the seed stores those, not the raw JSON. The test `returns the parsed files, with their texts trimmed` in [`validateLesson.test.ts`](../../../../packages/shared/src/lessons/validateLesson.test.ts) checks it: `"  Lire un SMS  "` becomes `"Lire un SMS"`.

A localized text, real example:

```json
"objective": {
  "en": "Name twelve classroom objects with their article: un livre, une table, un tableau…",
  "fr": "Nommer douze objets de la classe avec leur article : un livre, une table, un tableau…",
  "de": "Zwölf Gegenstände im Klassenzimmer mit Artikel benennen: un livre, une table, un tableau…"
}
```

If `de` is missing, the schema rejects it (strict object with three required keys).

### 1.3 Translations (they depend on the course language)

| Schema | Shape | Rule |
|---|---|---|
| `nativeLocales(lang)` | function | every locale **except** `lang`: `'fr'` → `['en', 'de']` |
| `TranslationVariantsSchema` | `string[]` | 1 to 6 translations; the **first** is shown, the others are also accepted |
| `nativeTranslationsSchema(lang)` | `{ en: [...], de: [...] }` for `fr` | strict object, one list per mother tongue |
| `nativeTextSchema(lang)` | `{ en: "...", de: "..." }` for `fr` | one sentence per mother tongue |

`nativeMap` (private) builds the object with `Object.fromEntries`. The `as Record<Locale, T>` is only there for TypeScript; it's Zod that guarantees **only** the right keys exist. So a French course with an `fr` translation is **rejected** (tested in `requires native translations for every mother tongue except the learning language`).

```json
"translations": { "en": ["book"], "de": ["Buch"] }
```

### 1.4 Ids, durations, answers

| Schema | Rule | Why |
|---|---|---|
| `NestedIdSchema` | regex `^[a-z0-9][a-z0-9-]{0,47}$` | the id of a **part** inside a file (word, rule, page…). Lowercase, digits, hyphens, 48 max. Other parts refer to it. |
| `DurationSecondsSchema` | integer 5 to 3600 | estimated duration of a page (not shown to the learner) |
| `TimeLimitSecondsSchema` | integer 5 to 900 | countdown of an exam page (max 15 min) |
| `AcceptedAnswersSchema` | `{ answers: [1 to 8 texts] }` | the correct answers when the learner **types**; the tolerance (missing accent…) is decided elsewhere, at grading |

Don't confuse `NestedIdSchema` (**internal** id, digits allowed) with `LessonIdSchema` (the **lesson** id, in `schemas/lesson.ts`, of the form `fr-classroom-objects`, no digits, 64 max).

### 1.5 `ProvenanceSchema`: where the file comes from

| Field | Type | Rule | Why |
|---|---|---|---|
| `generator` | text | 1 to 80 | the tool that wrote the file (`"ft lessons:author"`) |
| `model` | text | 1 to 80 | the model (`"sonnet"`) |
| `promptVersion` | text | 1 to 40 | prompt version (`"author-2"`) |
| `generatedAt` | ISO date | `z.iso.datetime()` | when |
| `inputHashes.outline` | text | ≥ 16 characters | SHA-256 fingerprint of the outline entry used |
| `inputHashes.brief` | text, **optional** | ≥ 16 | only in a **content** file: fingerprint of the brief used |

**Analogy**: it's the "made on… from recipe no.…" label. If the recipe changes, the fingerprint no longer matches: the file is **out of date** (`stale`, see [validation.md](validation.md)).

### 1.6 `envelopeShape`: the 9-field envelope

This is **not** a schema, it's a **plain JavaScript object**. Each kind **spreads** it into its own schema with `...envelopeShape`, then adds `kind` and `topic` or `theme`.

| Field | Type | Rule | Why |
|---|---|---|---|
| `schemaVersion` | literal | `2` | rejects old formats |
| `id` | `LessonIdSchema` | `<lang>-<words>` | file name and primary key in the database |
| `lang` | `LanguageSchema` | `en`, `fr` or `de` | course language |
| `level` | `LevelSchema` | `A1` to `C2` | CEFR level |
| `locales` | tuple | exactly `["en", "fr", "de"]` | contract: the help exists in all 3 languages |
| `title` | `LearningTextSchema` | 1 to 300 (80 for the database, see `validateLesson`) | title in the course language |
| `objective` | `LocalizedTextSchema` | `{ en, fr, de }` | the objective; its `lang` version becomes the **summary** in the database |
| `estimatedMinutes` | integer | 1 to 120 | **not chosen**: must equal the sum of the pages (checked elsewhere) |
| `provenance` | `ProvenanceSchema` | | see above |

### 1.7 `ScoringPolicySchema`

```json
"scoring": { "practiceWeight": 35, "examWeight": 65, "orthographyCredit": 0.5 }
```

Three **literals**: practice counts for 35%, the exam for 65%, an accent or capitalization mistake earns half a point. It's **the same** policy for every lesson. It's written in each brief so a reviewer can see it. No code in this folder computes a score (that's the player's job, `player/`).

---

## 2. `artifacts.ts`: the switchboard

**Analogy**: a telephone switchboard. You give it the kind and the language, it puts you through to the right schema.

| Export | Role |
|---|---|
| `SUPPORTED_ARTIFACT_KINDS` | `['vocabulary', 'grammar', 'functions', 'reading']` |
| `isSupportedKind(kind)` | `true` if the kind has schemas. Signature `kind is SupportedKind`: after the `if`, TypeScript knows `kind` is one of the 4. Guards against a future kind added without a schema. |
| `briefSchema(kind, lang)` | returns the brief schema: `briefSchema('grammar', 'fr')` → `grammarBriefSchema('fr')` |
| `contentSchema(kind, lang)` | same for the content; for vocabulary, describes the **built** lesson (no file) |
| `hasContentFile(kind)` | `kind !== 'vocabulary'` |
| `Brief`, `LessonContent` | "union" types: a brief (or content) of any kind. After `if (brief.kind === 'grammar')`, TypeScript knows it's a `GrammarBrief`. |

Thanks to this switchboard, `validateBrief` and `validateContent` **don't need** to know the 4 kinds for the "shape" step.

---

## 3. `vocabulary.ts`: the vocabulary lesson

A vocabulary lesson = **a single file**, the brief. The code builds the pages.

### 3.1 Fixed lists

| Name | Values | Note |
|---|---|---|
| `WORD_CLASSES` | `noun, verb, adjective, adverb, pronoun, numeral, letter, preposition, conjunction, interjection, phrase, other` | also used by functions |
| `GENDERS` / `GenderSchema` | `masculine, feminine, neuter` | `neuter` is for German (`das Buch`) |
| `VOCABULARY_STAGES` | `introduction, flashcards, matching, overview, practice, exam` | the 6 stages; `overview` = the gender exercise |
| `TARGET_EXERCISE_FIELDS` | | kept from the prototype, **read by no code** |

### 3.2 `vocabularyTargetSchema(lang)`: one word

| Field | Type | Rule | Why |
|---|---|---|---|
| `id` | internal id | regex | the other fields point to it |
| `term` | learned text | | the word **alone**, without article: `livre` |
| `translations` | translations | `{ en: [...], de: [...] }` | meaning of the word |
| `wordClass` | enum | `WORD_CLASSES` | noun, verb… |
| `genders` | list of genders | 0 to 3 | the genders a noun accepts; empty for a non-noun |
| `number` | `singular` / `plural` / `null` | nullable | number of a noun; `null` otherwise |
| `teachingForm` | learned text | | the form **shown**, with article for a noun: `un livre` |
| `examForms` | 1 to 4 texts | | all the answers accepted in the exam: `["un livre"]` |
| `articleException` | localized text or `null` | | why a noun has no article (a country…) |
| `genderVariants` | 0 to 4 texts | | the other gender/number: `espagnole` for `espagnol` |
| `pronunciation` | text | | in phonetic alphabet: `/œ̃ livʁ/` |
| `difficulty` | enum | `core` / `demanding` | for the reviewer |
| `context` | `{ sentence, translation }` | | an example sentence and its translation |
| `ambiguityNote` | localized or `null` | | a warning if the word can be confusing |
| `explanation` | localized | | correction text (matching, listening, translation, dictation) |
| `genderExplanation` | localized or `null` | | **nouns only**: correction for the gender exercise |
| `matchingLabel` | translation or `null` | | a clearer label if two words in a group translate the same way |
| `examPrompt` | translation or `null` | | the exam question if the 1st translation is ambiguous |
| `gap` | object | see below | the gap sentence |
| `gap.before` / `gap.after` | text | ≤ 200 | what comes before / after the gap |
| `gap.accepted` | answers | 1 to 8 | **without** article |
| `gap.referenceTargetIds` | 4 ids | `.length(4)` | 4 words from the lesson shown as hints, including this one |
| `gap.explanation` | localized | | correction |
| `listeningOptionTargetIds` | 4 ids | `.length(4)` | the 4 choices of the listening exercise |

What the schema does **not** check (that's `validation/vocabulary.ts`): only nouns have a gender, the article matches the gender, the ids point to real words, etc.

Shortened real example (`fr-classroom-objects`):

```json
{
  "id": "livre", "term": "livre",
  "translations": { "en": ["book"], "de": ["Buch"] },
  "wordClass": "noun", "genders": ["masculine"], "number": "singular",
  "teachingForm": "un livre", "examForms": ["un livre"],
  "articleException": null, "genderVariants": [],
  "pronunciation": "/œ̃ livʁ/", "difficulty": "core",
  "context": { "sentence": "Je lis un livre.", "translation": { "en": "I am reading a book.", "de": "Ich lese ein Buch." } },
  "ambiguityNote": null,
  "explanation": { "en": "Livre is masculine, so its indefinite article is un.", "fr": "…", "de": "…" },
  "genderExplanation": { "en": "Livre is masculine, so its indefinite article is un.", "fr": "…", "de": "…" },
  "matchingLabel": null,
  "examPrompt": { "en": "a book", "de": "ein Buch" },
  "gap": {
    "before": "Je lis un ", "after": ".",
    "accepted": { "answers": ["livre"] },
    "referenceTargetIds": ["livre", "chaise", "porte", "gomme"],
    "explanation": { "en": "You read a book; you cannot read a chair, a door or an eraser.", "fr": "…", "de": "…" }
  },
  "listeningOptionTargetIds": ["livre", "cahier", "sac", "table"]
}
```

### 3.3 `vocabularyGroupSchema`: a group of words

| Field | Type | Rule | Why |
|---|---|---|---|
| `id` | id | | |
| `label` | localized label | ≤ 120 | group title |
| `targetIds` | ids | 1 to 16 | the words in the group |
| `introduction` | localized long text | ≤ 1200 | in **simple Markdown** (see `parseRichText` in [domain.md](domain.md)) |

```json
{
  "id": "materiel",
  "label": { "en": "School supplies", "fr": "Le matériel", "de": "Schulmaterial" },
  "targetIds": ["livre", "cahier", "stylo", "crayon", "gomme", "regle"],
  "introduction": { "en": "Here are **six school supplies** you use every day:\n\n- `un livre`\n- `un cahier`…", "fr": "…", "de": "…" }
}
```

### 3.4 `vocabularyBriefSchema(lang)`: the whole file

`...envelopeShape` + :

| Field | Type | Rule | Why |
|---|---|---|---|
| `kind` | literal | `"vocabulary"` | |
| `theme` | `ThemeSchema` | 14 themes | e.g. `education` |
| `coverageNotes` | localized long | | for the reviewer |
| `targetCount` | integer | 1 to 60 | must equal the number of words (checked elsewhere) |
| `countRationale` | localized | | for the reviewer |
| `difficultyBalance` | localized | | for the reviewer |
| `prerequisites` | localized | 0 to 4 | for the reviewer |
| `groups` | groups | 1 to 6 | |
| `targets` | words | 1 to 60 | |
| `scoring` | policy | 35/65/0.5 | |

### 3.5 `vocabularyContentSchema(lang)`: the **built** lesson

Nobody writes this file. This schema describes what `vocabularyLesson()` **must return**. The tests check it.

- `steps`: 6 or 7 steps (`.min(VOCABULARY_STAGES.length).max(VOCABULARY_STAGES.length + 1)`, so 6 to 7). Why 7 for 6 stages? The `practice` stage has **two** steps (the gaps, then listening). A lesson with no gendered noun has no gender step: 6 steps.
- Each step: `id`, `stage` (one of the 6 stages), `role` (`introduction` / `exercise` / `overview` / `exam`), `label`, `pages` (1 to 60).
- Each page: `pageId`, `estimatedDurationS`, `timeLimitS` (nullable: exam only), `instructions`, `items` (1 to 12).
- An item is a `discriminatedUnion` on `type`, 8 shapes: `vocabulary_introduction`, `vocabulary_flashcards`, `vocabulary_matching` (2 to 12 pairs), `vocabulary_gender_select`, `vocabulary_typed_gap`, `vocabulary_listening_choice`, `vocabulary_translation_exam`, `vocabulary_listening_dictation`.
- `unit = { answerExplanation }` is spread (`...unit`) into each graded exercise.

**`discriminatedUnion`, as a picture**: a storage box with a `type` label on each object. Zod reads the label first, then checks the object against the right shape. It's faster and the errors are clearer than with a plain union.

---

## 4. `grammar.ts`: the grammar lesson

Two files. The brief plans **rules → blocks → exercises → exam**. The content writes each item.

### 4.1 Constants

| Name | Value | Meaning |
|---|---|---|
| `GRAMMAR_EXERCISE_TYPES` | 7 types | `grammar_person_matching`, `grammar_pronoun_form_match`, `grammar_pronoun_form_typing`, `grammar_gap_choice`, `grammar_gap_typing`, `grammar_word_order`, `grammar_error_spotter` |
| `PRONOUN_FORM_TYPES` | first 3 | "one form per person" exercises (je suis, tu es…) |
| `PRONOUN_FORM_TOPICS` | `pronouns`, `verbs_morphology`, `verb_usage` | the only topics where these exercises make sense |
| `PERSON_MATCHING_TOPICS` | `fr`/`de`: `pronouns`, `verbs_morphology`; `en`: `pronouns` | topics that **must** have a `grammar_person_matching`. Not English `verbs_morphology`: the English verb barely changes (I play, you play). |
| `PERSON_MATCHING_EXEMPT` | `fr-imperative-mood`, `de-imperative-du-ihr`, `de-imperative-sie` | the imperative has too few persons for a table |
| `PERSONS` | `1sg, 2sg, 3sg, 1pl, 2pl, 3pl` | the 6 persons, in order |
| `GRAMMAR_LENGTH` | see below | minimum length |
| `GRAMMAR_EXAM_TYPES` | `grammar_gap_typing`, `grammar_pronoun_form_typing`, `grammar_word_order` | in the exam, the learner **produces** the answer, no multiple choice |

`GRAMMAR_LENGTH`:

| Key | Value | Meaning |
|---|---|---|
| `minPracticeUnits` | 22 | at least 22 graded answers in practice |
| `minExamUnits` | 10 | at least 10 in the exam |
| `examPages` | `[2, 4]` | 2 to 4 exam pages |
| `exercisesPerBlock` | `[2, 4]` | 2 to 4 exercises per block |
| `secondsPerUnit` | `[6, 40]` | a page's duration ÷ number of answers |
| `explanationSeconds` | `[45, 240]` | an explanation page lasts 45 to 240 s |

A "graded unit" = one corrected answer: an item, or a **row** for an item with rows (a table of 6 persons = 6 units). Only `exercisesPerBlock[1]` (the max of 4) is in the schema. The rest is checked by `grammarLength.ts`.

### 4.2 `grammarBriefSchema(lang)`

| Field | Type | Rule | Why |
|---|---|---|---|
| `kind` | literal | `"grammar"` | |
| `topic` | `TopicSchema` | 13 topics | e.g. `verbs_morphology` |
| `scopeBoundaries` | localized | | what the lesson covers or not (reviewer) |
| `prerequisites` | localized | 0 to 4 | reviewer |
| `rules` | `{ id, summary }` | 1 to 12 | the rules taught; everything refers to them by id |
| `blocks` | blocks | **2 to 4** | the teaching blocks |
| `blocks[].title` | label | | |
| `blocks[].ruleIds` | ids | ≥ 1 | rules taught in this block |
| `blocks[].explanationPlan` | localized long | | what the explanation page must say |
| `blocks[].explanationDurationS` | duration | 5 to 3600 | |
| `blocks[].examples` | `{ text, translation }` | 1 to 8 | |
| `blocks[].pitfalls` | localized | 0 to 4 | common mistakes |
| `blocks[].exercises` | `{ id, type, itemCount, ruleIds, estimatedDurationS }` | 1 to 4 | the plan for each exercise |
| `newVerbs` | `{ infinitive, translations }` | 0 to 12 | verbs not seen yet |
| `feedbackPlaceholder` | `{ estimatedDurationS }` | | fixed page before the exam |
| `exam.pages` | `{ pageId, type, itemCount, ruleIds, estimatedDurationS, timeLimitS }` | 1 to 20 | `type` limited to `GRAMMAR_EXAM_TYPES` |
| `scoring` | policy | | |

Shortened real example (`fr-er-verbs-present`):

```json
{
  "kind": "grammar", "topic": "verbs_morphology",
  "rules": [{ "id": "rule-er-endings", "summary": { "en": "Regular -er verbs take the endings -e, -es, -e, -ons, -ez, -ent…", "fr": "…", "de": "…" } }],
  "blocks": [{
    "id": "block-endings", "ruleIds": ["rule-er-endings"], "explanationDurationS": 120,
    "exercises": [
      { "id": "ex-b1-match",  "type": "grammar_person_matching", "itemCount": 1, "ruleIds": ["rule-er-endings"], "estimatedDurationS": 60 },
      { "id": "ex-b1-choice", "type": "grammar_gap_choice",      "itemCount": 4, "ruleIds": ["rule-er-endings"], "estimatedDurationS": 40 }
    ]
  }],
  "exam": { "pages": [{ "pageId": "exam-forms", "type": "grammar_pronoun_form_typing", "itemCount": 2,
                        "ruleIds": ["rule-er-endings", "rule-elision"], "estimatedDurationS": 90, "timeLimitS": 150 }] }
}
```

### 4.3 `grammarItemSchema(lang)`: the 9 kinds of item

| `type` | Main fields | Role |
|---|---|---|
| `grammar_explanation` | `heading`, `text` (simple Markdown), `formTable` (0 to 12 `subject/form/example` rows), `examples` | a block's explanation; nothing to answer |
| `production_feedback_placeholder` | `itemId` | the fixed page before the exam |
| `grammar_person_matching` | `mode` (`translation`/`forms`), `rows` (3 to 6: `person`, `pronoun`, `native`, `answer`) | link each person to its answer |
| `grammar_pronoun_form_match` | `tokens` (2 to 12), `rows` (`pronoun`, `validForms`) | drag the right form |
| `grammar_pronoun_form_typing` | `rows` (`pronoun`, `accepted`) | type the right form |
| `grammar_gap_choice` | `before`, `after`, `choices` (exactly 4), `answerChoiceId`, `hint` | pick the missing word |
| `grammar_gap_typing` | `before`, `after`, `accepted`, `hint` | type the missing word |
| `grammar_word_order` | `tokens` (2 to 16), `acceptedOrders` (1 to 4 orders) | put back in order |
| `grammar_error_spotter` | `tokens`, `faultyTokenId`, `correction { mode, accepted, choices }` | find the wrong word, then correct it |

- `scored = { ruleIds, answerExplanation }` is spread into the single-answer items.
- `TokenSchema = { tokenId, text }`: each word has its own id, so the **same** word can appear twice.
- In `translation` mode, a row has `native` and `pronoun: null`; in `forms` mode, the reverse. **The schema accepts both** (everything is `nullable`); it's the validator that enforces consistency.

Real example (one row of a `grammar_person_matching` in `forms` mode):

```json
{ "person": "1sg", "pronoun": "je", "native": null, "answer": "parle",
  "answerExplanation": { "en": "With je, the ending is -e: je parle.", "fr": "…", "de": "…" } }
```

### 4.4 `grammarContentSchema(lang)`

- `steps`: **6 to 20**. Each step: `id`, `role` (`explanation`/`exercise`/`feedback`/`exam`), `blockId` (nullable: `null` for feedback and exam), `label`, `pages` (1 to 20).
- Page: `pageId`, `estimatedDurationS`, `timeLimitS` (nullable), `instructions`, `items` (1 to 12).

Real example: the 11 steps of `fr-er-verbs-present`:

```
block-endings-explanation  explanation  block-endings
ex-b1-match                exercise     block-endings
ex-b1-choice               exercise     block-endings
ex-b1-typing               exercise     block-endings
block-sound-explanation    explanation  block-sound
ex-b2-forms … ex-b2-order  exercise     block-sound   (4 steps)
feedback                   feedback     null
exam                       exam         null          (3 pages)
```

---

## 5. `functions.ts`: the "functions" lesson

"What to say in a situation" (greeting, ordering…). Brief = situation, 2 roles, expressions, a few words.

### 5.1 Constants

| Name | Content |
|---|---|
| `FUNCTIONS_LIMITS` | `expressions [4, 10]`, `words [0, 6]`, `dialogueLines [8, 14]`, `examReplies [4, 8]`, `examGaps [3, 10]`, `distractors [0, 3]` |
| `FUNCTIONS_PAGE_RULES` | the seconds per card, line, pair… (e.g. `expressionCardS: 12`, `dialogueBaseS: 20`, `dialogueLineS: 12`, `matchingPageSize: 6`, `replyPageSize: 4`, `timeLimitFactor: 1.5`) |
| `FUNCTIONS_STAGES` | `flashcards, dialogue, matching, gender, dialogue_gaps, word_order, listening, exam`; `gender` only if there are nouns: 7 or 8 steps |

### 5.2 The brief

| Schema | Fields | Rules |
|---|---|---|
| `functionsExpressionSchema(lang)` | `id`, `text` (without "…"), `openEnd` (boolean), `translations`, `explanation`, `example { text, translation }` | `openEnd: true` = start of a sentence, displayed `Je voudrais …` |
| `functionsWordSchema(lang)` | `id`, `term`, `teachingForm`, `translations`, `wordClass`, `genders` (0 to 3), `explanation`, `example` | a reduced version of a vocabulary word |
| `functionsRoleSchema(lang)` | `id`, `label` (learned language), `translation` | one of the 2 people speaking |
| `functionsBriefSchema(lang)` | envelope + `kind: "functions"`, `theme`, `situation`, `coverageNotes`, `prerequisites` (0 to 4), `roles` (**exactly 2**), `expressions` (4 to 10), `words` (0 to 6), `scoring` | |

Real example (`fr-greetings-and-goodbyes`):

```json
{
  "roles": [
    { "id": "marc", "label": "Marc", "translation": { "en": "Marc", "de": "Marc" } },
    { "id": "lea",  "label": "Léa",  "translation": { "en": "Léa",  "de": "Léa" } }
  ],
  "expressions": [{
    "id": "bonjour", "text": "Bonjour", "openEnd": false,
    "translations": { "en": ["Hello", "Good morning"], "de": ["Guten Tag", "Guten Morgen"] },
    "explanation": { "en": "The standard greeting from the morning until the evening, polite with everyone.", "fr": "…", "de": "…" },
    "example": { "text": "Bonjour, madame.", "translation": { "en": "Hello, madam.", "de": "Guten Tag." } }
  }],
  "words": []
}
```

### 5.3 The content: 9 kinds of item

| `type` | Role |
|---|---|
| `function_flashcards` | cards; `side` = `expressions` or `words`, `ids` |
| `function_dialogue` | the model dialogue, 8 to 14 lines (`lineId`, `roleId`, `text`, `translation`, `note`, `expressionIds`) |
| `function_gender_select` | pick the gender of each noun |
| `function_matching` | match translation ↔ expression or word; 2 to 6 pairs |
| `function_word_order` | put the words back in order; `context` and `roleId` are `null` in practice; in the exam, with context and 0 to 3 trap words (`distractorTokenIds`) |
| `function_listening_choice` | hear a line, pick one of 4 replies |
| `function_dialogue_gap_choice` | a line with a gap; pick one of 4 expressions (`choiceExpressionIds`, exactly 4) |
| `function_translation_exam` | exam: read a word's translation, type the word with its article |
| `function_dialogue_gap_typing` | exam, last page: a new dialogue with gaps to type |

`functionsContentSchema(lang)`: envelope + `kind`, `theme`, `steps` (7 to 8; `stage`, `role` = `presentation`/`exercise`/`exam`, `pages` 1 to 20). A page has 1 to 6 items (the limit reuses `FUNCTIONS_LIMITS.words[1]`, which is also 6).

Real (`fr-greetings-and-goodbyes`, no words, so no `gender` step): `flashcards, dialogue, matching, dialogue_gaps, word_order, listening, exam` = 7 steps.

---

## 6. `reading.ts`: the reading lesson

Learn 4 to 6 keywords, then read a real document (text message, article…), then an exam on a **new** document.

### 6.1 Constants

| Name | Content |
|---|---|
| `READING_GENRES` | 21 genres: `text_message`, `email`, `menu`, `article`, `poem`, `other`… |
| `READING_WORDS` | word count per level, e.g. A1 `main [40, 80]`, `exam [20, 40]`; C2 `main [550, 700]`, `exam [275, 350]` |
| `READING_LIMITS` | `keywords [4, 6]`, `detailQuestions [3, 4]`, `examQuestions 5`, `options [3, 4]`, `paragraphs [1, 12]`, `orderPieces [3, 6]`, `skimSeconds [15, 300]` |
| `READING_STAGES` | `flashcards, matching, skim, detail, structure, exam` (6, one page each) |
| `SKIM_FOCUS` | `genre, author, purpose`: what the skim question is about |
| `READING_QUESTION_TYPES` | `reading_choice`, `reading_true_false` |
| `TRUE_FALSE_LABELS` | `Vrai/Faux`, `Richtig/Falsch`, `True/False`; read only by the player (`player/readingPlan.ts`) |

**Important rule**: documents, questions and choices stay in the **language being learned**. Translating them would give away the answers. Only instructions and corrections are in `{ en, fr, de }`.

### 6.2 The brief

| Field | Rule | Why |
|---|---|---|
| `kind: "reading"`, `theme`, `genre` | | |
| `situation`, `readerTask` | localized | who writes to whom; what the learner has to find |
| `keywords` | 4 to 6 `{ id, term, translations, explanation }` | the keywords |
| `documents.main` / `documents.exam` | `{ targetWords (10 to 1000), contents }` | the plan for each document |
| `skim.focus` | `SKIM_FOCUS` | |
| `detailQuestions` | 3 to 4 `{ id, type, focus }` | |
| `exam.types` | 1 to 2 types | the types allowed in the exam |
| `scoring` | | |

Real (`fr-reading-a-magazine-portrait`, B1, genre `article`):

```json
{
  "keywords": [{ "id": "reconversion", "term": "une reconversion",
                 "translations": { "en": ["career change"], "de": ["Berufswechsel", "Neuanfang im Beruf"] },
                 "explanation": { "en": "A complete change of profession, often as an adult…", "fr": "…", "de": "…" } }],
  "documents": { "main": { "targetWords": 230, "contents": { "…": "…" } }, "exam": { "targetWords": 105, "contents": { "…": "…" } } },
  "skim": { "focus": "purpose" },
  "detailQuestions": [{ "id": "q-why", "type": "reading_choice", "focus": { "…": "…" } }],
  "exam": { "types": ["reading_choice", "reading_true_false"] }
}
```

(230 is indeed within B1 `main [150, 250]`, 105 within B1 `exam [75, 125]`.)

### 6.3 The content

- `ReadingDocumentSchema`: `documentId` (`main`/`exam`), `title` (nullable), `meta` (0 to 4 short lines: sender, date…), `paragraphs` (1 to 12, each ≤ 1200), `highlights` (0 to 24 `{ keywordId, text }`, empty for the exam).
- `readingItemSchema`: 7 kinds: `reading_flashcards`, `reading_keyword_matching`, `reading_document` (`view` = `skim`/`open`/`exam`, `skimSeconds` nullable), `reading_skim_choice`, `reading_choice`, `reading_true_false`, `reading_order`. **It's not a function of `lang`**: no item has a translation.
- Page: 1 to 6 items (the document + 5 questions in the exam).
- `readingContentSchema(_lang)`: envelope + `kind`, `theme`, `genre`, `documents` (exactly 2), `steps` (exactly 6, one page each). The `_` in `_lang` means "unused parameter": it's there so the 4 kinds are called the same way.

Real (`fr-reading-a-magazine-portrait`):

```
flashcards : reading_flashcards                                   50 s
matching   : reading_keyword_matching                             50 s
skim       : reading_document(skim, 130 s) + reading_skim_choice 150 s
detail     : reading_document(open) + 4 questions                120 s
structure  : reading_document(open) + reading_order               60 s
exam       : reading_document(exam) + 5 questions                159 s, countdown 240 s
```

---

## 7. Visual summary of the types (class diagram)

```mermaid
classDiagram
  class Envelope {
    schemaVersion = 2
    id : LessonId
    lang : en, fr, de
    level : A1 to C2
    locales : en, fr, de
    title : text
    objective : en, fr, de
    estimatedMinutes : 1 to 120
    provenance
  }
  class VocabularyBrief {
    kind = vocabulary
    theme
    groups 1 to 6
    targets 1 to 60
    targetCount
  }
  class GrammarBrief {
    kind = grammar
    topic
    rules 1 to 12
    blocks 2 to 4
    exam.pages
  }
  class FunctionsBrief {
    kind = functions
    theme
    roles 2
    expressions 4 to 10
    words 0 to 6
  }
  class ReadingBrief {
    kind = reading
    theme
    genre
    keywords 4 to 6
    documents main and exam
  }
  class LessonContent {
    steps
    pages
    items
  }
  Envelope <|-- VocabularyBrief
  Envelope <|-- GrammarBrief
  Envelope <|-- FunctionsBrief
  Envelope <|-- ReadingBrief
  Envelope <|-- LessonContent
  GrammarBrief ..> LessonContent : plan for
  FunctionsBrief ..> LessonContent : plan for
  ReadingBrief ..> LessonContent : plan for
  VocabularyBrief ..> LessonContent : built by vocabularyLesson
```

("inherits" is a figure of speech: in reality, it's the `...envelopeShape` spread, not a class.)
