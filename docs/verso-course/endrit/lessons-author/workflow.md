# Writing lessons: the workflow in brief

A short summary of [README.md](README.md). The code is in [apps/api/scripts/lessons/](../../../../apps/api/scripts/lessons/).

## The idea in one sentence

An AI model writes the lesson, our validators grade it, the model fixes it, and once it passes we write it to `content/`.

## The path of a lesson

```mermaid
flowchart LR
  O["content/outlines/fr-a2.json<br/>the plan"] --> W["the model writes<br/>a draft"]
  W --> C{"lessons:check<br/>valid?"}
  C -->|"no: list of errors"| W
  C -->|"yes"| F["content/briefs/id.json<br/>content/lessons/id.json"]
  F --> PR["review, test, PR"]
  PR --> S["make seed<br/>the lesson lands in the database"]
```

- **Input**: the outline `content/outlines/<lang>-<level>.json`, the ordered list of lessons to write.
- **Output**: `content/briefs/<id>.json` (the detailed plan; for vocabulary it is the only file) and `content/lessons/<id>.json` (the playable lesson, for grammar, functions and reading).
- **At most 4 attempts** per lesson. After that, it is set aside.
- **Never overwrite**: to redo a lesson, delete its files first.
- **Nothing is generated in production**: lessons are written once, committed, then copied into the database by the seed.

## Two ways to do it

### 1. Automatic: `lessons:author`

```bash
pnpm --filter @ft/api lessons:author fr a2            # the next 12 lessons without files
pnpm --filter @ft/api lessons:author fr a2 --max 3    # only 3
```

The script runs `claude -p` (Claude Code subscription, no API key), sends it the rules, checks each answer and sends the errors back in the same conversation. Failed lessons go to `$TMPDIR/ft-lessons-author/failed/`. If the quota runs out, everything stops cleanly; running the same command again picks up where it left off.

### 2. Inside Claude Code: the `/author-lessons` skill

```
/author-lessons fr a2
```

The session writes each draft itself and uses `lessons:check` to verify it:

| Step | Command |
|---|---|
| See the rules | `pnpm --filter @ft/api lessons:check <id> --rules` |
| Check a draft | `pnpm --filter @ft/api lessons:check <id> --draft draft.json` |
| Write it if it passes | `pnpm --filter @ft/api lessons:check <id> --draft draft.json --write` |

Advantage: the session rereads each lesson for the mistakes the validators can't see (wrong language, wrong exam answer).

Without Claude Code, you can do the same with any model: paste the output of `--rules` into it, then check its answer with `--draft`.

## Before the PR

```bash
pnpm --filter @ft/api lessons:check <id>                      # one lesson already written
pnpm --filter @ft/api test src/lessons/lesson-files.spec.ts   # all lessons, like the CI
npx prettier --check content/briefs content/lessons
```

Reread a few lessons by hand, then open the PR with the new files in `content/`.

## The 3 things to say at the oral

1. The prompt contains the **source code** of the validators: a rule that changes reaches the next run on its own.
2. The model **fixes its own work** in the same conversation (`--resume`), it doesn't start from scratch.
3. Each file keeps its **provenance** (model, prompt version, date): if a batch has a flaw, we know which ones to redo.
