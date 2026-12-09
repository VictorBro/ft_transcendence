# The calculations (`domain/`)

> Back to the [README](README.md). Files explained: [`richText.ts`](../../../../packages/shared/src/lessons/domain/richText.ts), [`articles.ts`](../../../../packages/shared/src/lessons/domain/articles.ts), [`vocabularyLesson.ts`](../../../../packages/shared/src/lessons/domain/vocabularyLesson.ts), [`vocabularyAnswers.ts`](../../../../packages/shared/src/lessons/domain/vocabularyAnswers.ts), [`functionsLesson.ts`](../../../../packages/shared/src/lessons/domain/functionsLesson.ts), [`readingLesson.ts`](../../../../packages/shared/src/lessons/domain/readingLesson.ts), [`lessonCopy.ts`](../../../../packages/shared/src/lessons/domain/lessonCopy.ts).

`domain/` holds **pure functions**: they take data, return a result, and touch neither the disk nor the database. They do not check anything themselves: the validators and the author kit use them.

**Key idea**: durations are **never chosen** by the author. They are **computed** by these functions, and the validator computes them again to compare, **down to the second**. The author kit ([`times.ts`](../../../../apps/api/scripts/lessons/times.ts)) uses the **same** functions to write the durations. Since both sides call the same code, they cannot disagree.

---

## 1. `richText.ts`: simple Markdown

Long texts (the introduction of a vocabulary group, a grammar explanation) are written in a **very reduced Markdown**.

**Allowed**: paragraphs (separated by a blank line), `- ` and `1. ` lists, `**bold**`, `` `form` `` (a word in the language being learned). **Forbidden**: `#` headings, `>` quotes, `|` tables, code blocks, `*`/`+` lists, HTML, links, images, `*italic*`, `_italic_`, the text `\n` typed out literally, and markup **inside** other markup.

**Why so strict?** The text is displayed by our own React component ([`rich-text.tsx`](../../../../apps/web/components/lesson/rich-text.tsx)), without `dangerouslySetInnerHTML`. Less syntax = fewer surprises, no injected HTML, and we can **compare** the three languages.

### The types

```ts
export type Inline = { kind: 'text' | 'strong' | 'learning'; text: string };
/** A paragraph (a list of pieces), or a list (one list of pieces per line). */
export type Block =
  { kind: 'paragraph'; inlines: Inline[] } | { kind: 'list'; ordered: boolean; items: Inline[][] };
```

### `parseRichText(source) → { blocks, errors }`

Steps:

1. Windows line endings (`\r\n`) become `\n`; the text is cut at each **blank line** → chunks.
2. For each chunk, spaces at the edges of the lines are removed, and empty lines are thrown away.
3. Forbidden syntax is looked for, line by line (`FORBIDDEN_LINE`, `FORBIDDEN_INLINE`).
4. If **all** lines start with `- ` → bullet list; all with `1. ` (1 or 2 digits) → numbered list.
5. Otherwise → paragraph (the lines are joined back with a space). If a list line is left inside a paragraph → error "a blank line is missing".
6. Each line goes through `parseInlines`, which reads **from left to right**:
   - `**` → looks for the closing `**` → `strong` piece;
   - `` ` `` → looks for the closing `` ` `` → `learning` piece;
   - a lone `*` or a `_` at the start of a word → error;
   - otherwise: text up to the next `*` or `` ` ``. Two texts in a row are **merged**.
   - An unclosed `**` or `` ` `` → error, and the rest of the line is dropped.

It **returns** the errors instead of throwing an exception: the validator can list them all.

Example (taken from [`richText.test.ts`](../../../../packages/shared/src/lessons/domain/richText.test.ts)):

```
Input:
  Learn **these** forms:
  
  - `je suis` – I am
  - `tu es` – you are
  
  1. first
  2. second
  
  A line
  break joins.

Output:
  errors = []
  blocks[0] = paragraph [text "Learn ", strong "these", text " forms:"]
  blocks[1] = list (ordered false) [[learning "je suis", text " – I am"], [learning "tu es", text " – you are"]]
  blocks[2] = list (ordered true)  [[text "first"], [text "second"]]
  blocks[3] = paragraph [text "A line break joins."]
```

Examples of errors:

| Input | Error |
|---|---|
| `# Heading` | `block 1: headings are not allowed` |
| `See [this](http://x.y)` | `block 1: links or images not allowed` |
| `**unclosed` | `block 1: unclosed or empty **bold**` |
| `*italic*` | ``block 1: only **bold** and `form` markup is allowed (found "*")`` |
| `Text\n- item` | `block 1: separate a list from surrounding text with a blank line` |

```mermaid
flowchart TD
  A["source text"] --> B["normalise line endings, cut at blank lines"]
  B --> C["for each chunk: cleaned lines"]
  C --> D["look for forbidden syntax"]
  D --> E{"are all the lines - or 1. ?"}
  E -- yes --> F["list block: parseInlines on each line"]
  E -- no --> G["paragraph block: parseInlines on the joined lines"]
  F --> H["blocks + errors"]
  G --> H
```

### `richTextShape(blocks) → string`

The **skeleton** of the text: `p` for a paragraph, `ul:N` or `ol:N` for a list of N lines, separated by `|`. Example above → `"p|ul:2|ol:2|p"`. The validator requires the **same** skeleton in en, fr and de.

### `learningForms(blocks) → string[]`

All the forms between backticks, in order. Example above → `["je suis", "tu es"]`. They are in the language being learned: they must be **the same** in all three versions.

---

## 2. `articles.ts`: articles per language

| Function / constant | Input → output | Example |
|---|---|---|
| `hasGender(lang)` | language → boolean | `fr` → `true`, `de` → `true`, `en` → `false` |
| `nounGenders(lang)` | language → possible genders | `fr` → `['masculine', 'feminine']`, `de` → `+ 'neuter'`, `en` → `[]` |
| `TEACHING_ARTICLES` | table | `fr`: `un`/`une`, plural `des`; `de`: `der`/`die`/`das`, plural `die`; `en`: `null` |
| `STRIPPED_ARTICLES` | table | articles that a `term` or a gap answer must **not** start with |
| `teachingArticle(lang, form)` | form → the teaching article at the start, or `undefined` | `('de', 'der Tisch')` → `'der'`; `('de', 'Tisch')` → `undefined` |
| `startsWithArticle(lang, text)` | text → does it start with an article? | `('fr', "l'école")` → `true`; `('en', 'the book')` → `true` |
| `isArticle(lang, text)` | text → is it an article on its own? | `('fr', 'un')` → `true` |

Detail: `lower()` lowercases and replaces typographic apostrophes `’` with `'`, so that `l’école` is recognised as `l'école`. For an article that ends with `'` (`l'`), no space is needed after it; for the others, we look for `"article "` with a space (otherwise `"un"` would be seen at the start of `"uniforme"`).

---

## 3. `vocabularyLesson.ts`: building the vocabulary lesson

### `VOCABULARY_TIMING`

The fixed durations, in seconds:

| Key | Value | Key | Value |
|---|---|---|---|
| `introductionBase` | 20 | `introductionPerWord` | 3 |
| `flashcardsPerWord` | 10 | `matchingPerWord` | 10 |
| `matchingGroupSize` | 6 (max pairs per page) | `genderBase` / `genderPerWord` | 20 / 5 |
| `gapPage` | 20 | `listeningPage` | 15 |
| `examPageSize` | 6 | `translationPerWord` / `translationLimitPerWord` | 15 / 20 |
| `dictationPerWord` / `dictationLimitPerWord` | 20 / 30 | | |

### `chunk(list, size) → list[][]`

Cuts a list into **as few pages as possible**, of size ≤ `size`, **as equal as possible**.

```
chunk([1..7], 6)  → [[1,2,3,4], [5,6,7]]     (4 + 3, never 6 + 1)
chunk([1..12], 6) → [[1..6], [7..12]]
```

Calculation: `pages = ceil(n / size)`, then page `i` goes from `round(i × n / pages)` to `round((i+1) × n / pages)`. The `<T>` (generic) means: works for a list of anything.

### `matchingPages(brief) → string[][]`

All the word ids, in group order, cut with `chunk(..., 6)`. Used by the builder **and** by the validator (to check that two words on the same page do not have the same translation).

### `vocabularyLesson(brief) → VocabularyContent`

The "recipe" is always the same:

| Step (`id`) | `stage` | Pages | Duration of one page | Built from |
|---|---|---|---|---|
| `introduction` | introduction | one per group | `20 + 3 × words` | `groups[].introduction` |
| `flashcards` | flashcards | one per group | `10 × words` | `groups[].targetIds` |
| `matching` | matching | `matchingPages` | `10 × words` | `matchingLabel`, `explanation` |
| `overview` (if gendered nouns) | overview | one | `20 + 5 × nouns` | `genderExplanation` |
| `practice` | practice | one per word | 20 | `targets[].gap` |
| `listening` | **practice** | one per word | 15 | `listeningOptionTargetIds` |
| `exam` | exam | translations then dictations, 6 words max per page, per group | `15 × words` / `20 × words`; countdown `20 × words` / `30 × words` | `examPrompt`, `examForms` |

The exam question for a word = its `examPrompt`, otherwise its **1st translation** in each language. The accepted answers come from `vocabularyExamAnswers` (section 4).

Real example: `fr-classroom-objects`, 12 words in 2 groups of 6, all gendered nouns.

```
introduction : 2 × (20 + 3×6)  =  76 s
flashcards   : 2 × (10×6)      = 120 s
matching     : 2 pages of 6 → 2 × 60 = 120 s
overview     : 20 + 5×12       =  80 s
practice     : 12 × 20         = 240 s
listening    : 12 × 15         = 180 s
exam         : translations 2 × (15×6) = 180 s ; dictations 2 × (20×6) = 240 s
total        = 1236 s → round(1236 / 60) = 21 min
```

And the real file does say `"estimatedMinutes": 21`.

**Watch out**: the function assumes a **valid** brief. It uses `targets.get(id)!`; the `!` tells TypeScript "this is never `undefined`", **without checking**. That is why `checkVocabularyBrief` calls it **only if there are no problems at all**.

### `vocabularyMinutes(steps) → number`

Sum of the durations of all the pages, divided by 60, rounded, at least 1.

---

## 4. `vocabularyAnswers.ts`: the answers accepted in the exam

### `vocabularyExamAnswers(target, lang, prompt?) → string[]`

Returns the `examForms`, **plus** the `genderVariants` if the question **does not say** which gender is wanted.

- The question is "specific" (*hinted*) if, **in all** the translation languages, it differs from the word's 1st translation.
- No `prompt` (the **dictation** case, there is no question to read) = specific too: only the `examForms`.
- `new Set` removes the duplicates.

Example (from the code comment): `examForms ["un serveur"]`, `genderVariants ["une serveuse"]`, 1st translation `"waiter"`.

| Question asked | Accepted answers |
|---|---|
| `"waiter"` (= 1st translation, not specific) | `["un serveur", "une serveuse"]` |
| `"waiter (masculine singular form)"` (its `examPrompt`) | `["un serveur"]` |
| dictation (no question) | `["un serveur"]` |

---

## 5. `functionsLesson.ts`: durations of "functions" lessons

### `functionsPageEstimate(items, exam) → seconds`

Sum of the durations of the page's items, with `FUNCTIONS_PAGE_RULES`:

| Item | Duration |
|---|---|
| `function_flashcards` | `12 s × expressions` or `10 s × words` |
| `function_dialogue` | `20 + 12 × lines` |
| `function_gender_select` | `20 + 5 × nouns` |
| `function_matching` | `12 s × expression pairs` or `10 s × word pairs` |
| `function_word_order` | 25 in practice, **30** in the exam (`exam = true`) |
| `function_dialogue_gap_choice` | 15 |
| `function_listening_choice` | 30 |
| `function_translation_exam` | 15 |
| `function_dialogue_gap_typing` | `8 × lines + 20 × lines with a gap` |

Examples: 4 expression cards = 48 s; a 10-line dialogue = `20 + 120 = 140 s`.

### `functionsTimeLimit(estimate) → seconds`

`Math.round(estimate × 1.5)`: 100 s → 150 s. Rounded **to the second** (different from reading).

