# The prompt, the reply, validation and insertion

> Back to the [module README](README.md).
> Code: [prompts/question-batch.prompt.ts](../../../../apps/api/src/question-generation/prompts/question-batch.prompt.ts), [question-batch.ts](../../../../apps/api/src/question-generation/question-batch.ts), [question-stock.service.ts](../../../../apps/api/src/question-generation/question-stock.service.ts), schemas in [packages/shared/src/schemas/item.ts](../../../../packages/shared/src/schemas/item.ts).

---

## 1. Words to know

- **Prompt**: the text sent to the LLM to tell it what to do.
- **`system` message**: the rules of the game and the model's role ("you are an exam designer"). Long, almost identical from one call to the next.
- **`user` message**: the precise request of this call ("write 13 B1 questions"). Short.
- **CEFR**: the Common European Framework of Reference for language levels, from A1 (beginner) to C2 (mastery).
- **Distractor**: a wrong answer in an MCQ, which must be plausible.
- **Batch**: the set of questions requested in a single call.

`buildQuestionBatchPrompt(cell)` **only produces text**: no network, no database. So it is easy to test ([question-batch.prompt.spec.ts](../../../../apps/api/src/question-generation/prompts/question-batch.prompt.spec.ts)).

---

## 2. How the prompt is assembled

```mermaid
flowchart TD
  Cell["cell = { lang, level, category }"] --> Brief["categoryBrief(cell)"]
  Brief --> Count["count: 13 grammar, 10 vocabulary, 5 reading"]
  Brief --> Rules["rules: rules specific to the category"]
  Brief --> Calib["calibration: how to judge difficulty"]
  Brief --> User["user: the short request"]
  Cell --> Nb["neighbouring levels: lower and upper via LEVELS"]
  Count --> Sys["system = task + RULES + CEFR_LEVEL_REFERENCE + calibration + INTERNAL CALIBRATION CHECK"]
  Rules --> Sys
  Nb --> Sys
  Calib --> Sys
  Ref["CEFR_LEVEL_REFERENCE: fixed text, A1 to C2, distractors, anti-patterns"] --> Sys
  Sys --> Out["{ system, user }"]
  User --> Out
```

Batch sizes (constants from `@ft/shared`, the **same** ones the Zod schema reads, so the prompt and the validation cannot contradict each other):

| Category | Count | Special rule |
|---|---|---|
| `grammar` | 13 = `TOPICS.length` | exactly **one question per topic** |
| `vocabulary` | 10 = `VOCABULARY_BATCH_SIZE` | test vocabulary, not grammar; topic from `VOCABULARY_TOPICS` |
| `reading` | 5 = `READING_BATCH_SIZE` | each question has **its own** passage (`readText`) of 25 to 100 words |

What the prompt does **not** say: the JSON format. It is sent separately to Gemini, as a JSON Schema (`responseJsonSchema`). The prompt only carries the **content** rules.

---

## 3. The real prompt, shortened (cell `fr / B1 / grammar`)

Text produced by `buildQuestionBatchPrompt({ lang: 'fr', level: 'B1', category: 'grammar' })`. The `[...]` mark the cuts; the rest is the exact text from the code.

**`system`**

