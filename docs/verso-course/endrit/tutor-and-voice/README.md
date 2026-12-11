# The tutor in Markdown and the "Listen" voice: `tutor-answer.tsx` and `lib/speech/voice.ts`

> PR concerned: **#214** "fix(web): #213 render the tutor's Markdown and pick a natural Listen voice" (squash `6c67ad2`). The 3 original commits (`refs/pr/214`) are under my name (VYAntares).
> **Mine** (created in #214): [tutor-answer.tsx](../../../../apps/web/components/lesson/tutor-answer.tsx), [tutor-answer.test.tsx](../../../../apps/web/components/lesson/tutor-answer.test.tsx), [lib/speech/voice.ts](../../../../apps/web/lib/speech/voice.ts), [lib/speech/voice.test.ts](../../../../apps/web/lib/speech/voice.test.ts), and the two dependencies `react-markdown` and `remark-gfm` in [apps/web/package.json](../../../../apps/web/package.json).
> **Not mine, touched by me**: [discussion.tsx](../../../../apps/web/components/lesson/discussion.tsx), **Luca**'s tutor window (luca-mattei, #201 for the answer stream, #205 for the window); [speech.tsx](../../../../apps/web/components/lesson/speech.tsx), **Bastian**'s read-aloud (bastian-schnitzler, #197). I changed about fifteen lines in each.
> The whole lesson player (in English): [docs/web/07-lesson-player.md](../../../web/07-lesson-player.md). My reading lesson: [../reading-lesson/README.md](../reading-lesson/README.md).

## 1. What it's for

Issue #213 had two problems, both in the lesson player.

**Problem 1: the tutor showed asterisks and hash signs.** During a lesson, the learner can ask questions to a tutor (an AI, Gemini for example). The tutor answers in **Markdown**: `**bold**`, `### heading`, `* list`. Luca's window showed this text as is. So the learner saw the `*` and the `#`.

**My solution**: `TutorAnswer` turns this Markdown into real HTML (bold, lists, tables...). The text comes from an AI, so we don't trust it: no raw HTML, no images, no `javascript:` links.

**Problem 2: the "Listen" voice sounded like a robot.** The speaker buttons read a word aloud with the browser's voice. The code took **the first voice** for the language. Often, that was a robotic voice. And it also read the `___` of fill-in-the-blank texts, and the `*`.

**My solution**: `pickVoice` **ranks** the voices and takes the best one. `spokenText` cleans the text before reading it. And the voice speaks a bit more slowly (0.85).

### Technical terms

| Term | Simple explanation |
|---|---|
| **Markdown** | A way of writing formatted text with simple signs: `**bold**`, `# heading`, `* list item`. |
| **GFM** (GitHub Flavored Markdown) | A version of Markdown that adds tables (`| a | b |`), strikethrough text (`~~word~~`) and footnotes. |
| **`react-markdown`** | A library that reads Markdown and returns React components. |
| **`remark-gfm`** | A "plugin" (add-on module) for `react-markdown` that adds GFM. |
| **XSS** | An attack: slipping code (`<script>…`) into a page so that it runs on the victim's side. |
| **Client component** | A component that also runs in the browser. `discussion.tsx` is one (`'use client'`), so `TutorAnswer`, which it uses, is too. |
| **`speechSynthesis`** | The browser's **speech synthesis** tool: it reads a text aloud. `getVoices()` gives the list of installed voices. |
| **"Natural" voice** | A good-quality voice, often made with a neural network ("Neural", "Natural", "Enhanced"...). The opposite of a robotic voice. |
| **Local / online voice** | Local: installed on the device (`localService: true`). Online: computed by a server (Google, Microsoft); often more natural. |
| **Hook** | A React function named `use…` that gives the component a capability. Here `useSyncExternalStore`: following a value that lives **outside React** (the list of voices). |
| **Regular expression (regex)** | A pattern for searching text. `/\b(google|natural)\b/i` = the word "google" or "natural", in any case. |

## 2. The files

| File | Role | Author |
|---|---|---|
| [tutor-answer.tsx](../../../../apps/web/components/lesson/tutor-answer.tsx) | `TutorAnswer`: shows a tutor answer in Markdown, safely. Since then, the file also has `TutorThinking`, the three dots while the tutor prepares its answer | me (#214); `TutorThinking`: Victor |
| [tutor-answer.test.tsx](../../../../apps/web/components/lesson/tutor-answer.test.tsx) | 7 tests: Markdown, tables, links, raw HTML, images, cut-off answer (my 6), and the three dots of `TutorThinking` | me (#214); the 7th: Victor |
| [lib/speech/voice.ts](../../../../apps/web/lib/speech/voice.ts) | `pickVoice` (choose the voice), `spokenText` (clean the text), `SPEECH_RATE` (0.85) | me (#214) |
| [lib/speech/voice.test.ts](../../../../apps/web/lib/speech/voice.test.ts) | 19 tests on voice choice and cleaning | me (#214) |
| [discussion.tsx](../../../../apps/web/components/lesson/discussion.tsx) | The tutor window. I replaced `{turn.text}` with `<TutorAnswer>` for the tutor's answers. | Luca (#205), touched by me |
| [speech.tsx](../../../../apps/web/components/lesson/speech.tsx) | `useSpeech`, `ListenButton`, `stopSpeech`. I plugged in `pickVoice`, `spokenText` and `SPEECH_RATE`. | Bastian (#197), touched by me |
| [apps/web/package.json](../../../../apps/web/package.json) | Added `react-markdown` `10.1.0` and `remark-gfm` `4.0.1`, exact versions | me (#214) |

### Diagram of files and dependencies

```mermaid
flowchart LR
  subgraph LUCA["Tutor (Luca)"]
    DISC["discussion.tsx (Discussion)"]
    CLIENT["lib/lesson/discussion-client.ts (answer stream)"]
  end
  subgraph BASTIAN["Voice (Bastian)"]
    SPEECH["speech.tsx (useSpeech, ListenButton)"]
    USERS["flashcards, matching-pairs, gender-page, kinds..."]
  end
  subgraph MOI["My files (#214)"]
    TA["tutor-answer.tsx (TutorAnswer)"]
    VOICE["lib/speech/voice.ts (pickVoice, spokenText)"]
  end
  RM["react-markdown 10.1.0"]
  GFM["remark-gfm 4.0.1"]
  BROWSER["browser: speechSynthesis"]

  DISC --> CLIENT
  DISC -->|"tutor answers"| TA
  TA --> RM
  TA --> GFM
  USERS --> SPEECH
  SPEECH --> VOICE
  SPEECH --> BROWSER
```

## 3. The code, piece by piece

> The excerpts are shortened: `// ...` marks what is cut, and the comments are explanations added here. The exact code is in the linked file.

### 3.1 Where the tutor shows its answer (`discussion.tsx`, Luca)

**In simple words.** Luca's window shows the conversation: the learner's messages, then the tutor's answers. The answer arrives **bit by bit** (streamed), and each new chunk is appended to the text. My change: the learner's messages stay plain text, the tutor's go through `TutorAnswer`.

```tsx
{turn.role === 'user' ? (
  turn.text
) : (
  <TutorAnswer text={turn.text} cut={n === cut} />
)}
```

`cut` is true when the answer was cut off by an error (the network, for example). I also removed `whitespace-pre-wrap` for the tutor: this style keeps the text's line breaks. With Markdown, the paragraphs already come from the Markdown, so every line would have been doubled.

**Why only the tutor?** The learner types normal text. If they write `2 * 3 * 4`, they want to see the asterisks.

### 3.2 Showing Markdown safely (`TutorAnswer`)

**In simple words.** `react-markdown` reads the Markdown text and builds React elements. We give it three things:

1. the `remarkGfm` plugin, for tables and strikethrough;
2. a `components` list: for each tag, our own styled version;
3. a ban: no images.

```tsx
<Markdown
  remarkPlugins={[remarkGfm]}
  components={components}
  disallowedElements={['img']}
  unwrapDisallowed
>
  {text}
</Markdown>
```

**Why is it safe?** The text comes from an AI. An AI can write anything, even `<script>`. Three protections:

- **No raw HTML.** Without the `rehype-raw` plugin (which we didn't add), `react-markdown` shows an HTML tag as **text**. `<script>` is shown as letters, it never runs.
- **No `javascript:` link.** By default, `react-markdown` removes these links (its `urlTransform` option).
- **No images.** An image would load from any address the AI chose. We remove it.

**Why `react-markdown` and not our own small Markdown?** Our lessons already have a mini-Markdown (`RichText`). But it only knows paragraphs, lists, bold and shapes. An AI also writes headings, tables, code... A real library handles them.

### 3.3 Our versions of the tags (`components`)

**In simple words.** For each tag, we say how to draw it. A few examples:

```tsx
const components: Components = {
  strong: ({ children }) => <strong className="font-semibold text-slate-100">{children}</strong>,
  // A wide table scrolls on its own on a phone, not the whole page.
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table className="border-collapse text-left">{children}</table>
    </div>
  ),
  // A heading in an answer is a small heading, not a page heading.
  h1: ({ children }) => <p className={`${heading} text-lg`}>{children}</p>,
  // ...
};
```

Two choices to know about:

- **Headings become bold `<p>`s.** The page already has its real headings (`<h1>`, `<h2>`). A `# Heading` from the tutor must not break the page outline (important for a screen reader).
- **Links.** A normal link opens in a new tab, with `rel="noopener noreferrer nofollow"` (the other site can't control our tab). A footnote link (`#…`) stays on the page.

### 3.4 The cut-off answer

**In simple words.** If the answer stops because of an error, we want it to look cut off. We add "…" at the end of the **last block**, not on a separate line. It's done in CSS:

```tsx
cut ? "[&>:last-child]:after:content-['…']" : ''
```

This means: "after the last child, write …".

### 3.5 Choosing the voice (`pickVoice`)

**In simple words.** The browser gives a list of voices. We keep the ones for the right language. Then we **rank** them on 5 criteria, in this order:

1. **The right region**: `fr-FR` for French, `de-DE` for German, `en-GB` then `en-US` for English.
2. **A natural voice**: its name contains "Google", "Natural", "Neural", "Enhanced", "Premium" or "Online".
3. **A female voice**: recognised by its name ("Amélie", "Anna", "Kate", "Female"...). A male name counts against it.
4. **An online voice** rather than a local one.
5. **The system's default voice.**

It's like ranking students: first by maths grade; if tied, by French grade; and so on. The first criterion where two voices differ decides.

```ts
function rank(voice: VoiceInfo, lang: Language): number[] {
  // ...
  return [
    region === -1 ? 0 : regions.length - region,               // 1. region
    NATURAL.test(voice.name) ? 1 : 0,                          // 2. natural
    FEMALE.test(voice.name) ? 1 : MALE.test(voice.name) ? -1 : 0, // 3. female
    voice.localService ? 0 : 1,                                // 4. online
    voice.default ? 1 : 0,                                     // 5. default
  ];
}
```

`pickVoice` goes through the voices and keeps the best one. On a perfect tie, it keeps the first one in the list. If there is no voice for the language, it returns `null`.

**Why is gender read from the name?** The browser API says nothing about a voice's gender. The name is the only information.

**Why does "natural" come before "female"?** A good-quality male voice sounds better than a robotic female voice. A test checks it: "Markus (Premium)" wins against "Anna".

### 3.6 Cleaning the text before reading it (`spokenText`)

**In simple words.** A voice reads everything it sees. It would say "underscore underscore" for a blank, or "asterisk". So before reading:

- a blank (`___`) becomes a short pause (a comma);
- `tu / vous` becomes `tu, vous`;
- Markdown signs (`* # _ ~ |`...) are removed.

```ts
export function spokenText(text: string): string {
  return text
    .replace(/_{2,}|…{2,}|\.{4,}/g, ', ')     // a blank → a pause
    .replace(/\s*\/\s*/g, ', ')                // a / b → a, b
    .replace(/[_*#`~|<>{}[\]\\^=+]/g, ' ')     // the signs go
    // ... then we tidy up the spaces and commas
}

export const SPEECH_RATE = 0.85; // slower than 1: you hear each sound
```

### 3.7 The wiring in `speech.tsx` (Bastian)

**In simple words.** Bastian had already written `useSpeech`: it finds a voice and returns a "speak" function. It uses `useSyncExternalStore`: React listens to the browser's `voiceschanged` event. This is useful because Chrome fills the voice list **late**. On the server, there are no voices: the value is `null`, and the Listen button isn't shown.

My change comes down to three points:

```tsx
function voiceFor(lang: Language): SpeechSynthesisVoice | null {
  const voices = synth()?.getVoices() ?? [];
  return pickVoice(voices, lang);            // before: the first voice for the language
}
// ...
const said = spokenText(text);               // the cleaned text
if (!s || !voice || !said) return;           // nothing to say: we don't speak
// ...
utterance.rate = SPEECH_RATE;                // 0.85
```

All the Listen buttons (cards, pairs table, genders page...) go through `useSpeech`. So they all benefit from the change, without being modified.

## 4. The execution path

### 4.1 Sequence: a tutor answer

```mermaid
sequenceDiagram
  autonumber
  participant U as Learner
  participant D as Discussion (Luca)
  participant API as API (AI tutor)
  participant TA as TutorAnswer (me)
  participant RM as react-markdown + remark-gfm

  U->>D: asks a question
  D->>API: sends the question and the history
  loop each chunk of the stream
    API-->>D: a chunk of text
    D->>D: answer += chunk
    D->>TA: TutorAnswer(text = answer so far)
    TA->>RM: reads the Markdown
    RM-->>TA: React elements (our components, no img)
    TA-->>U: shows the formatted answer
  end
  alt error along the way
    D->>TA: cut = true
    TA-->>U: the answer ends with …
  end
```

### 4.2 Sequence: a click on Listen

```mermaid
sequenceDiagram
  autonumber
  participant U as Learner
  participant LB as ListenButton (Bastian)
  participant US as useSpeech (Bastian)
  participant V as lib/speech/voice.ts (me)
  participant S as speechSynthesis (browser)

  S-->>US: voiceschanged (the list is ready)
  US->>V: pickVoice(voices, "fr")
  V-->>US: the best voice (or null: no button)
  U->>LB: click
  LB->>US: speak("Je ___ français.")
  US->>V: spokenText(...)
  V-->>US: "Je, français."
  US->>S: cancel() then speak(text, voice, rate 0.85)
  S-->>U: the sentence read aloud
```

### 4.3 Decision: which voice wins?

```mermaid
flowchart TD
  A["All the browser's voices"] --> B{"Speaks the course language?"}
  B -->|"no"| X["Discarded"]
  B -->|"yes"| C["Compare, criterion after criterion"]
  C --> C1["1. Main region (fr-FR, de-DE, en-GB then en-US)"]
  C1 -->|"tie"| C2["2. Natural name (Google, Neural, Enhanced...)"]
  C2 -->|"tie"| C3["3. Female name (+1), male name (-1)"]
  C3 -->|"tie"| C4["4. Online rather than local"]
  C4 -->|"tie"| C5["5. Default voice"]
  C5 -->|"tie"| C6["The first in the list"]
  X --> N{"Any voice left?"}
  C6 --> N
  N -->|"no"| NULL["null: no Listen button"]
  N -->|"yes"| WIN["The best-ranked voice"]
```

### 4.4 Decision: what happens to each piece of Markdown?

```mermaid
flowchart TD
  M["Tutor text"] --> T{"What is it?"}
  T -->|"bold, list, code, quote"| S["Our styled tag"]
  T -->|"table or strikethrough (GFM)"| G["table in a scrolling box, del"]
  T -->|"heading # to ######"| P["bold p (not a real heading)"]
  T -->|"link to #note"| L1["stays on the page"]
  T -->|"other link"| L2["new tab, noopener"]
  T -->|"javascript: link"| J["address removed"]
  T -->|"image"| I["removed"]
  T -->|"raw HTML (script...)"| H["shown as text"]
```

## 5. A concrete step-by-step example

### 5.1 A tutor answer

The tutor answers (example from the test):

```text
### Your mistakes

You wrote **je suis allé** but *elle*:

* the participle agrees
* with the subject
```

1. `react-markdown` reads the text. `### Your mistakes` is a level 3 heading.
2. Our `h3` draws it as `<p class="font-semibold text-slate-100">Your mistakes</p>`.
3. `**je suis allé**` becomes `<strong class="font-semibold text-slate-100">je suis allé</strong>`.
4. `*elle*` becomes `<em class="italic">elle</em>`.
5. The two `*` at the start of the line become a bulleted `<ul>` list.
6. Result: no more `*` or `#` on screen.

If the tutor writes `<script>alert(1)</script>`, the learner sees this text as letters. Nothing runs.

### 5.2 Choosing a voice

Say the browser offers these voices for a French lesson:

| Voice | `lang` | Local? | Ranking `[region, natural, female, online, default]` |
|---|---|---|---|
| Amélie | `fr-CA` | yes | `[0, 0, 1, 0, 0]` |
| Thomas | `fr-FR` | yes | `[1, 0, -1, 0, 0]` |
| Google français | `fr-FR` | no (online) | `[1, 1, 0, 1, 0]` |

1. Criterion 1 (region): Thomas and Google français have `1` (`fr-FR`). Amélie has `0` (`fr-CA`): she loses.
2. Criterion 2 (natural): "Google" is in the name → `1`. Thomas has `0`.
3. **Google français wins.** We don't need the next criteria.

Then the learner clicks Listen on "Je ___ français.". `spokenText` gives "Je, français.". The voice reads it at speed 0.85.

## 6. The tests

| File | What it checks |
|---|---|
| [tutor-answer.test.tsx](../../../../apps/web/components/lesson/tutor-answer.test.tsx) (7 tests) | The Markdown is rendered (bold, italics, lists, heading), with no `*` or `#` left over. Tables and strikethrough (GFM). A normal link opens in a new tab, a footnote stays on the page. Raw HTML stays text. No image, no `javascript:`. The cut-off answer ends with "…". The 7th, added after me: `TutorThinking` draws three dots, hidden from screen readers, animated only if the system allows animations. |
| [lib/speech/voice.test.ts](../../../../apps/web/lib/speech/voice.test.ts) (19 tests) | `pickVoice`: `null` with no voice for the language; the main region first; `en-GB` before `en-US`; another region if needed; `fr`, `fr-FR`, `fr_FR` accepted; natural before basic; female among the natural ones; natural male before basic female; online then default; otherwise the first. `spokenText`: normal sentence unchanged, blank → pause, Markdown removed, `/` → comma, empty text if there's nothing to say. |

The component tests use `renderToStaticMarkup`: they turn the component into HTML, without a browser. That's enough here, because `TutorAnswer` has neither state nor effects. `pickVoice` is tested with fake voices (a plain object with `lang`, `name`, `localService`, `default`): no need for a real browser.

Commands, from the root:

```bash
pnpm --filter @ft/web test   # all the tests in apps/web
make test                    # all the repo's unit tests
```

To run only mine: `cd apps/web && pnpm exec vitest run lib/speech/voice.test.ts components/lesson/tutor-answer.test.tsx`.

## 7. The concepts to be able to explain

1. **Don't trust an AI's text.** We show it as data, never as code: no raw HTML, no images, no `javascript:`.
2. **Markdown → React, not Markdown → raw HTML.** `react-markdown` creates React elements. React escapes the text. We never use `dangerouslySetInnerHTML`.
3. **A plugin for GFM.** Without `remark-gfm`, a table stayed raw text.
4. **Keep the page outline.** The tutor's headings become bold paragraphs.
5. **Rank rather than filter.** We compare the voices on a list of criteria, in order. We always get a voice if the language has one.
6. **Guess with what you have.** The browser doesn't give the gender: we read it from the name.
7. **A single point of passage.** All the Listen buttons go through `useSpeech`: one change in one place, effect everywhere.
8. **The written text is not the spoken text.** We clean out the signs before reading.
9. **Exact dependency versions** (`10.1.0`, not `^10.1.0`): everyone installs the same thing.

## 8. Possible oral questions

**Q: Why render the tutor's Markdown?**

A: A real AI answers in Markdown. Without it, the learner saw `**` and `###` instead of bold and headings.

**Q: Isn't showing text from an AI dangerous (XSS)?**

A: We protect against it. `react-markdown` without `rehype-raw` shows HTML as text. It removes `javascript:` links. And we ban images. A test checks that a `<script>` stays text.

**Q: Why `react-markdown` and not `marked` + `dangerouslySetInnerHTML`?**

A: `marked` produces an HTML string. We would have to inject it as is, and so sanitise it ourselves. `react-markdown` produces React elements: the text is always escaped, and we choose each tag ourselves. *(General comparison, the PR doesn't mention `marked`.)*

**Q: Why not your lessons' `RichText` mini-Markdown?**

A: It only knows paragraphs, lists, bold and shapes. An AI also writes headings, tables, code, strikethrough.

**Q: Why ban images?**

A: An image loads from the address the AI chose. That would be a request to any site, from the learner's browser.

**Q: Why do the learner's messages stay plain text?**

A: They type normal text. If they write asterisks, they want to see them.

**Q: How do you choose the voice?**

A: We keep the voices for the language, then rank them: right region, natural voice, female voice, online, default. The first criterion where two voices differ decides.

**Q: How do you know a voice is female?**

A: From its name, with a list of first names and words ("Female", "Amélie", "Anna"...). The browser doesn't give this information.

**Q: Why does "natural" come before "female"?**

A: A good male voice sounds better than a robotic female voice. The main goal is a voice that's pleasant to listen to.

**Q: And if there's no voice for the language?**

A: `pickVoice` returns `null`. The Listen button isn't shown, and the lesson carries on normally.

**Q: Why slow down to 0.85?**

A: The learner is discovering the language. A bit slower, they hear each sound better.

**Q: What did you change in Luca's and Bastian's code?**

A: In Luca's: the tutor's answers go through `TutorAnswer`, and I removed `whitespace-pre-wrap` for them. In Bastian's: `voiceFor` calls `pickVoice`, and `speak` cleans the text and sets the speed. The rest of their files is theirs.
