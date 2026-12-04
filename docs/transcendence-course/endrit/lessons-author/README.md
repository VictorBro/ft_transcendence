# Side module · `lessons:author`: writing the lessons with a model (PR #178)

> Files in this folder:
> - [workflow.md](workflow.md): the workflow summed up on one page.
> - **README.md** (this file): the role, the files, the diagrams, a real example, the oral questions.
> - [concepts.md](concepts.md): the technical notions explained simply (`child_process`, versioned prompts, exponential backoff, quota, 429).

---

## 1. What is this module for?

Our app offers **lessons** (vocabulary, grammar, "functions" = communication situations, reading). Each lesson is a **JSON file** in `content/`. There are hundreds of them: we can't write them all by hand.

`lessons:author` is a **command-line tool** (a script, not an API route). It asks an AI model (Claude, through the `claude` program installed on the machine) to write the lessons, **checks** each lesson with our validators, and **sends the errors back** to the model until the lesson is valid.

**Analogy: a student and an automatic marker.**
- The student (the model) hands in a paper (the lesson draft).
- The marker (our zod validators in `packages/shared/src/lessons`) hands back the list of mistakes.
- The student corrects **the same paper**, in the same conversation.
- After at most 4 attempts, either the paper is accepted and filed in the binder (`content/`), or it goes into the "to review" tray (`failed/`).

Key points to remember for the oral:
- **Nothing is generated at runtime or at deployment.** The lessons are written once, then committed to the repo (`docs/content/lessons.md` §7).
- **No API key.** The script runs the `claude` binary in non-interactive mode (`claude -p`) on the team member's Claude Code subscription.
- **The rules aren't copied into the prompt "by hand"**: the system prompt contains the **source code** of the schemas and validators. So a rule that changes arrives automatically on the next run.
- **An existing file is never overwritten.** To redo a lesson, you delete its files.

---

## 2. Input and outputs

| What | Where | Role |
|---|---|---|
| **Input**: the outline | `content/outlines/<lang>-<level>.json` (e.g. [fr-a2.json](../../../../content/outlines/fr-a2.json)) | The ordered list of lessons to write: `id`, `kind`, `theme`/`topic`, `workingTitle`, `intent` |
| **Output**: the brief | `content/briefs/<id>.json` | The detailed plan of the lesson. For vocabulary, it's **the only** file: the app builds the playable lesson from it |
| **Output**: the content | `content/lessons/<id>.json` | The playable lesson (pages, exercises). For grammar, functions, reading |
| Working files (not committed) | `$TMPDIR/ft-lessons-author/` (`WORK_DIR`) | System prompts per kind, failed drafts (`failed/<id>.json`), `report-<date>.json` reports |

Each file written carries a **provenance**: which tool, which model, **which prompt version**, when, and a hash (sha256 fingerprint) of the outline entry. Real example in [fr-re-verbs-present.json](../../../../content/briefs/fr-re-verbs-present.json):

```json
"provenance": {
  "generator": "ft lessons:author",
  "model": "sonnet",
  "promptVersion": "author-2",
  "generatedAt": "2026-11-01T18:35:56.300Z",
  "inputHashes": { "outline": "ea1e49ea…" }
}
```