```text
You are an expert CEFR language exam designer.
Write 13 multiple-choice placement questions for category "grammar", in language "fr", at CEFR level B1.

RULES
- "question" is one sentence with a single blank written "___".
- Write exactly one question for each of these topics, none repeated or skipped: nouns_and_determiners, pronouns, verbs_morphology, verb_usage, syntax_and_sentence_structure, subordinate_clauses, prepositions_and_case, adjectives, adverbs, agreement, negation, comparison_and_quantity, information_structure_and_pragmatics.
- Each question has 4 different options, and "answer" repeats the correct one verbatim. Exactly one option is correct; the other three are plausible but unambiguously wrong (see DISTRACTOR QUALITY).
- Everything (passages, questions, options) is in "fr".
- Calibrate every item with the CEFR LEVEL REFERENCE below. Each item must be clearly harder than typical A2 material. No item may require knowledge normally associated with B2 or above.
- No two questions in the batch may be the same.

CEFR LEVEL REFERENCE: USE THIS AS THE PRIMARY DIFFICULTY CALIBRATION
[...]
B1: Intermediate / Threshold
- Overall ability: functionally independent in most familiar situations. [...]
- Grammar: systematic use of the main tenses [...]; basic conditionals [...]; relative clauses; [...]
- Examples: "If I had more time, I ___ take a course in Spanish." (would); [...]
[... A1 to C2, FUNDAMENTAL CALIBRATION RULE, DISTRACTOR QUALITY, ANTI-PATTERNS ...]

TOPIC CALIBRATION
Each topic must be tested at the depth appropriate to B1, not at its most advanced form. [...] The blank must target the linguistic point of the topic; the rest of the sentence must stay within B1.

INTERNAL CALIBRATION CHECK
Before writing each item, silently verify:
1. What linguistic ability is this question testing?
2. Is that ability appropriate for B1?
[... 3 to 8 ...]
Revise the item if any answer is unsatisfactory. Never put this check or your reasoning in the reply.
```

**`user`**

```text
Write 13 B1 grammar questions in "fr", one per topic.
```

Points I need to be able to make:

- The sentence "harder than typical A2 / nothing B2 or above" comes from `lower` and `upper`, computed with `LEVELS.indexOf(level)`. For A1 there is no `lower`, for C2 no `upper`: the sentence is simply left out.
- The examples in the CEFR reference are **in English** and the prompt says **not to copy or translate them**. So a single text serves all three languages.
- The "internal check" asks the model to review its own work **silently**: the reasoning must not appear in the JSON reply.

---

## 4. The full request as the service sees it

In `QuestionStockService.generate`:

```ts
const request = {
  purpose: `question-batch:${cell.category}`,
  schema: generatedBatchSchema(cell.category),
  ...buildQuestionBatchPrompt(cell),
} as const;
```

For `fr / B1 / grammar`: `purpose` is `"question-batch:grammar"`, and the schema expects 13 items, one per topic. `...` (spread) copies the `system` and `user` fields into the object. `as const` keeps `purpose` as the exact text `"question-batch:grammar"` and not just `string`, so that it matches the `LlmPurpose` type.

---

## 5. A reply from Gemini (illustrative example)

> This example has the **exact shape** that `gemini.provider.ts` reads (`candidates`, `finishReason`, `parts`, `usageMetadata`), but the questions are an example written for this course, not a capture of a real call. The token counts are indicative.

```json
{
  "candidates": [
    {
      "finishReason": "STOP",
      "content": {
        "parts": [
          { "text": "I need to check each topic...", "thought": true },
          { "text": "{\"items\":[{\"topic\":\"subordinate_clauses\",\"question\":\"Bien qu'il ___ fatigué, il est venu à la réunion.\",\"options\":[\"soit\",\"est\",\"était\",\"sera\"],\"answer\":\"soit\"},{\"topic\":\"pronouns\",\"question\":\"C'est le livre ___ je t'ai parlé hier.\",\"options\":[\"dont\",\"que\",\"qui\",\"où\"],\"answer\":\"dont\"}, ... 11 more ...]}" }
        ]
      }
    }
  ],
  "usageMetadata": { "promptTokenCount": 5200, "candidatesTokenCount": 1400, "thoughtsTokenCount": 300, "totalTokenCount": 6900 }
}
```

What the provider does, in order (`replyText` then `parseReply`):

1. No `promptFeedback.blockReason`: not blocked.
2. `finishReason === "STOP"`: complete reply.
3. Keeps the `parts` **without** `thought: true`, joins their `text`.
4. `JSON.parse` → an object `{ items: [...] }`.
5. `generatedBatchSchema('grammar').safeParse(object)`:
   - `items` has exactly 13 elements;
   - the 13 `topic` values are all different (one per topic);
   - each item has 4 non-empty options that are **all different**;
   - `answer` is **in** `options` (word for word).
