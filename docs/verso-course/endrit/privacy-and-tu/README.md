# Telling the truth in the privacy policy, and addressing the learner with tu

> PRs involved: **#206** "fix: #204 the privacy policy says what the platform does, on a free Gemini key" (squash `32fe3a8`), **#125** "fix(web): #106 address French learners with tu" (squash `b5b0734`), **#208** "fix(shared): consistently address French learners with tu" (squash `843e160`).
> My files: the changes from these three PRs. #206: the text of [en.ts](../../../../apps/web/lib/legal/content/en.ts), [fr.ts](../../../../apps/web/lib/legal/content/fr.ts), [de.ts](../../../../apps/web/lib/legal/content/de.ts), the `x-logging` block in [compose.yml](../../../../compose.yml) and [compose.deploy.yml](../../../../compose.deploy.yml), the comments in [.env.example](../../../../.env.example), in `infra/deploy/.env.example` (deleted since then: a single `.env.example`, at the root, serves both the checkout and the server) and the [README.md](../../../../README.md). #125: [fr.json](../../../../apps/web/messages/fr.json) and two lines of [i18n.spec.ts](../../../../e2e/tests/i18n.spec.ts). #208: [prompt.ts](../../../../apps/api/scripts/lessons/prompt.ts), the test in [lesson-files.spec.ts](../../../../apps/api/src/lessons/lesson-files.spec.ts), [lessonCopy.ts](../../../../packages/shared/src/lessons/domain/lessonCopy.ts), [lessonCopy.test.ts](../../../../packages/shared/src/lessons/domain/lessonCopy.test.ts), [copy.ts](../../../../packages/shared/src/lessons/player/copy.ts), and 192 files in `content/briefs` and `content/lessons`.
> **Not mine**: the legal pages themselves are **Luca's and Victor's**. Luca created `legal-content/` (#26), [legal.ts](../../../../apps/web/lib/legal/legal.ts) and its test. VictorBro changed them a lot afterwards (#27, #64, #189, #193, #200). The paragraph about Gemini for the tutor discussion was added by **Luca** (#205). What I did was fix the text so it says what the code really does. In #125, VictorBro is a co-author (he merged `main` into my branch).

## 1. What it is for

### 1.1 #206: the privacy policy has to tell the truth

**The context.** The **privacy policy** is the `/privacy` page. It says what data we keep, why, for how long, and who we send it to. The project subject requires it. The **GDPR** (the European law on personal data) also requires this text to be **honest**.

**What was wrong.** The text had been written early, for the platform we imagined. Not for the one we built. For example, it promised:

- "We choose providers that do not train their models on your messages." False: we use a **free Gemini key**. On the free tier, Google **may** use the messages to train its models, and people at Google **may** read them.
- A search over a "corpus" of documents (RAG). We don't have one.
- Live sessions between two learners. We don't have them.
- A button to export or delete your account. It doesn't exist yet.
- Emails to announce changes. The platform sends no email.
- Logs kept for 30 days. In reality, Docker kept them **forever**.
- Backups deleted within 90 days. There are no backups.

**What I changed.**

1. Section 4 now says **exactly** what goes to Google when you talk to the tutor, and that the key is free.
2. The rest of the text matches the code (time zone and profile picture collected, browser local storage for lesson drafts, no email, no backups…).
3. Container logs are now **capped and rotated**, so that section 5 is true.
4. The `.env.example` (there were two at the time, one for the server) and the README warn that switching to a paid key or another provider means **changing the policy first**.

All of it in English, French and German, with the date `lastUpdated: '2026-11-20'`.

### 1.2 #125: addressing the learner with tu in the interface

**What was wrong.** The German interface says "du" (tu). The French interface said "vous". The two languages did not speak in the same tone. A learning app usually takes a close tone, like a private tutor.

**What I changed.** Every text in `fr.json` that talks to the learner switches to "tu": pronouns, "ton / ta / tes", imperatives ("Choisis"), conjugated verbs. The legal pages and the question bank don't change.

### 1.3 #208: using tu in the lessons too

**What was wrong.** After #125, the interface said "tu". But the **lessons** still said "vous": "Votre examen final", "Rappelez-vous chaque mot…", "Choisissez le mot…". The learner went from "tu" to "vous" when entering a lesson.

**What I changed.**

1. The fixed texts added to every lesson (`lessonCopy.ts`, `copy.ts`) switch to "tu".
2. The French help in all lessons switches to "tu": instructions, explanations, hints, notes.
3. The prompt that has Claude write the lessons now asks for "tu". That way, future lessons don't bring "vous" back.
4. Two tests fail if a polite "vous" comes back.

**The "vous" we keep.** When the lesson **teaches** vous, it stays: conjugations ("nous, vous, ils"), "s'il vous plaît", polite vous, a plural vous ("Vous allez vous revoir bientôt"), and the translations of the sentences being taught.

### Technical terms

| Term | Simple explanation |
|---|---|
| **GDPR** | The European law on personal data. It requires saying honestly what we collect and who we send it to. |
| **Privacy policy** | The `/privacy` page. The honesty contract between the site and the user about their data. |
| **Gemini** | Google's language model (AI). In our app, it answers the learner's questions before a lesson's exam. |
| **Free / paid key** | To use Gemini, you need a key. On the free one, Google can train its models on the messages. On the paid one, it can't. |
| **Training a model** | Making it learn from texts. If our messages are used for that, they leave our control. |
| **Prompt** | The text we send to the model: the instructions, plus the content. |
| **Log** | The file where a program writes what it does. Caddy's log contains the IP address of every visitor: that is personal data. |
| **Log rotation** | When a log file is full, a new one is started and the oldest is deleted. Like a 3-page notebook that gets recycled. |
| **YAML anchor (`&logging`, `*logging`)** | Writing a block once (`&`) and reusing it elsewhere (`*`) in the same file. |
| **i18n** | "Internationalization": showing the site in several languages. The texts are in `messages/en.json`, `fr.json`, `de.json`. |
| **Register** | The tone: tu (informal "you") or vous (formal "you"). |
| **Regular expression (regex)** | A pattern to search text. `/ez$/` = "ending in ez". |

## 2. The files

| File | Role | Author |
|---|---|---|
| [apps/web/lib/legal/content/en.ts](../../../../apps/web/lib/legal/content/en.ts), [fr.ts](../../../../apps/web/lib/legal/content/fr.ts), [de.ts](../../../../apps/web/lib/legal/content/de.ts) | The text of the policy and the terms, in each language. | **Luca** (created in #26), **VictorBro**, Luca (#205); me (#195, #206) |
| [apps/web/lib/legal/content/index.ts](../../../../apps/web/lib/legal/content/index.ts) | Picks the text for the language. | Luca, VictorBro |
| [apps/web/lib/legal/legal.ts](../../../../apps/web/lib/legal/legal.ts), [legal.test.ts](../../../../apps/web/lib/legal/legal.test.ts) | The `LegalDocument` type and its tests (length, sections). | Luca |
| [compose.yml](../../../../compose.yml), [compose.deploy.yml](../../../../compose.deploy.yml), [compose.deploy.monitoring.yml](../../../../compose.deploy.monitoring.yml) | The `x-logging` block: logs capped at 3 files of 10 MB per container. | me (#206) for this block; the copy in `compose.deploy.monitoring.yml` comes from Victor, when the server monitoring became an overlay |
| [.env.example](../../../../.env.example), [README.md](../../../../README.md) | Warn that the key is free and what that implies. (`infra/deploy/.env.example` said so too, until it was merged into `.env.example`.) | me (#206) for these lines |
| [apps/web/messages/fr.json](../../../../apps/web/messages/fr.json) | All the French texts of the interface. | team; me (#125) for the "tu" |
| [e2e/tests/i18n.spec.ts](../../../../e2e/tests/i18n.spec.ts) | Browser test for the languages. I changed the expected French headline. | Luca, VictorBro; me (#125) |
| [packages/shared/src/lessons/domain/lessonCopy.ts](../../../../packages/shared/src/lessons/domain/lessonCopy.ts) | The fixed lesson instructions (flashcards, dictation, exam…). | me (#142, #162, #208) |
| [packages/shared/src/lessons/player/copy.ts](../../../../packages/shared/src/lessons/player/copy.ts) | The fixed texts of the player ("Ton examen final"). | me (#208) for this line |
| [packages/shared/src/lessons/domain/lessonCopy.test.ts](../../../../packages/shared/src/lessons/domain/lessonCopy.test.ts) | Fails on any "vous" in the fixed texts. | me (#208) |
| [apps/api/src/lessons/lesson-files.spec.ts](../../../../apps/api/src/lessons/lesson-files.spec.ts) | Checks the files in `content/`. My test: no "votre / vos" and no "-ez" imperative in the instructions. | Bastian, me |
| [apps/api/scripts/lessons/prompt.ts](../../../../apps/api/scripts/lessons/prompt.ts) | The prompt that has the lessons written. Asks for "tu". `PROMPT_VERSION = 'author-4'`. | me (#178, #183, #208) |
| `content/briefs/*.json` (82 files), `content/lessons/*.json` (110 files) | The lessons. Only the `fr` values change. | me (#208) for these changes |
| [docs/architecture/product.md](../../../../docs/architecture/product.md) | Section 5: the "free key" decision (#204). | changed in #206 (the file was then called `docs/PRODUCT_ARCHITECTURE.md`) |

### Diagram of the files and dependencies

```mermaid
flowchart LR
  subgraph P206["#206: telling the truth"]
    LC["legal-content en, fr, de"]
    PAGE["/privacy and /terms pages"]
    COMP["compose.yml and compose.deploy.yml (x-logging)"]
    ENV[".env.example, README"]
    LC --> PAGE
    COMP -.->|"makes section 5 true"| LC
    ENV -.->|"points to section 4"| LC
  end
  subgraph P125["#125: tu in the interface"]
    FRJ["messages/fr.json"]
    I18N["e2e/tests/i18n.spec.ts"]
    I18N -->|"checks the headline"| FRJ
  end
  subgraph P208["#208: tu in the lessons"]
    COPY["lessonCopy.ts and copy.ts"]
    CT["lessonCopy.test.ts"]
    CONTENT["content/briefs and lessons"]
    LF["lesson-files.spec.ts"]
    PR["scripts/lessons/prompt.ts"]
    CT --> COPY
    LF --> CONTENT
    PR -->|"writes the next ones"| CONTENT
  end
  FRJ -.->|"same tone"| COPY
```

## 3. The code, piece by piece

> The excerpts are shortened: `// ...` marks what was cut, and the explanatory comments were added here. The exact code is in the linked file.

### 3.1 #206: what goes to Google, spelled out

**What happens.** Before a lesson's exam, the learner can ask a tutor questions. Each message goes to Google Gemini along with the lesson context. I wrote **the exact list** of that context, checking it against the code that builds the prompt ([discussion-prompt.ts](../../../../apps/api/src/lessons/discussion-prompt.ts)).

The current text of section 4 (in French):

```ts
"Avant chaque examen, le tuteur de la discussion d'une leçon fonctionne avec Google Gemini. Chaque message que vous lui envoyez part chez Google avec le texte de la leçon, la langue et le niveau de la leçon, votre langue d'interface, vos réponses fausses dans ses exercices d'entraînement (l'exercice, ce que vous avez répondu et la bonne réponse) et les messages précédents de la même discussion, mais aucun identifiant de votre compte : ni adresse e-mail, ni nom d'affichage, ni numéro de compte.",
"Ce projet utilise le niveau gratuit de l'API Gemini, et aucun fournisseur qui exclut l'entraînement. Sur le niveau gratuit, Google peut utiliser ces messages et les réponses pour améliorer ses produits, dont ses modèles, et des personnes chez Google peuvent les lire. N'écrivez rien de personnel au tuteur. Passer à un niveau payant ou à un autre fournisseur est une modification de cette politique, faite ici avant de prendre effet.",
```

And the code that builds the list of mistakes sent, for comparison:

```ts
export interface Mistake {
  prompt: lessons.player.PlanUnit['prompt'];
  yours: string | null;
  answer: string;
}
```

The exercise (`prompt`), what the learner answered (`yours`), the right answer (`answer`). That is exactly what the policy says.

**Before #206**, the same section said:

```ts
'Where a third-party model provider is used, prompts leave our infrastructure and are processed under that provider terms. We select providers that contractually exclude customer prompts from model training. // ...',
```

"We select providers that exclude training." It was the opposite of reality.

**Note.** The French policy says "vous". #125 doesn't touch the legal pages: they stay formal, like an official text.

### 3.2 #206: logs that don't keep everything forever

**What happens.** Each container writes its logs through Docker. By default, Docker keeps them **with no limit**. Caddy's log contains the IP address of every visitor. The policy said "logs deleted after 30 days": that was false.

**The fix.** A block written once at the top of the file, and reused on every service. At most 3 files of 10 MB per container; when they are full, the oldest is deleted.

```yaml
x-logging: &logging
  driver: json-file
  options:
    max-size: 10m
    max-file: "3"

services:
  caddy:
    logging: *logging
    # ...
```

- `&logging` gives the block a name. `*logging` copies it in.
- It is on the 12 services of `compose.yml`, and on the 13 of a server: 6 in `compose.deploy.yml` (which also has `migrate`) and 7 in the `compose.deploy.monitoring.yml` overlay (the monitoring).
- There are **three copies** of the block, one per file: a YAML anchor doesn't carry over from one file to another.

The policy now says logs are "capped in size and deleted by rotation, oldest first, never archived".

### 3.3 #206: warning the developers

**What happens.** Someone could one day put in a paid key, or switch providers, without thinking about the policy. So I wrote the warning **where the key goes**.

```sh
# Gemini API key, sent in a request header. The project runs on a free key:
# Google may train on what learners write to the tutor, and /privacy says so.
# A paid key or another vendor changes that page first (docs/architecture/product.md
# section 5). With gemini the api refuses to
```

### 3.4 #125: "tu" in the interface

**What happens.** The texts in `fr.json` are changed one by one. The key (the name of the text) doesn't change. Only the sentence changes. So the interface code has nothing to change.

```json
"headline": "Apprends une langue avec un tuteur qui s'adapte à toi !",
// ...
"chooseCourseHeading": "Que veux-tu apprendre ?",
// ...
"A1": "Tu te débrouilles avec des phrases simples.",
```

Before: "Apprenez une langue avec un tuteur qui s'adapte à vous !", "Que voulez-vous apprendre ?", "Vous vous débrouillez…".

**The "vous" that stays.** `"alreadyFriends": "Vous êtes déjà amis"`. Here "vous" means "you two": it is a plural, not politeness.

The browser test looked for the old headline. So it had to be changed:

```ts
name: "Apprends une langue avec un tuteur qui s'adapte à toi",
```

### 3.5 #208: the fixed lesson texts

**What happens.** Some sentences are added by the code to **every** lesson: the flashcard and dictation instructions, the exam title. They are in `lessonCopy.ts` and `copy.ts`, in three languages. I only change the French.

```ts
L(
  'Recall each word, then turn the card to check it.',
  'Rappelle-toi chaque mot, puis retourne la carte pour vérifier.',
  'Erinnere dich an jedes Wort und dreh dann die Karte um.',
),
```

```ts
examIntro: L('Your final exam', 'Ton examen final', 'Deine Abschlussprüfung'),
```

Before: "Rappelez-vous chaque mot, puis retournez la carte…" and "Votre examen final".

### 3.6 #208: a test so that "vous" doesn't come back (fixed texts)

**What happens.** The test takes **all** the fixed French texts. It splits each text into words. It looks for "vous", "votre", "vos", and verbs ending in "-ez". There are two exceptions: "chez" and "assez", which end in "ez" without being verbs.

**Why it's safe here.** These fixed texts never teach French. So they have **no** reason to say "vous".

```ts
const formal = (fr: string) =>
  (fr.match(/\p{L}+/gu) ?? []).filter(
    (word) =>
      /^(vous|votre|vos)$/i.test(word) || (/ez$/i.test(word) && !/^(chez|assez)$/i.test(word)),
  );
```

`/\p{L}+/gu` means "a run of letters": it is how the text is split into words, accents included.

### 3.7 #208: a test on the lessons in `content/`

**What happens.** The lessons, on the other hand, sometimes **teach** vous. A label can say "Le pluriel : nous, vous, ils, elles". So we can't ban the word "vous". We only look for sure signs of formal address:

- "votre" or "vos" in a label or an instruction;
- an instruction that **starts** with an "-ez" imperative ("Choisissez…", "Lisez…").

```ts
const possessive = (fr: string) => /\b(votre|vos)\b/i.test(fr);
// The first word of each sentence: "Lisez", "Rappelez" (of Rappelez-vous).
const imperative = (fr: string) =>
  fr.split(/(?<=[.?!;:])\s+/).some((sentence) => /ez$/i.test(sentence.split(/[\s-]/)[0]));
```

- `imperative` splits the instruction into sentences (after `.`, `?`, `!`, `;`, `:`), takes the first word of each sentence, and checks whether it ends in "ez".
- It also splits on the hyphen: "Rappelez-vous" gives "Rappelez".

The test only looks at **labels and instructions**. The explanations were fixed by hand, because they can't be checked this simply without catching the vous that is being taught.

### 3.8 #208: the lessons themselves

**What happens.** In each file, only the `"fr"` value changes. Even in the German or English lessons: they have French help for French speakers.

Example in `content/briefs/de-extended-family.json`:

```json
"fr": "Der Onkel est le frère de ton père ou de ta mère.",
```

Before: "…le frère de votre père ou de votre mère."

### 3.9 #208: the lesson author's prompt

**What happens.** The lessons are written by Claude, with a prompt. If the prompt says nothing, future lessons could go back to "vous". I added a rule, and bumped the prompt version (each lesson records the version it was written with).

```ts
export const PROMPT_VERSION = 'author-4';
// ...
- The French help around the exercises (instructions, explanations, hints, notes) addresses the learner with tu, as the interface does: "Choisis le mot", "ton nom", never "Choisissez" or "votre nom". Vous stays only where the lesson teaches it.
```

## 4. The execution path

### 4.1 Sequence: a message to the tutor, and what goes to Google

```mermaid
sequenceDiagram
  autonumber
  participant L as Learner (browser)
  participant A as API
  participant D as Database
  participant G as Google Gemini (free key)

  L->>A: a message to the tutor
  A->>D: read the lesson and the learner's answers
  A->>A: build the prompt
  Note over A: lesson, language, level, interface language, practice mistakes, earlier messages
  Note over A: never email, name, or account number
  A->>G: prompt + message
  Note over G: may be used for training, may be read by humans
  G-->>A: the answer
  A-->>L: the answer (the server keeps neither the message nor the answer, only a counter for the limits)
```

This is the path that section 4 of the policy now describes, word for word.

### 4.2 Decision: when the provider or the key changes

```mermaid
flowchart TD
  A["We want to change the key or the provider"] --> B{"Does the new provider train on the messages?"}
  B -->|"yes or we don't know"| C["Keep the section 4 that says so"]
  B -->|"no (paid key)"| D["Rewrite section 4"]
  C --> E["Update en, fr, de and lastUpdated"]
  D --> E
  E --> F["In the same PR as the key, before it goes live"]
```

### 4.3 Decision: "tu" or "vous" in a French text

```mermaid
flowchart TD
  A["A French text"] --> B{"Legal page?"}
  B -->|"yes"| V["vous (official text)"]
  B -->|"no"| C{"Does the lesson teach this vous?"}
  C -->|"yes: conjugation, s'il vous plaît, politeness"| V2["vous stays"]
  C -->|"no"| D{"Plural vous (several people)?"}
  D -->|"yes: Vous êtes déjà amis"| V3["vous stays"]
  D -->|"no"| T["tu"]
```

## 5. A concrete example, step by step

**Example 1: what Google receives (#206).**

A French-speaking learner is doing a German lesson. During practice, they got a word wrong. Before the exam, they ask the tutor "Pourquoi c'est der Onkel ?".

1. The API builds the prompt: "tutor for a German lesson, level A1", "answer in French" (their interface language).
2. It adds their mistake: the exercise, their answer, the right answer.
3. It adds the lesson content (the words, their translations, the examples).
4. It adds their question and the earlier messages.
5. All of that goes to Google. Their email, name and account number do not.
6. The policy says so, and also says: free key, Google can use it, don't write anything personal.

**Example 2: the same instruction, before and after (#208).**

In `content/lessons/fr-verb-etre-present.json`, an instructions page:

| Language | Before | After |
|---|---|---|
| `en` | Choose the word that completes the sentence. | (unchanged) |
| `fr` | Choisissez le mot qui complète la phrase. | Choisis le mot qui complète la phrase. |
| `de` | Wähle das Wort, das den Satz ergänzt. | (unchanged) |

If someone put "Choisissez…" back, the test in `lesson-files.spec.ts` would find "Choisissez" at the start of a sentence, ending in "ez", and print: `fr-verb-etre-present: Choisissez le mot qui complète la phrase.`

**Example 3: the "vous" that stays.** In `content/lessons/en-greetings.json`: "Vous allez vous revoir bientôt, alors on dit See you later !". Here "vous" refers to the two people in the dialogue: it is a plural, so it stays.

## 6. The tests

| File | What it checks | Command |
|---|---|---|
| [lessonCopy.test.ts](../../../../packages/shared/src/lessons/domain/lessonCopy.test.ts) | More than 60 fixed texts, no "vous / votre / vos" and no "-ez" verb. Plus three specific examples ("Ton examen final"…). | `pnpm --filter @ft/shared test` |
| [lesson-files.spec.ts](../../../../apps/api/src/lessons/lesson-files.spec.ts) | No "votre / vos" and no "-ez" imperative in the lessons' labels and instructions. | `pnpm --filter @ft/api test` |
| [i18n.spec.ts](../../../../e2e/tests/i18n.spec.ts) | The site in French shows "Apprends une langue avec un tuteur qui s'adapte à toi". | `make test-e2e` (the site must be able to start) |
| [legal.test.ts](../../../../apps/web/lib/legal/legal.test.ts) (Luca's) | Each legal document is long enough, has non-empty sections with unique anchors, and a fixed date. | `pnpm --filter @ft/web test` |
| [legal.spec.ts](../../../../e2e/tests/legal.spec.ts) | `/privacy` and `/terms` answer 200 and contain real text. | `make test-e2e` |

`make test` runs all the project's unit tests at once.

**What no test checks**: that the **meaning** of the policy matches the code. I did that by rereading the code (the tutor prompt, the tables, the cookies, the Docker config). The tests only check that the page exists and has enough text.

## 7. The concepts I need to be able to explain

1. **An honest policy.** A false privacy policy is worse than no policy: it misleads the user. The GDPR requires saying who the data is sent to. Here, Google, on a free key.
2. **Minimizing what is sent.** The prompt is built from a list of what goes **in**, not of what stays out. A new field doesn't go to Google by accident. No account identifier is in it.
3. **Free or paid.** On the free key, Google can train on the messages and have humans read them. It's a cost choice. It is written in the policy, and changing it forces rewriting the policy first.
4. **Log rotation.** IP addresses are personal data. Keeping them with no limit contradicted the policy. 3 files of 10 MB per container, the oldest deleted.
5. **Key-based i18n.** The code displays a key (`HomePage.headline`). Each language provides its sentence. Changing the tone means changing the sentences, not the code.
6. **Register.** A single tone across the whole app: "tu" in French, "du" in German. "Vous" stays only where it is taught, plural, or in an official text.
7. **Blocking a bug from coming back.** Fixing is not enough: we add a test that fails if "vous" comes back, and a rule in the prompt for future lessons.

## 8. Possible questions at the oral defence

**Q: What was wrong in the privacy policy?**

A: It promised a provider that doesn't train on the messages, while the Gemini key is free. It also talked about things that don't exist: RAG, live sessions, an export button, emails, backups, 30-day logs.

**Q: What exactly goes to Google?**

A: The message, the earlier messages, the lesson content, its language and level, the interface language, and the practice mistakes (exercise, answer given, right answer). Never the email, the name or the account number.

**Q: Why a free key and not a paid one?**

A: That's the decision made for the project (#204), written in `docs/architecture/product.md` section 5. A paid key would cost a few dozen euros for the whole project, but that's not the important point. The important point: a free key is acceptable **if we say so**. Switching to a paid key means changing the policy in the same PR.

**Q: Why touch Docker in a PR about the policy?**

A: The policy says the logs with IP addresses are capped and deleted by rotation. Without the `x-logging` block, Docker kept them forever. Either you change the text, or you change the system: I made the system true.

**Q: Why three copies of the `x-logging` block?**

A: A YAML anchor only works inside its own file. So `compose.yml`, `compose.deploy.yml` and `compose.deploy.monitoring.yml` each have their own. (In #206, there were two: the server monitoring was still in `compose.deploy.yml`.)

**Q: Did you write the legal pages?**

A: No. Luca created them (#26), VictorBro changed them a lot, and Luca added the Gemini paragraph for the discussion (#205). I fixed the content so it matches the code (#206).

**Q: Why "tu" and not "vous"?**

A: German already said "du". A learning app talks like a private tutor, in a close tone. And there has to be **a single** tone everywhere.

**Q: Why does the privacy policy still say "vous"?**

A: It's an official text. #125 doesn't touch the legal pages: its commit message says so ("Legal pages and the question bank stay unchanged").

**Q: Why not just ban the word "vous" in all lessons?**

A: Because the lessons teach it: "nous, vous, ils", "s'il vous plaît", polite vous. The lessons test only looks for sure signs: "votre", "vos", or an instruction that starts with an "-ez" verb.

**Q: And in the fixed texts, why is the test stricter?**

A: These texts never teach French. They have no reason to say "vous". So everything is banned, except "chez" and "assez".

**Q: How do you stop future lessons from going back to "vous"?**

A: The lesson author's prompt asks for "tu", and its version goes to `author-4`. And if a lesson still arrives with "Choisissez…", `lesson-files.spec.ts` fails.

**Q: Why change German and English lessons for the French "tu"?**

A: They have French help for French-speaking learners. Only the `"fr"` values change.