In the repo today: 144 briefs carry `author-2` and 72 carry `author-3`. The current value of `PROMPT_VERSION` is `author-4` (since #208, which asks for "tu" in the French help text): no file carries it yet. #208 fixed the existing files by hand, without changing their provenance.

---

## 3. The commands (`package.json` scripts)

In [apps/api/package.json](../../../../apps/api/package.json):

```json
"lessons:author": "pnpm --filter @ft/shared run build && tsx scripts/lessons/author.ts",
"lessons:check":  "pnpm --filter @ft/shared run build && tsx scripts/lessons/check.ts"
```

- `pnpm --filter @ft/shared run build`: we **build the shared package first**, because the validators come from `@ft/shared`.
- `tsx`: runs a TypeScript file directly, without a separate compile step.
- The scripts run from `apps/api` (pnpm moves there). That's why `files.ts` goes up two folders to find `content/`.

### `lessons:author` (automatic mode)

```bash
pnpm --filter @ft/api lessons:author fr a1                    # the next 12 lessons without files
pnpm --filter @ft/api lessons:author fr a1 --max 3            # only 3
pnpm --filter @ft/api lessons:author fr a1 --only fr-subject-pronouns --model opus
```

| Option | Default | Meaning |
|---|---|---|
| `--only <id,id…>` | — | only these lessons |
| `--max <n>` | 12 | lessons per run |
| `--concurrency <n>` | 2 | lessons written in parallel |
| `--model` | `sonnet` | `sonnet`, `opus`, `haiku` or a full id |
| `--effort` | the model's | `low` … `max` |
| `--attempts <n>` | 4 | replies per lesson, the first included |
| `--timeout <min>` | 15 | max time for one reply |
| `--claude-bin <path>` | found automatically | path to the `claude` binary |

The options are read with Node's `parseArgs` in `strict` mode: an unknown option is an **error**, not ignored.

### `lessons:check` (checking a lesson)

```bash
pnpm --filter @ft/api lessons:check <id> --rules                     # prints the prompt lessons:author would send
pnpm --filter @ft/api lessons:check <id> --draft draft.json          # checks a draft, lists the problems
pnpm --filter @ft/api lessons:check <id> --draft draft.json --write  # and writes it to content/ if it passes
pnpm --filter @ft/api lessons:check <id>                             # checks the files already committed
```

It's **the same check** (`checkDraft`) as `lessons:author`, but by hand. It's used by the `author-lessons` skill and by anyone writing with any other model (you paste the output of `--rules` into that model). Exit code 1 if a problem remains.

Detail: `--draft` is read from the folder where you **typed** the command (`INIT_CWD`, a variable set by pnpm), not from `apps/api`.

### The `author-lessons` skill (interactive mode)

[.claude/skills/author-lessons/SKILL.md](../../../../.claude/skills/author-lessons/SKILL.md): a **skill** is an instruction sheet for a Claude Code session. You type `/author-lessons fr a2` in Claude Code. The session writes each draft itself in its temporary folder, runs `lessons:check --draft`, corrects (4 rounds max), rereads once for gross errors, then runs `--write`.

| | `/author-lessons` skill | `lessons:author` |
|---|---|---|
| Who writes | the Claude Code session | `claude -p` started by our script, cut off from the repo |
| Who checks | `lessons:check` | `checkDraft` directly |
| Human-like review | the session rereads each lesson | no: reread a few lessons before the PR |
| Failures | listed at the end | `$TMPDIR/ft-lessons-author/failed/` |

---

## 4. The files and their role

Everything is in [apps/api/scripts/lessons/](../../../../apps/api/scripts/lessons/) (and not in `scripts/lessons/` at the root).

| File | Role in one sentence |
|---|---|
| [author.ts](../../../../apps/api/scripts/lessons/author.ts) | The entry point: reads the options, picks the lessons (`pickLessons`), runs the per-lesson loop (`authorLesson`) in a **pool** of 2 in parallel, prints the summary |
| [prompt.ts](../../../../apps/api/scripts/lessons/prompt.ts) | Builds the texts sent to the model: `systemPrompt(kind)`, `lessonPrompt(...)`, `issuesPrompt(...)`, and `PROMPT_VERSION = 'author-4'` |
| [providers/chat.ts](../../../../apps/api/scripts/lessons/providers/chat.ts) | The **contract** for a model provider (`Provider`, `Chat`, `Reply`), the `QuotaError` / `RateLimitError` errors, `refusal()` which classifies a refusal, `retryRateLimits()` which retries |
| [providers/claude.ts](../../../../apps/api/scripts/lessons/providers/claude.ts) | The Claude implementation: finds the binary (`findClaude`), runs it with `spawn` (`runClaude`), resumes the conversation with `--resume` |
| [reply.ts](../../../../apps/api/scripts/lessons/reply.ts) | Reads the model's reply: extracts the first JSON object (`parseReply`) and applies it to the draft (`applyReply`) |
| [edits.ts](../../../../apps/api/scripts/lessons/edits.ts) | Applies **targeted edits** (`{"edits":[…]}`) instead of sending back the whole lesson |
| [check-draft.ts](../../../../apps/api/scripts/lessons/check-draft.ts) | The shared check: `complete()` then `validateLesson`, then checks that the title isn't already taken |
| [complete.ts](../../../../apps/api/scripts/lessons/complete.ts) | Adds what the model doesn't have to write: the envelope (id, lang, level...), the provenance, the scoring, the durations |
| [times.ts](../../../../apps/api/scripts/lessons/times.ts) | Computes **all the durations** with the formulas from `@ft/shared`, so they are always right |
| [check.ts](../../../../apps/api/scripts/lessons/check.ts) | The `lessons:check` command |
| [files.ts](../../../../apps/api/scripts/lessons/files.ts) | Reads the outline, knows which files exist (`filesOf`), reads the taken titles, writes the lessons formatted by prettier, writes to `WORK_DIR` |
| [json.ts](../../../../apps/api/scripts/lessons/json.ts) | Small JSON helpers: `isObject`, `canonicalJson`, `sha256` (for the provenance) |
| [report.ts](../../../../apps/api/scripts/lessons/report.ts) | Prints one line per lesson, the final summary, and saves a JSON report |
| [SKILL.md](../../../../.claude/skills/author-lessons/SKILL.md) | The `/author-lessons` skill for a Claude Code session |
| [validateLesson.ts](../../../../packages/shared/src/lessons/validateLesson.ts) | (in `@ft/shared`) The final validator everyone uses, including the tests and the seed |

### File dependency diagram

```mermaid
flowchart LR
  author["author.ts (lessons:author)"]
  check["check.ts (lessons:check)"]
  skill["SKILL.md (/author-lessons)"]
  prompt["prompt.ts"]
  chat["providers/chat.ts"]
  claude["providers/claude.ts"]
  reply["reply.ts"]
  edits["edits.ts"]
  checkDraft["check-draft.ts"]
  complete["complete.ts"]
  times["times.ts"]
  files["files.ts"]
  json["json.ts"]
  report["report.ts"]
  shared["@ft/shared (validateLesson, schemas)"]
  bin["claude binary (child process)"]

  skill -->|"runs"| check
  author --> prompt
  author --> chat
  author --> claude
  author --> reply
  author --> checkDraft
  author --> files
  author --> report
  check --> checkDraft
  check --> prompt
  check --> files
  claude --> chat
  claude --> prompt
  claude --> files
  claude -->|"spawn"| bin
  reply --> edits
  checkDraft --> complete
  checkDraft --> shared
  complete --> times
  complete --> json
  times --> shared
  prompt -->|"reads the source code"| shared
  files --> shared
  report --> files
  report --> chat
```

---

## 5. The full execution path

### 5.1 Sequence diagram

```mermaid
sequenceDiagram
  autonumber
  actor Dev as Developer
  participant A as author.ts
  participant F as files.ts
  participant P as prompt.ts
  participant C as providers/claude.ts
  participant K as claude -p process
  participant R as reply.ts and edits.ts
  participant V as check-draft.ts and validateLesson
  participant Rep as report.ts

  Dev->>A: pnpm --filter @ft/api lessons:author fr a2 --max 2
  A->>A: readOptions() with strict parseArgs
  A->>F: readOutline(fr, A2)
  F-->>A: outline validated by LessonOutlineFileSchema
  A->>A: pickLessons(): entries without files, in order, no gap
  A->>C: claudeProvider(options)
  C->>P: systemPrompt(kind) for the 4 kinds
  C->>F: writeWork(kind.system.md)
  A->>F: readUsedTitles(fr)
  loop pool: 2 lessons in parallel
    A->>C: startChat(kind)
    A->>P: lessonPrompt(entry, 5 neighbours on each side, taken titles)
    loop at most 4 attempts, as long as there is no stop
      A->>C: chat.send(prompt)
      C->>K: spawn claude -p --output-format json --system-prompt-file ... [--resume session]
      C->>K: stdin.end(prompt)
      K-->>C: stdout: a JSON with result, session_id, usage
      C-->>A: Reply (text + tokens + cost)
      A->>R: applyReply(draft, text)
      alt unreadable reply
        R-->>A: error
        A->>P: issuesPrompt([error])
      else readable
        R-->>A: updated draft (+ editProblems)
        A->>V: checkDraft(draft, ctx, taken titles)
        V->>V: complete(): envelope, provenance, scoring, durations
        V->>V: validateLesson(brief, content)
        V->>V: title already taken?
        alt no problem
          V-->>A: files
          A->>F: writeLesson(id) to content/briefs and content/lessons
          Note over A: lesson written right away, out of the loop
        else problems
          V-->>A: issues
          A->>P: issuesPrompt(issues, editProblems)
        end
      end
    end
    A->>Rep: printProgress(run)
  end
  A->>Rep: printSummary() then saveReport()
  Rep-->>Dev: summary + path to the JSON report
```

### 5.2 The decisions: retry, quota, rate limit, giving up

```mermaid
flowchart TD
  S["chat.send(prompt)"] --> RUN["runClaude: spawn the claude process"]
  RUN --> T{"More than 15 min?"}
  T -->|"yes"| KILL["SIGTERM then SIGKILL after 5 s"] --> ERR["Error: timeout"]
  T -->|"no"| J{"Is stdout JSON?"}
  J -->|"no"| CLS["refusal(text)"]
  J -->|"yes"| ISERR{"is_error?"}
  ISERR -->|"no"| OK["Reply returned to authorLesson"]
  ISERR -->|"yes"| CLS
  CLS --> RL{"text: rate limit or too many requests?"}
  RL -->|"yes"| RLE["RateLimitError"]
  RL -->|"no"| Q{"text: usage limit, limit reached or quota?"}
  Q -->|"yes"| QE["QuotaError"]
  Q -->|"no"| H{"HTTP status 429?"}
  H -->|"yes"| RLE
  H -->|"no"| ERR2["Ordinary Error"]

  RLE --> W{"Pauses left (30 s, 1 min, 2 min)?"}
  W -->|"yes"| PAUSE["wait then resend the same prompt"] --> RUN
  W -->|"no, 4th failure"| QE

  QE --> STOP["s.stop = message: no more new lessons, each lesson in progress stops"]
  STOP --> QOUT["outcome = quota"]
  ERR --> EOUT["outcome = error: this lesson only"]
  ERR2 --> EOUT

  OK --> CHK{"checkDraft without problems?"}
  CHK -->|"yes"| WRITE["writeLesson: outcome = written"]
  CHK -->|"no"| ATT{"attempts < 4?"}
  ATT -->|"yes"| ISS["issuesPrompt, same conversation"] --> S
  ATT -->|"no"| FAIL["outcome = failed: draft and problems in failed/id.json"]
```

To remember:
- **RateLimitError** = a **short** refusal (HTTP 429). We wait and resend **the same** prompt in **the same** session (nothing was added to the conversation).
- **QuotaError** = a refusal **that lasts** (the subscription's usage limit). The next lesson would be refused too, so **the whole run stops cleanly** instead of failing all the remaining lessons.
- An **ordinary error** (crash, timeout, error reply) fails **a single lesson**.
- The process exit code is **1** if a lesson isn't written, if some lessons didn't start, or if a quota stopped the run.

---

## 6. What actually happens? Step-by-step example

Command: `pnpm --filter @ft/api lessons:author fr a2 --max 2`

1. **pnpm** moves into `apps/api`, builds `@ft/shared`, then runs `tsx scripts/lessons/author.ts fr a2 --max 2`.
2. **`readOptions`** validates `fr` (with `LanguageSchema`) and `a2` → `A2` (with `LevelSchema`). Defaults: 2 in parallel, 4 attempts, `sonnet`, 15 min.
3. **`readOutline('fr', 'A2')`** reads `content/outlines/fr-a2.json` and validates it with zod.
4. **`pickLessons`** keeps the entries **without any file**, in order. Today, the first 12 of fr A2 exist, so it takes the 13th and the 14th: `fr-adverb-position-past` (grammar) and `fr-life-events` (vocabulary). If we had asked for `--only fr-life-events` alone, the script would have **refused**: the 13th would stay without files before the 14th (a "gap"), and a level's lessons must be the first ones in the outline (#84).
5. **`claudeProvider`** finds the `claude` binary (in the `PATH`, otherwise the one from the VS Code extension), and writes 4 files `vocabulary.system.md`, `grammar.system.md`... in `$TMPDIR/ft-lessons-author/`. Each file contains the **source code** of the kind's schemas and validators, plus **one complete lesson that passes**, plus the reply format.
6. The **pool** starts the 2 lessons at the same time.
7. For `fr-adverb-position-past`, **`lessonPrompt`** writes: the outline entry as JSON, the 5 lessons before and after (so as not to repeat them), and all the titles already taken in French.
8. **Attempt 1.** `runClaude` runs `claude -p --output-format json --model sonnet --tools "" --setting-sources "" --strict-mcp-config --system-prompt-file …/grammar.system.md`, writes the prompt to its **stdin**, and reads its **stdout**. The model replies with a `{"brief":{…},"content":{…}}` object on one line. The `claude` output JSON also gives a `session_id`, kept for later.
9. **`applyReply`** extracts the first JSON object (even if it's in a code block or followed by text) and replaces the draft.
10. **`checkDraft`**: `complete()` adds `schemaVersion`, `id`, `lang`, `level`, `provenance` (with `promptVersion: "author-4"`), the scoring (35% practice, 65% exam), and computes `estimatedMinutes` and the `timeLimitS` of the exam pages. Then `validateLesson` answers with, for example, 3 problems like `brief.blocks.1.exercises.0: …`.
11. **`issuesPrompt`** lists these 3 problems and suggests replying only with `{"edits":[…]}`.
12. **Attempt 2.** Same command, plus `--resume <session_id>`: the model **sees its previous reply** and corrects it. It replies `{"edits":[{"file":"brief","path":"blocks.1.exercises.0.items.2","value":…}]}`. `applyEdits` applies the replacements in order, then the deletions from the highest index to the lowest.
13. **`checkDraft`** finds nothing more. The title is recorded in `usedTitles` (with no `await` between the check and the recording, so that two lessons in parallel can't take the same title), then **`writeLesson`** writes `content/briefs/fr-adverb-position-past.json` and `content/lessons/fr-adverb-position-past.json`, formatted by prettier.
14. **`printProgress`** prints for example: `✓ [1/2] fr-adverb-position-past  grammar  2 attempts  5 min 10 s  out 9.3k tok`
15. When the 2 lessons are done, **`printSummary`** prints: written / failed / not done, total time and time per kind, tokens, "API equivalent in dollars" (not billed on a subscription, it's a measure of the quota used), and an estimate of the time for the rest of the level. **`saveReport`** writes `report-<date>.json` to `WORK_DIR`.
16. The developer rereads a few lessons, runs the tests (`lesson-files.spec.ts`), and opens a PR with the new files in `content/`.

(The durations and the number of problems in this example are illustrative; the sequence of steps follows the code exactly.)

---

## 7. Important code details

- **One conversation per lesson** (`startChat`). The first message sends the lesson, the following ones send only the problems. The model **corrects its own lesson** instead of starting over.
- **The system prompt is the same for all lessons of a kind**: it is written once to a file, and Claude Code **caches** it from the 2nd lesson on (fewer tokens).
- **The model is isolated**: `--tools ""` (no tools), `--setting-sources ""` (no settings or CLAUDE.md), `--strict-mcp-config` (no MCP server), our system prompt instead of Claude Code's, and the process runs in `WORK_DIR` (its sessions don't clutter the member's session list).
- **The model doesn't write what the code can compute** (`complete.ts`, `times.ts`): the durations are recomputed with the formulas from `@ft/shared`, so a completed lesson always agrees with its validator.
- **What the validators can't see** (a single right answer per blank, agreements, etc.) is spelled out in the system prompt, in the "What the checks cannot see" section.
- **Edit safety**: the keys `__proto__`, `constructor`, `prototype` are refused (prototype pollution). A path that doesn't exist is **never guessed**: it is sent back to the model as a problem.
- **A lesson is written as soon as it passes**: if you stop the script, you only lose the lessons in progress. The next run picks up where it stopped (it skips the lessons that have files).
- **A "partial" lesson** (only one of its two files) is left as is, with a warning.

---

## 8. Possible oral questions

**Q: Why not generate the lessons on the fly when the user asks for them?**

A: Because we want **checked and stable** content: each lesson passes the validators, is reread, then committed. No cost or waiting at runtime, and the jury always sees the same lesson.

**Q: How does your script talk to the model?**

A: It runs the `claude` program as a **child process** with `spawn`, writes the prompt to its standard input (stdin), and reads its standard output (stdout) in JSON format.

**Q: How does the model remember its previous reply?**

A: `claude` returns a `session_id`. The following calls add `--resume <session_id>`.

**Q: What happens if the model replies with nonsense?**

A: `parseReply` looks for the first JSON object. If there isn't one, it's a problem sent back to the model ("your reply is not one JSON object"). It counts as an attempt.

**Q: How many attempts?**

A: 4 by default (`--attempts`). After that, the last draft and its problems go to `$TMPDIR/ft-lessons-author/failed/<id>.json`.

**Q: Difference between `QuotaError` and `RateLimitError`?**

A: Rate limit = short refusal (429): we retry after 30 s, 1 min, 2 min. Quota = the subscription's usage limit: we stop the whole run. A rate limit that lasts beyond the 3 pauses becomes a quota.

**Q: Why `PROMPT_VERSION`?**

A: Each file records the version of the prompt that wrote it. If a batch of lessons has a defect, we know which prompt produced it and which ones to redo.

**Q: Why put the validators' source code in the prompt?**

A: It's the **truth**: no summary that could be wrong or out of date. If a rule changes, the next run sends it automatically.

**Q: How do you avoid two lessons with the same title?**

A: `readUsedTitles` reads all the titles for the language, "folded" (`foldText`: ignoring case and accents). `checkDraft` refuses a title already taken. In parallel, the title is reserved with no `await` between the test and the recording, so no race is possible (Node runs that bit in one go).

**Q: Why doesn't the model write the durations?**

A: Because the validator recomputes them to the second with formulas. The code computes them with the **same** formulas (`times.ts`), so they are always right.

**Q: What is `lessons:check`?**

A: The same check, by hand, for one lesson: print the rules (`--rules`), check a draft (`--draft`), write it if it passes (`--write`). It's the tool behind the `/author-lessons` skill.

**Q: Why `--tools ""`?**

A: The model only needs to reply with text. Without tools, it can neither read nor modify the repo: that's safer and more reproducible.

**Q: What happens if `claude` hangs?**

A: After 15 min, we send `SIGTERM`, then `SIGKILL` 5 s later if it doesn't stop. The lesson goes to `error`.

**Q: How is the parallelism handled?**

A: A small `pool` function starts N "workers" (2 by default) that take the next lesson from a queue. Before taking one, each checks that no quota has asked for a stop.
