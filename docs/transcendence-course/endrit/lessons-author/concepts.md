# Technical concepts behind `lessons:author`, explained simply

Back to the [README](README.md).

---

## 1. `child_process`: running another program from Node

**A process** is a running program. Our Node script is a process. It can start **another** program: that's called the **child process**. The Node module `node:child_process` is for that.

Each process has three standard "pipes":
- **stdin** (standard input): what we write to it, as if typing on the keyboard;
- **stdout** (standard output): what it normally prints;
- **stderr** (standard error): its error messages.

**Analogy:** you pass a message to someone in another room through a tube (stdin), they answer through another tube (stdout), and complain through a third (stderr).

In [providers/claude.ts](../../../../apps/api/scripts/lessons/providers/claude.ts):

```ts
const child = spawn(bin, args, { cwd: WORK_DIR, stdio: ['pipe', 'pipe', 'pipe'] });
// [...]
child.stdout.on('data', (d) => (stdout += d));
child.stderr.on('data', (d) => (stderr += d));
child.on('error', (e) => settle(() => reject(e)));
child.on('close', (code) =>
  settle(() => {
    // [...] JSON.parse(stdout), then resolve or reject
  }),
);
child.stdin.end(prompt);
```

(`// [...]` marks the lines cut.) The stdout data arrives chunk by chunk and is accumulated in `stdout`. `stdin.end(prompt)` writes the prompt and then closes stdin.

- **`spawn`** starts the program **without waiting** for it to finish (asynchronous). We receive the data as it comes (`data` events), then the `close` event at the end.
- **`spawnSync`** (used in `findClaude`) waits for it to finish. It's only used to test whether `claude --version` works.
- **`stdio: ['pipe','pipe','pipe']`**: the three pipes are connected to our script.
- **`stdin.end(prompt)`**: writes the prompt and **closes** the input. `claude -p` then knows the message is complete.
- **Why stdin and not an argument?** A prompt can be very long; the command line has a size limit, and the text doesn't need to be escaped.
- **`cwd: WORK_DIR`**: the child's working folder is a temporary folder, outside the repo.
- The whole thing is wrapped in a **`Promise`**: `resolve` when the output is valid JSON, `reject` otherwise. The `settled` flag prevents answering twice (for example timeout then `close`).
- **Timeout**: a `setTimeout` sends `SIGTERM` ("please stop"), then `SIGKILL` ("forced stop") 5 s later. `.unref()` stops this timer from keeping Node alive for nothing.

---

## 2. Claude Code's headless mode

`claude -p` ("print"): Claude Code answers **once** without an interface, then exits. `--output-format json`: the output is a JSON object with, among other things, `result` (the text), `session_id`, `usage` (tokens), `total_cost_usd`, `is_error`. `--resume <id>` resumes an existing conversation: that's what lets the model **correct** its lesson instead of rewriting it.

