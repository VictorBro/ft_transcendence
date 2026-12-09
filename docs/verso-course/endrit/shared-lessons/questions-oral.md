# Oral questions on `packages/shared/src/lessons/`

> Back to the [README](README.md). Hide the answer, answer out loud, then check. Each answer fits in 30 seconds.

---

**1. What is a lesson, technically?**

One or two JSON files written in advance and committed: the **brief** (the plan, `content/briefs/<id>.json`) and the **content** (the playable lesson, `content/lessons/<id>.json`). Vocabulary has only the brief: the code builds the lesson with `vocabularyLesson()`. Nothing is generated while the user plays.

**2. Why is this code in `packages/shared` and not in the API?**

Because several programs must apply **the same rules**: the seed, the author kit (`lessons:author`, `lessons:check`), the API tests, and the front end (for `parseRichText`). One single source of truth: if the kit accepts a lesson, the seed accepts it too.

**3. Why Zod?**

TypeScript only checks at compile time. A JSON file read from disk is `unknown`. Zod checks **at runtime** and also gives the TypeScript type (`z.infer`). A single place describes the shape, and the type follows.

**4. What is the difference between a schema and a validator here?**

The schema (`schemas/`) checks the **shape**: fields present, types, lengths, no unknown field. The validator (`validation/`) checks the **meaning**: ids point to something that exists, the content follows the brief, the durations are right. We run the schema first; if it fails, we stop.

**5. Why no `refine` / `superRefine` in the schemas?**

A deliberate choice: the schemas only describe the shape. The rules that compare fields are in `validation/`, written in plain TypeScript, with the `Issues` class. Advantages: readable schemas, checks that can assume a correct shape, and **all** the problems collected with clear messages.

**6. What is `strictObject` for?**

It refuses unknown fields. A typo in a field name (`anwserExplanation`) is caught instead of being ignored. It also refuses an old field such as `nativeLanguage` (tested).

**7. Why are the schemas functions of `lang`?**

The translations go into every language **except** the course one: `{ en, de }` for French, `{ en, fr }` for German, `{ fr, de }` for English. The keys change, so we build the schema for one language (`nativeLocales(lang)`).

**8. What does `validateLesson` return? In what order are the problems?**

`{ ok: true, brief, content, title, summary }` or `{ ok: false, issues }`. Each problem has a path prefixed with `brief.` or `content.`. The brief first. If the brief is invalid, we return **only** its problems: without a valid brief, we cannot check the content against it.

**9. Why collect all the problems instead of throwing an exception?**

So the author fixes everything in one pass. In the author kit, the whole list is sent back to the model, which fixes it and sends back a draft. An exception would only give the first problem: many more round-trips.

**10. Why does `validateLesson` return the parsed files, and not just `ok`?**

Because Zod **transforms**: `trim()` removes the spaces at the edges of texts. So the seed stores the parsed, clean version. Test: `"  Lire un SMS  "` becomes `"Lire un SMS"`. It also returns `title` and `summary`, the columns of the `Lesson` table.

**11. What does `validateLesson` check on top of `validateBrief` and `validateContent`?**

Four things: (1) the content file exists (except for vocabulary); (2) the grammar length rules (`grammarLength.ts`); (3) the title ≤ 80 characters and the objective in the course language ≤ 200, on one line (what the database and the lesson card accept); (4) the content repeats the brief's title and objective word for word.

**12. Why are the grammar length rules separate?**

A short lesson is still **correct**; it is just too short to be published. `validateBrief` and `validateContent` say "correct or not"; `validateLesson` says "publishable or not". The tests have short fixtures that pass both validators but not `validateLesson`.

**13. How do you guarantee that `estimatedMinutes` and the durations are right?**

They are not chosen: they are **computed** by `domain/` (`functionsPageEstimate`, `readingPageEstimate`, `vocabularyLesson`…). The validator computes them again and compares down to the second. The author kit uses the same functions (`apps/api/scripts/lessons/times.ts`) to write the durations. `estimatedMinutes` = sum of the pages ÷ 60, rounded, at least 1 (`checkMinutes`).

**14. What did you change for German and English (PR #162)?**

The rules that were "French" now depend on the language, mostly through `domain/articles.ts`:
- gender: fr masculine/feminine, de + neuter, en none;
- teaching article: fr `un/une/des`, de `der/die/das`, en none (and `articleException` forbidden);
- articles forbidden at the start of an answer: in German all the declined forms (`den`, `dem`, `eines`…);
- the `person_matching` table is only required in English for `pronouns`, and 2sg/2pl can be identical (`you are`);
- German imperatives exempted; an exam instruction that names the course language.

**15. What is `parseRichText` and why such a limited Markdown?**

It splits a text into blocks (paragraphs, lists) and pieces (text, bold, form between backticks), and returns the errors instead of crashing. Limited for three reasons: display by our own React component with no injected HTML; fewer surprises for the author; and we can **compare** the en/fr/de versions (same skeleton `p|ul:6`, same forms between backticks).

**16. What does the `stale` status mean?**

The file is valid, but it was written from an old version of its outline entry or of its brief (the SHA-256 fingerprints in `provenance.inputHashes` no longer match). `validateLesson` does not block on `stale`: only `invalid` blocks. The seed does not pass any fingerprint anyway.

**17. How do you stop an exam from repeating the practice?**

Grammar: `checkFreshExam` fills each sentence with its answer, normalises it (lowercase, no punctuation) and checks that no exam sentence was seen before. Functions: `practiceSentences` gathers all the sentences already seen (examples, dialogue, exercises). Reading: no repeated question, no paragraph copied from the main document.

**18. Why does vocabulary have no content file?**

The lesson **always follows the same recipe** (introduction, cards, matching, gender, gaps, listening, exam). The brief holds all the exercise texts for each word. Writing a content file would be redundant and could contradict the brief. `validateContent` even refuses a content file for vocabulary.

---

## Traps to avoid at the oral

- Do not say "Zod checks everything": Zod checks the **shape**; the meaning is in `validation/`.
- Do not say "the validator stops at the first error": it collects **everything** (except when the schema breaks, or when the structure is too broken to go on: wrong number of steps in grammar, wrong stages in functions, wrong documents/steps in reading).
- Do not confuse `NestedIdSchema` (internal id, digits allowed, 48 max) and `LessonIdSchema` (lesson id, `<lang>-<words>`, no digits, 64 max).
- The `player/` folder (player, score) is not the validator: here, **nothing computes a score**.
