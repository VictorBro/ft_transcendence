# The lesson kinds on screen: grammar, vocabulary, functions

> PR **#192** (issue #146: the grammar renderers and the matching board) and **#197** (issues #147 and
> #149: vocabulary and functions, with the flashcards, the gender page, the sliding matching board and
> the Listen buttons).
> The player that hosts these components is in [lesson-player-web/](../lesson-player-web/README.md).
> The page views they receive are built on the server, in [lesson-player-core/](../lesson-player-core/README.md).
> **Reading** (`kinds/reading.tsx`, `reading-start.tsx`, `reading.test.tsx`) is **Endrit's** (#203) and
> is not explained here.

---

## 1. What it is for

The player (part 4) knows nothing about kinds. It looks up a **renderer** for each item type in a
registry and gives it the same props. This part is those renderers: how each item type of grammar,
vocabulary and functions looks and behaves, plus the shared pieces they are built from.

| Kind | What the learner does |
| --- | --- |
| **Grammar** | reads an explanation with a form table, then matches persons to forms, types forms, fills gaps, orders words, spots a wrong word. |
| **Vocabulary** | reads a group introduction, turns flashcards, matches words to translations, picks genders, fills typed gaps with four reference words, then translates words in the exam (with the article). |
| **Functions** | turns expression flashcards, reads a model dialogue line by line, matches, fills dialogue gaps, orders words of a reply, picks a reply after listening, then an exam in three parts. |

All of this is drawn from the **page view** only. A renderer never sees an answer before Check: the
right answer, the right card, the teaching form of a noun all arrive with the **feedback**.

### Technical words