**Token**: a small piece of text (roughly part of a word). Models count their work in tokens. The report separates input tokens, output tokens, and tokens read from the **cache** (text already seen, cheaper: it's the system prompt, identical for all lessons of a kind).

---

## 3. Why version the prompts (`PROMPT_VERSION`)

A **prompt** is the text of instructions given to the model. When we change it, the lessons it produces change too. Without a version, we would no longer know **which** instructions produced **which** lesson.

In [prompt.ts](../../../../apps/api/scripts/lessons/prompt.ts):

```ts
/** Raise it when the prompt changes: every file records the version it was written with. */
export const PROMPT_VERSION = 'author-4';
```

`complete.ts` copies this value into each file's `provenance.promptVersion`.

It's used to:
- **trace**: the file shows which prompt wrote it (in the repo, some lessons are `author-2` and others `author-3`; the current version, `author-4` (#208), hasn't written any file yet);
- **redo in a targeted way**: if `author-2` produced a defect, we find exactly the lessons concerned;
- **compare**: quality or number of attempts before/after a prompt change.

It's the same idea as a database schema version number: we record **what** a piece of data was produced with. `lessons:check --write` (used by the skill) also records `PROMPT_VERSION`, with `model: 'claude-code'` by default (`--model` option to set another one).

The three prompts:
- **`systemPrompt(kind)`**: the rules for a kind (source code of the schemas and validators, an example lesson that passes, the reply format, what the validators can't see). Identical for all lessons of a kind.
- **`lessonPrompt(...)`**: what changes per lesson (the outline entry, 5 neighbours on each side, the titles already taken).
- **`issuesPrompt(issues, editProblems)`**: the following messages, the list of problems and of edits that couldn't be applied.

---

## 4. Rate limit, quota, HTTP 429

- **HTTP 429 "Too Many Requests"**: the server says "you're going too fast, come back later". It's temporary. In our code: `RateLimitError`.
- **Quota / usage limit**: the subscription has used up its credit for the period. Retrying in 2 minutes is pointless. In our code: `QuotaError`.

The `refusal(status, message)` function in [providers/chat.ts](../../../../apps/api/scripts/lessons/providers/chat.ts) classifies a refusal. The order matters: we first test "rate limit" (because a rate limit message also contains "limit reached"), then the quota words, then the 429 status. The patterns are **narrow on purpose**: a crash that mentions a "memory limit" must not stop the whole run.

---

## 5. Exponential backoff

**Backoff** = "backing off": after a refusal, we wait before retrying. **Exponential** = each wait is **longer** than the previous one (often double).

```ts
/** The pauses before each retry: 30 s, 1 min, 2 min, then the run stops. */
export const RETRY_DELAYS_MS = [30_000, 60_000, 120_000];
```

`retryRateLimits(call)`:
1. tries; if `RateLimitError`, prints a message, waits 30 s;
2. retries; if again, waits 1 min;
3. retries; if again, waits 2 min;
4. last attempt; if still rate limited, **the limit isn't short**: we turn it into a `QuotaError` and the run stops.

Any other error is rethrown right away (no retry).

**Why double?** If the server is overloaded, retrying quickly makes the overload worse. Waiting longer and longer gives the server time to free up, with few attempts in total. Here the delays are a **fixed list** (no added randomness, which is called "jitter").

**Analogy:** someone doesn't answer the phone. You call back in 30 s, then 1 min, then 2 min. After that, you figure they're away for the day (quota) and you stop.

---

## 6. "Edits": correcting without sending everything back

Instead of sending back the whole lesson for 3 mistakes, the model can send:

```json
{"edits":[{"file":"brief","path":"targets.3.examForms","value":["un livre"]},
          {"file":"content","path":"steps.2.pages.0.items.1","delete":true}]}
```

- The **path** is the same as in the problems: keys separated by dots, numbers are list indices.
- The replacements (`value`) are applied first, in order. The deletions come next, **from the highest index to the lowest**: deleting 1 then 3 does remove those two (otherwise, after deleting 1, the old 4 would become 3).
- Nothing is guessed: a wrong path comes back to the model as a problem.

Benefit: fewer tokens, faster reply, less risk of breaking what was already right.

---

## 7. The concurrency pool

`pool(items, concurrency, work, stopped)` in [author.ts](../../../../apps/api/scripts/lessons/author.ts) creates `concurrency` "workers". Each worker does: "as long as there are lessons left and no stop has been requested, take the next one and process it". `Promise.all` waits for them all to finish. It returns the number of lessons **never started** (for the summary).

This isn't multithreading: Node has a single thread of execution, but while one lesson is **waiting** for `claude` (input/output), the other can move forward.

---

## 8. Provenance and hash

`sha256(value)` in [json.ts](../../../../apps/api/scripts/lessons/json.ts) hashes `canonicalJson(value)`:
- **`canonicalJson`** sorts the keys: the same object always gives the same text;
- **sha256** turns that text into a unique 64-character fingerprint.

The brief keeps the fingerprint of the outline entry; the content keeps that of the outline **and** the brief. If the outline changes later, you can see that the lesson was written for another version.