6. Log: `question-batch:grammar on gemini-3.6-flash: 5200 in, 1400 out, 300 thinking, 6900 total tokens, 8123 ms`.

The schema is **not strict**: if the model adds a field (`"level": "B1"`), it is ignored instead of failing the batch. The level and the time come from the server anyway.

---

## 6. Deduplication and inserted rows

### 6.1 `freshItems`

```mermaid
flowchart LR
  Stored["Questions already in the database for fr/B1/grammar"] --> Keys["Set of keys: normalise(readText) + line break + normalise(question)"]
  Items["13 items from the LLM"] --> Loop{"key already in the Set?"}
  Keys --> Loop
  Loop -->|"yes"| Drop["we drop the item"]
  Loop -->|"no"| Keep["we keep it, and add the key to the Set"]
```

`normalise` = `trim` + lowercase + several spaces → one. So `"Bien qu'il  ___ fatigué"` and `"bien qu'il ___ fatigué"` are **the same** text. Adding the key to the `Set` when keeping an item also removes duplicates **within** the batch.

### 6.2 `toRows`

```ts
items.map((item) => ({ ...item, ...cell, sourceId: null, timeLimitS }));
```

A row actually inserted, for the first item of the example:

```json
{
  "topic": "subordinate_clauses",
  "question": "Bien qu'il ___ fatigué, il est venu à la réunion.",
  "options": ["soit", "est", "était", "sera"],
  "answer": "soit",
  "lang": "fr",
  "level": "B1",
  "category": "grammar",
  "sourceId": null,
  "timeLimitS": 60
}
```

`id`, `createdAt`, `updatedAt` are filled in by Postgres / Prisma (`@default(uuid())`, `@default(now())`, `@updatedAt`). `readText` is missing → `NULL` in the database.

### 6.3 `TIME_LIMIT_S`: the time comes from the server

Seconds per question (table from [docs/content/item-bank.md](../../../content/item-bank.md); only reading has ranges there, and the code takes their upper value):

| | A1 | A2 | B1 | B2 | C1 | C2 |
|---|---|---|---|---|---|---|
| vocabulary | 30 | 45 | 45 | 45 | 60 | 60 |
| grammar | 30 | 45 | 60 | 60 | 75 | 90 |
| reading | 75 | 105 | 90 | 120 | 165 | 180 |

`Record<QuestionCategory, Record<Level, number>>`: TypeScript checks that no category and no level is forgotten.

### 6.4 The insertion

```ts
const { count } = await this.prisma.questionBank.createMany({
  data: toRows(cell, freshItems(items, stored)),
});
```

A single SQL query for all the rows. `count` = number actually inserted. If `count` is 0 (the model only wrote questions we already had), the cell is paused for 10 minutes.

---

## 7. Oral questions on this part

**Q: Why separate `system` and `user`?**

A: `system` = the rules, long and stable. `user` = the short request of the call. It is the format the Gemini API expects (`systemInstruction` and `contents`).

**Q: Why not describe the JSON in the prompt?**

A: We send it as a JSON Schema (`responseJsonSchema`), generated from the Zod schema. A single source of truth: the format cannot drift apart between the prompt and the validation.

**Q: Why isn't the model asked for the level in its reply?**

A: The model could get it wrong and file a question under the wrong level. `toRows` takes the level of the cell, never the model's.

**Q: Why one question per topic in grammar?**

A: To cover all the grammar points in a balanced way, and the Zod schema checks it (`new Set(items.map((i) => i.topic)).size === TOPICS.length`).

**Q: Why English examples for every language?**

A: Only one text to maintain. The prompt says not to copy them: they show the **difficulty**, and the model builds the equivalent in the target language.