| Word | Plain meaning |
| --- | --- |
| **Renderer** | The React component that draws one item type. |
| **B1, B2, B3, B4** | The names of the building blocks in the mockups: B1 unit controls, B2 matching board, B3 flashcards, B4 gender page. |
| **Hold** | An item holding back the page's main button: `block` (disabled), `nudge` (first press shows a note), `step` (the item borrows the button). See part 4. |
| **`speechSynthesis`** | The browser's text-to-speech API. It may have no voice at all (many headless browsers). |
| **`useSyncExternalStore`** | A React hook to read a value that lives outside React (here: the browser's voice list) and re-render when it changes. |
| **Web Animations API** | `element.animate([...keyframes], { duration })`: an animation started from JavaScript. |
| **`ResizeObserver`** | Calls back when an element changes size. Used to redraw the curves. |
| **`requestAnimationFrame`** | Runs a function before the next screen paint, about 60 times a second. |
| **Teaching form** | How a noun is taught, with its article: `un cahier`. The bare **term** is `cahier`. |
| **Plurale tantum** | A noun used only in the plural (`des lunettes`). |
| **Reference cards** | The four words shown above a vocabulary typed gap; the answer is one of them. |

---

## 2. The files

`K` = `apps/web/components/lesson/kinds/`, `C` = `apps/web/components/lesson/`

| File | Role | Author |
| --- | --- | --- |
| [K/grammar.tsx](../../../../apps/web/components/lesson/kinds/grammar.tsx) | The 8 grammar renderers. | mine (#192; in #197 the person board got `persons`) |
| [K/grammar-start.tsx](../../../../apps/web/components/lesson/kinds/grammar-start.tsx) | `NewVerbs`: the table of new verbs on the lesson page. | mine (#192) |
| [K/vocabulary.tsx](../../../../apps/web/components/lesson/kinds/vocabulary.tsx) | The 6 vocabulary renderers, `ExamWord`, `TranslationExam`, `useGenderLabel`. | mine (#197) |
| [K/vocabulary-start.tsx](../../../../apps/web/components/lesson/kinds/vocabulary-start.tsx) | `wordCount`: "About 14 minutes · 8 words". | mine (#197); **Endrit** (#203) limited it to vocabulary, since reading also has `words` |
| [K/functions.tsx](../../../../apps/web/components/lesson/kinds/functions.tsx) | The 9 functions renderers. | mine (#197) |
| [K/functions-start.tsx](../../../../apps/web/components/lesson/kinds/functions-start.tsx) | `Situation` on the lesson page. | mine (#197) |
| [C/flashcards.tsx](../../../../apps/web/components/lesson/flashcards.tsx) | B3, the flashcards. | mine (#197) |
| [C/gender-page.tsx](../../../../apps/web/components/lesson/gender-page.tsx) | B4, the gender page. | mine (#197) |
| [C/matching-pairs.tsx](../../../../apps/web/components/lesson/matching-pairs.tsx) | B2 `pairs` layout: two columns, curves, the slide after Check, `checkedRows`. | mine (#192, #197) |
| [C/speech.tsx](../../../../apps/web/components/lesson/speech.tsx) | `useSpeech`, `ListenButton`, `stopSpeech`. | mine (#197). **Endrit** (#214) changed the voice choice and rate: `pickVoice`, `SPEECH_RATE` and `spokenText` come from his `lib/speech/voice.ts`. |
| [lib/lesson/gap.ts](../../../../apps/web/lib/lesson/gap.ts), [lib/lesson/gap.test.ts](../../../../apps/web/lib/lesson/gap.test.ts) | `gluedAfter`: no space between a gap and a following full stop. | mine (#197) |
| [app/lesson.css](../../../../apps/web/app/lesson.css) | The sections "B3, the flashcards", "B4, the gender page", "Functions (#149)", the matching board and person board rules. | mine (reading sections are Endrit's) |

The B1 controls (`controls.tsx`), the `drag` layout of the board (`board.tsx`) and `Units` are part 4.

---

## 3. The code, piece by piece

### 3.1 The renderer contract

Each kind exports a map from item type to component:

```ts
// K/grammar.tsx
export const grammarRenderers: ItemRenderers = {
  grammar_explanation: Explanation,
  grammar_person_matching: PersonMatching,
  grammar_pronoun_form_match: PronounFormMatch,
  grammar_pronoun_form_typing: PronounFormTyping,
  grammar_gap_choice: GapChoice,
  grammar_gap_typing: GapTyping,
  grammar_word_order: WordOrder,
  grammar_error_spotter: ErrorSpotter,
};
```

`ItemRenderers` is typed `{ [T in ItemViewType]?: ComponentType<ItemProps<T>> }`. So
`ItemProps<'grammar_gap_choice'>` gives `item` exactly the shape of a gap choice view (`hint`, `units`),
and TypeScript refuses a component written for another type.

Most renderers are a few lines: they wrap shared pieces.

```tsx
// K/grammar.tsx
function GapChoice({ item, ...props }: ItemProps<'grammar_gap_choice'>) {
  return (
    <ItemCard>
      <Hint hint={item.hint} />
      <Units units={item.units} {...props} />
    </ItemCard>
  );
}
```

### 3.2 Grammar

| Item type | Renderer | Built from |
| --- | --- | --- |
| `grammar_explanation` | `Explanation` | heading, `RichText` (part 4), the form table (subject, form, example), the examples |
| `grammar_person_matching` | `PersonMatching` | `MatchingBoard layout="pairs" persons` |
| `grammar_pronoun_form_match` | `PronounFormMatch` | `MatchingBoard layout="drag"` |
| `grammar_pronoun_form_typing` | `PronounFormTyping` | `Units` of text units, one row per pronoun (`lesson-form-rows`) |
| `grammar_gap_choice`, `grammar_gap_typing` | `GapChoice`, `GapTyping` | `Hint` + `Units` |
| `grammar_word_order`, `grammar_error_spotter` | `WordOrder`, `ErrorSpotter` | `Units` (order and spot controls) |

Every text in the course language gets `lang={lang}` (for screen readers and hyphenation).

### 3.3 B2 `pairs`: the matching board (`matching-pairs.tsx`)

In plain words: options on the left, boxes on the right. Click one side, then the other, to pair them.
Curves join the pairs (numbered badges on phones). After Check, each right box **slides** level with its
right partner, as in the prototype: right boxes turn green, wrong ones red, and only a wrong pair keeps
its (red) curve.

**Pairing.** One option per box: giving an option to a box empties the box that had it.

```ts
// C/matching-pairs.tsx
function choose(side: 'left' | 'right', ref: Ref) {
  if (locked) return;
  if (selected && selected.side !== side) {
    const option = side === 'left' ? ref : selected.ref;
    const unit = side === 'right' ? ref : selected.ref;
    const previous = holder(option);
    if (previous && previous.ref !== unit) onAnswer(previous.ref, undefined);
    onAnswer(unit, { option });
    setSelected(null);
  } else {
    setSelected(selected?.ref === ref ? null : { side, ref });
  }
}
```

**Check waits for a full board** (Bastian's decision in #197): the board holds the button with
`{ kind: 'block' }` until every box has a partner.

**Where each box goes after Check: `checkedRows`.** A pure function, so it is easy to reason about:

```ts
// C/matching-pairs.tsx
export function checkedRows(units: { ref; pick?; correct: Ref[]; right: boolean }[], rows: Ref[]) {
  // 1. a right pair keeps the row of its pick
  for (const u of units) {
    const row = u.right && u.pick ? rows.indexOf(u.pick) : -1;
    if (row >= 0 && !taken.has(row)) take(u.ref, row);
  }
  // 2. a wrong or open box takes the first free row among its right partners, 3. else the first free row
  for (const fits of [(u, r) => u.correct.includes(rows[r]!), () => true]) {
    for (const u of units) {
      if (rowOf.has(u.ref)) continue;
      const free = rows.findIndex((_, r) => !taken.has(r) && fits(u, r));
      if (free >= 0) take(u.ref, free);
    }
  }
  // ...
}
```

"Among its right partners" matters for verbs: `parle` is right for `je` **and** for `il / elle / on`.

**The slide.** Before Check, a layout effect writes down where each box is (`getBoundingClientRect().top`).
After Check, the boxes get their new grid row, and each one is animated from its old place:

```ts
// C/matching-pairs.tsx
const animations = deltas.map(([row, delta]) =>
  row.animate([{ transform: `translateY(${delta}px)` }, { transform: 'none' }], {
    duration: MATCH_SLIDE_MS,                    // 1200 ms
    easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
  }),
);
let id = requestAnimationFrame(function follow() {
  measure();                                     // redraw the curves every frame
  if (sliding.current) id = requestAnimationFrame(follow);
});
```

This is the "FLIP" idea: measure **F**irst, apply the **L**ast layout, **I**nvert with a transform,
**P**lay back to none. The player waits `MATCH_SLIDE_MS` before the green flash of an all-right page
(part 4). The slide also plays with reduced motion: it shows where each word belongs.

**Curves.** An SVG over the board. `measure` reads the edges of the buttons; a `ResizeObserver` and the
animation frames keep them in place. `curve(from, to)` is a cubic Bézier that bends horizontally.

**Persons.** With `persons`, the CSS puts a gap between the three singular and the three plural rows of a
six-person board.

**Screen readers.** Each button is named "parle, paired with je". A wrong box has the right partner in a
`sr-only` line. On screen, the feedback stays visual on the cards: no right partner is written under a
phone board (Bastian's decision in the #197 review).

### 3.4 B3: the flashcards (`flashcards.tsx`)

In plain words: the mother tongue on the front, the course language on the back. Turn each card at least
once; Continue waits until then.

```tsx
// C/flashcards.tsx
const done = cards.every((c) => turned.has(c.ref));
useEffect(() => {
  hold(`cards:${key}`, done ? null : { kind: 'block', message: t('flipEveryCard') });
  return () => hold(`cards:${key}`, null);
}, [hold, key, done, t]);
```

Two sets: `turned` (turned at least once: counts) and `back` (showing its back now). A card can be turned
back and stays counted. The back has the word with a Listen button, an optional explanation, and an
example with its translation. The status line says "3 of 8 cards turned".

Vocabulary and functions both use it, with their own mapping of the card data. For a functions word, the
line under it is its genders; for an expression, when to use it.

### 3.5 B4: the gender page (`gender-page.tsx`)

In plain words: one row per noun, a pill per gender. Before Check, the row shows only the **bare term**
(`cahier`), never `un cahier`, which would give the gender away. After Check, the teaching form and the
translation come with the feedback:

```tsx
// C/gender-page.tsx
const word = note?.form ?? unit.prompt.learning ?? '';
// ...
{note?.translation ? <span className="text-sm text-slate-400">{note.translation}</span> : null}
```

- Pills are a radio group (arrow keys, one Tab stop), labelled in the interface language through the
  `Genders` messages (`option.lang === 'ui'`).
- Check waits until every noun has a gender (`block` hold, #197 decision).
- After Check: "5 of 6 genders correct.", the right gender green, a wrong pick red.
- Its type does **not** skip feedback when all right (several answers per item, part 3), so the learner
  always sees the forms.

### 3.6 Vocabulary

| Item type | Renderer |
| --- | --- |
| `vocabulary_introduction` | `RichText` of the group text |
| `vocabulary_flashcards` | `Flashcards` |
| `vocabulary_matching` | `MatchingBoard layout="pairs" speak`: a Listen button beside each word |
| `vocabulary_gender_select` | `GenderPage` |
| `vocabulary_typed_gap` | `TypedGap`: the four reference cards, then the gap |
| `vocabulary_translation_exam` | `TranslationExam`: one `ExamWord` per unit |

**Typed gap.** Four reference words are shown above the sentence. The page view gives each a ref but does
**not** say which one is the answer. After Check, the feedback names it (`note.card`), and that card turns
green. Since the green card already shows the word, the field has no second correction
(`inlineAnswer={false}`). The full sentence then appears with a Listen button.

```tsx
// K/vocabulary.tsx
const rightCard = note?.card;
const sentence = note && unit ? `${unit.prompt.before ?? ''}${note.answer}${unit.prompt.after ?? ''}` : null;
```

**Translation exam: `ExamWord`.** The prompt in the mother tongue, a badge "with article" or "without
article", and the field.

- `unit.article` tells whether the answer needs an article. If the learner typed a word without one, the
  badge turns red at once, and the word holds a **nudge**: the first Next shows "Type the article before
  the word." and the second Next sends.
- If the answer starts with `des` (French only: a German `des` is a genitive), two gender pills appear.
  A plurale tantum counts only with the right gender (part 3, scoring). Removing `des` drops the gender
  from the answer.

```tsx
// K/vocabulary.tsx
const missing = wantsArticle && text.trim() !== '' && !lessons.player.startsWithArticle(text, lang);
const plural = lang === 'fr' && lessons.player.isPluralAnswer(text);
useEffect(() => {
  hold(`article:${unit.ref}`, missing && !locked ? { kind: 'nudge' } : null);
  return () => hold(`article:${unit.ref}`, null);
}, [hold, unit.ref, missing, locked]);
```

`startsWithArticle` and `isPluralAnswer` are the shared functions the server also uses, so the browser's
hint and the server's score agree.

### 3.7 Functions

Prompts of a dialogue come as one string, `"Marc: Bonjour !"`. `splitLine` cuts off the role (it must be
one of `outline.roles`), and `otherRole` finds who answers.

| Item type | Renderer | Notes |
| --- | --- | --- |
| `function_flashcards` | `FunctionFlashcards` | front = translations joined; under the word, its explanation or genders |
| `function_dialogue` | `Dialogue` | one line more with each **Next line** (a `step` hold); each line turns to its translation and a note; the lesson's expressions are marked in bold (`Marked`) |
| `function_matching` | `MatchingBoard pairs speak` | |
| `function_gender_select` | `GenderPage` | |
| `function_dialogue_gap_choice` | `DialogueGapChoice` | the opener line with Listen, then the answering role and the gap |
| `function_word_order` | `WordOrder` | the opener line above; the control gets only the words (`prompt: {}`); the exam reply has distractors in the bank |
| `function_listening_choice` | `ListeningChoice` | Listen plays the line; replies are "Reply 1", "Reply 2"... until **Show the text** or Check |
| `function_translation_exam` | `TranslationExam` (from vocabulary) | |
| `function_dialogue_gap_typing` | `DialogueGapTyping` | the exam dialogue: unrolls with Next line, gaps typed in place |

**The dialogue as a `step` hold.**

```tsx
// K/functions.tsx
useEffect(() => {
  hold('dialogue', shown < total
    ? { kind: 'step', label: t('nextLine'), message: t('lineOf', { n: shown, total }), onStep: nextLine }
    : null);
  return () => hold('dialogue', null);
}, [hold, shown, total, nextLine, t]);
```

The main button says **Next line** and shows "Line 3 of 10" until the last line; then it is the normal
button again. The focus stays on the button, and an `aria-live` line reads the new line.

**The first speaker on the left.** `outline.roles[0]` is the first speaker of the model dialogue (the
server sorts the roles, part 3). Lines of the other role get `is-other` and sit on the right, in the model
dialogue and in the exam dialogue alike.

**No voice, still playable.** `ListeningChoice` always has **Show the text**: without a voice it is the
only way to know the line. The e2e test "plays to the results in a browser with no voice, through Show
the text" checks it.

**The exam dialogue keeps its lines on reload.** The number of lines shown is saved with `keep.save`
(part 4: next to the drafts, cleared with them), under the ref of the first gap.

### 3.8 Speech (`speech.tsx`)

In plain words: Listen buttons use the browser's own voices. Nothing needs a voice: with none for the
course language, the buttons are **not rendered** and the lesson plays on.

```ts
// C/speech.tsx
export function useSpeech(lang: Language): ((text: string) => void) | null {
  const uri = useSyncExternalStore(
    subscribe,                                   // listens to 'voiceschanged'
    () => voiceFor(lang)?.voiceURI ?? null,      // browser snapshot: a string
    () => null,                                  // server snapshot: no voice
  );
  // ... speak(text): cancel what is playing, then speak with that voice
  return uri ? speak : null;
}
```

- Chromium fills the voice list late and fires `voiceschanged`; the hook re-renders then.
- The snapshot is the voice's URI (a string), because `getVoices()` can return new objects each call,
  and `useSyncExternalStore` compares snapshots with `===`.
- `stopSpeech()` is called by the player when the page changes (part 4).
- `ListenButton` calls `event.stopPropagation()`: a speaker inside a clickable card speaks and does not
  turn the card.

### 3.9 `gluedAfter`

```ts
// lib/lesson/gap.ts
export function gluedAfter(after: string | undefined, lang: Language): boolean {
  if (!after) return false;
  return /^[.,…)]/u.test(after) || (lang !== 'fr' && /^[?!;:]/u.test(after));
}
```

"Je lis un ___." has no space before the full stop. But French typography puts a space before `?`, `!`,
`;` and `:` ("Ça va ___ ?"), so those stay apart in French only.

---

## 4. Diagrams

### 4.1 From the registry to the shared pieces

```mermaid
flowchart LR
  REG["kinds/index.ts<br/>ITEM_RENDERERS"] --> G["grammar.tsx"]
  REG --> V["vocabulary.tsx"]
  REG --> F["functions.tsx"]
  REG -.-> R["reading.tsx (Endrit)"]
  G --> U["Units + controls (B1)"]
  G --> MB["MatchingBoard (B2)"]
  V --> FC["Flashcards (B3)"]
  V --> GP["GenderPage (B4)"]
  V --> MB
  V --> TC["TextControl"]
  F --> FC
  F --> GP
  F --> MB
  F --> U
  F --> TE["TranslationExam (from vocabulary)"]
  MB --> MP["matching-pairs.tsx"]
  FC --> SP["speech.tsx"]
  GP --> SP
  MP --> SP
```

### 4.2 Which box goes to which row after Check (`checkedRows`)

```mermaid
flowchart TD
  A["each box"] --> B{"right pair?"}
  B -->|"yes"| C["row of its pick (if free)"]
  B -->|"no"| D{"a free row among its right partners?"}
  C --> E["placed"]
  D -->|"yes"| F["first such row"]
  D -->|"no"| G{"any free row?"}
  F --> E
  G -->|"yes"| H["first free row"]
  G -->|"no"| I["below the last row"]
  H --> E
  I --> E
```

### 4.3 The main button with holds on a functions dialogue page

```mermaid
sequenceDiagram
  participant D as Dialogue
  participant P as Player
  participant U as Learner
  D->>P: hold('dialogue', step: Next line, "Line 1 of 10")
  U->>P: press
  P->>D: onStep() → shown = 2
  D->>P: hold('dialogue', step, "Line 2 of 10")
  Note over U,D: ... until line 10
  D->>P: hold('dialogue', null)
  U->>P: press Continue
  P->>P: post the page
```

---

## 5. A concrete example: a verb board with a shared form

French A1 `fr-er-verbs-present`, page `ex-b1-match-1`, a `grammar_person_matching` in `forms` mode.

1. **What the server sends.** Six options (the persons: `je`, `tu`, `il / elle / on`, `nous`, `vous`,
   `ils / elles`) and six units, one per box: `parle`, `parles`, `parle`, `parlons`, `parlez`,
   `parlent`. Both `parle` boxes accept `je` **and** `il / elle / on` (part 3, grammar module). Refs
   hide which is which; the order on screen follows the refs. Say the left column shows the persons in
   the order above, and the boxes are A `parle` (the `je` row), B `parles`, C `parle` (the `il` row),
   D `parlons`, E `parlez`, F `parlent`.
2. **Pairing.** The learner pairs `tu`→A, `je`→B, `il / elle / on`→C, `nous`→D, `vous`→E, `ils / elles`→F.
   While a box is empty, Check is disabled; with six pairs it is enabled.
3. **Check.** The server answers: A wrong (`tu` is not right for `parle`), B wrong, C, D, E, F right.
4. **`checkedRows`** with rows `[je, tu, il, nous, vous, ils]`:
   - Pass 1, right pairs keep their pick's row: C → row 2 (`il`), D → 3, E → 4, F → 5.
   - Pass 2, wrong boxes take a free row among their right partners: A (`parle`, right for `je` or `il`)
     → row 0 (`je`); B (`parles`, right for `tu`) → row 1 (`tu`).
5. **The slide.** A and B swap places in 1.2 s, the curves following frame by frame. A and B turn red and
   keep their red curves (from `tu` and `je`); the others turn green and lose theirs.
6. **Feedback.** Not all right, so no flash: the page shows the result and **Continue**. The page scored
   4 of 6.

---

## 6. Tests

```bash
pnpm --filter @ft/web test        # lib/lesson/gap.test.ts
pnpm --filter @ft/e2e run test:e2e tests/lesson.spec.ts   # needs the stack (make up)
```

| Test | What it checks |
| --- | --- |
| [lib/lesson/gap.test.ts](../../../../apps/web/lib/lesson/gap.test.ts) | Full stop and comma glued in every language; French keeps its space before `?` and `!`. |
| [e2e/tests/lesson.spec.ts](../../../../e2e/tests/lesson.spec.ts) "a vocabulary lesson" | With no voice: "About N minutes · N words"; flashcards hold Continue ("Flip every card to continue.") and show no Listen button; a wrong typed gap turns its reference card green; the first Next of the exam shows "Type the article before the word."; the lesson reaches its results with a clean console. |
| "a vocabulary lesson with a voice" | A stubbed `speechSynthesis` adds a French voice after 300 ms with `voiceschanged`: the Listen buttons appear (Chromium only). |
| "a functions lesson" | No voice: the dialogue plays without speakers, and Show the text answers the listening reply. |
| "every French A1 vocabulary / functions / grammar lesson" | Each plays to Score 100 / 100 (Chromium only for the content). |
| [e2e/tests/lesson-regressions.spec.ts](../../../../e2e/tests/lesson-regressions.spec.ts) | Matching curves stay editable, compact pair markers on phones; yellow typed feedback waits for Continue. |

There is no unit test of `checkedRows` (to check: it is only covered through the e2e plays).

---

## 7. Concepts to be able to explain

- **Composition**: small renderers built from a few shared pieces (B1 to B4).
- **No answer before Check**: bare term on the gender page, unmarked reference cards, "Reply 1" before
  Show the text; the answer comes with the feedback.
- **Holds** as the one way an item talks to the page's button (`block`, `nudge`, `step`).
- **FLIP animation** with the Web Animations API, and redrawing SVG curves with `requestAnimationFrame`.
- **Pure functions for logic** (`checkedRows`, `gluedAfter`), components for drawing.
- **Progressive features**: speech only when a voice exists; Show the text always there.
- **`useSyncExternalStore`** for a browser value, with a server snapshot.
- **Accessibility**: radio groups, `aria-live` lines, `lang` on course-language text, labels like "parle,
  paired with je".

---

## 8. Possible questions at the defence

**Q: How does the gender page avoid giving the answer away?**
A: Before Check it shows only the bare term (`cahier`). The teaching form `un cahier` and the translation
come in the feedback, after the page is locked.

**Q: How does a typed gap show the right reference card if the browser has no answers?**
A: The four cards come with refs only. The feedback of the unit carries `card`, the ref of the right one,
so the card turns green after Check.

**Q: Why does the matching board slide the boxes?**
A: To show each word next to its right partner, as in the prototype. It replaced a green correction text
under the board in the #197 review.

**Q: Why can a form be right for two persons?**
A: `parle` is the form of `je` and of `il / elle / on`. The server lists both as correct, and
`checkedRows` places a wrong `parle` box at the first free row among both.

**Q: Why is Check disabled until the board or the gender page is full?**
A: A half-filled board would be scored mostly wrong by accident. It was a decision in the #197 review.

**Q: What happens on a computer with no French voice?**
A: `useSpeech` returns `null`, so no Listen button is rendered. The listening reply still has Show the
text. Playwright runs this case on purpose.

**Q: Why is the voice snapshot a string in `useSyncExternalStore`?**
A: `getVoices()` can return new objects each call. React compares snapshots with `===`, so objects would
re-render forever. The URI string is stable.

**Q: How does the dialogue take over the button?**
A: It sets a `step` hold with the label "Next line" and its own `onStep`. The player calls `onStep`
instead of posting the page, until the last line is out.

**Q: Why does the exam ask about the gender after "des"?**
A: A noun used only in the plural (`des lunettes`) does not show its gender in the article. The exam
asks it with two pills, and the server scores the answer with it.

**Q: Why is the article note a nudge and not a block?**
A: The learner may really mean no article, or may want to go on. The first Next shows the note; the
second sends anyway.