The next two functions are not mine: Bastian added them for the player (PR #174).

### `expressionDisplay(e) → string`

`openEnd: true` → adds `" …"`: `"Je voudrais"` → `"Je voudrais …"`. Otherwise the text as is.

### `functionsTerms(brief) → Map<id, { display, translations, kind }>`

All the expressions and all the words by id, with their display text (expression through `expressionDisplay`, word through `teachingForm`). Used by the player (`player/`) for the cards and the matching.

---

## 6. `readingLesson.ts`: words and durations of reading lessons

### Constants

- `READING_PAGE_RULES`: `keywordCardS 10`, `keywordPairS 10`, `skimQuestionS 20`, `detailQuestionS 30`, `orderPieceS 15`, `examQuestionS 20`, `timeLimitFactor 1.5`, `roundS 5`.
- `READING_SKIM_WPM`: reading speed in words per minute: A1 75, A2 90, B1 110, B2 130, C1 150, C2 170.

### The functions

| Function | Input → output | Example |
|---|---|---|
| `countWords(text)` | text → number of words (pieces between spaces that contain a letter or a digit) | `"l'heure"` = 1, `"18h30"` = 1, `"€"` = 0 |
| `highlightRanges(text, words)` | where the words are, **as whole words**, with no overlap | `("Entrée libre. Entrées : 5 €", ["Entrée"])` → `[{ at: 0, word: "Entrée" }]` (not the one in « Entrées ») |
| `documentWords(doc)` | document → words of the title + meta + paragraphs | |
| `readingSkimSeconds(doc, level)` | reading time at the level, rounded **up to the next 5**, at least 15 s | 60 words at A1: 48 s → 50 s |
| `readingPageEstimate(items, documents, level, exam)` | page → seconds | see below |
| `readingMinutes(estimates)` | list of seconds → rounded minutes, min 1 | |
| `readingTimeLimit(estimate)` | `1.5 × estimate`, rounded **up to the next 5** | 100 → 150; 101 → 155; 159 → 240 |

`\p{L}` = any letter (accents included), `\p{N}` = any digit; the regex needs the `u` flag.

In `highlightRanges`, when two words overlap: the one that starts **first** wins; on a tie, the **longest**.

`readingPageEstimate`: a document counts according to its view:
- `skim`: its `skimSeconds`;
- `exam`: its reading time at the level;
- `open`: **0** (the question time includes the reading). Questions: 30 s in detail, 20 s in the exam.

Real example (`fr-reading-a-magazine-portrait`, B1): exam page estimated at 159 s → countdown `ceil(238.5 / 5) × 5 = 240 s`.

---

## 7. `lessonCopy.ts`: the fixed texts

The step names ("Flashcards") and the instructions ("Match each word with its translation.") are **the same** in every lesson of a kind. Nobody rewrites them: the code puts them in. Each text exists in `{ en, fr, de }`.

| Export | Content | Read by |
|---|---|---|
| `L(en, fr, de)` | shorthand to write `{ en, fr, de }` | internal |
| `COPY` | `[step name, instruction]` pairs for vocabulary, + explanation, feedback, grammar exam | `vocabularyLesson`, `player/` |
| `EXERCISE_INSTRUCTIONS` | instruction for each of the 7 grammar exercises | only `lessonCopy.test.ts` (the comment says: meant for the author kit) |
| `FUNCTIONS_COPY` | texts of "functions" lessons | only `lessonCopy.test.ts` (same) |
| `READING_COPY` | one pair per reading stage | only `lessonCopy.test.ts` (same) |
| `examInstruction(lang)` | exam instruction that **names the course language**, with "with its article for nouns" only if `hasGender(lang)` | `vocabularyLesson` |
| `dictationInstruction(lang)` | same for the dictation | `vocabularyLesson` |

Note: the real content files already contain these texts (e.g. "Connect each pronoun with its partner." in `fr-er-verbs-present`). No code copies them itself: the author kit sends the whole `domain/lessonCopy.ts` file to the model, in its prompt ([`prompt.ts`](../../../../apps/api/scripts/lessons/prompt.ts), `COMMON` list), and it is the model that copies them. No validator checks that an instruction equals these texts.

```
examInstruction('de').en → "Translate each word into German, with its article for nouns."
examInstruction('en').en → "Translate each word into English."
examInstruction('en').de → "Übersetze jedes Wort ins Englische."
```

`COPY.matching[0]` → `{ en: 'Matching', fr: 'Association', de: 'Zuordnen' }`.
