# Module: the database seed (`apps/api/prisma/seed.ts`)

> Main file: [apps/api/prisma/seed.ts](../../../../apps/api/prisma/seed.ts).
> Tests: [apps/api/test/seed.e2e-spec.ts](../../../../apps/api/test/seed.e2e-spec.ts).
> Schema: [apps/api/prisma/schema.prisma](../../../../apps/api/prisma/schema.prisma).
> Related guides: [docs/content/item-bank.md](../../../content/item-bank.md) (writing questions), [docs/content/lessons.md](../../../content/lessons.md) (writing lessons).

---

## 1. What the seed is for, in simple words

A **seed** is what you plant to grow something. Seeding a database means **filling it with the starting data** the application needs to work.

In our project, two things are written by humans, **in JSON files** in the [`content/`](../../../../content/) folder, and not in the database:

- the **placement test questions** (`content/items/*.json`, 270 questions) → `QuestionBank` table;
- the **lessons** (`content/outlines/*.json` + `content/briefs/*.json` + `content/lessons/*.json`) → `Lesson` table.

The `seed.ts` script reads these files, **checks** them, then **copies** them into PostgreSQL. On top of that, when `DEMO_PASSWORD` is set, it creates **demo learners** (#143).

### The analogy: the library and the official catalogue

- The `content/` files are the **official catalogue**, stored in Git, reviewed in PRs.
- The database is the **library** itself.
- The seed is the **librarian** who, every morning, compares the shelves with the catalogue:
  - a book in the catalogue missing from the shelves → they **add** it;
  - a book that is there but has a new edition → they **update** it (same place, same shelf mark);
  - a book already up to date → they touch nothing.
- The book's **shelf mark** is the stable identifier: `sourceId` (e.g. `fr-gram-0001`) for a question, `id` (e.g. `fr-greetings-and-goodbyes`) for a lesson.
- If the catalogue contains **two books with the same shelf mark**, the librarian **refuses to start**: they shelve nothing at all, and they say which two files contradict each other.
- They shelve everything **in one go** (transaction): never a half-sorted library.

The librarian can come by **as many times as you like**: the result is the same. This is **idempotence** (see §7.1).

---

## 2. Who wrote what (`git log` history)

| PR | Author (git) | What was done |
|---|---|---|
| #58 | EA | Created `seed.ts`: `seedQuestionBank`, `findItemsDir` (ancestor of `findContentDir`), detection of duplicate `sourceId`s **before** the transaction, `upsert` on `sourceId`, `$transaction`. Created `seed.e2e-spec.ts`. In the same PR, a commit by VictorBro adds `make db-ready` (seed on every start), the count returned by `seedQuestionBank`, the error message that lists both paths, and the tests "with every column mapped" and "loads all 270 authored items". |
| #123 | luca-mattei | `Lesson` and `LessonResult` tables (`add_lessons` migration), first version of `seedLessons` (from "drafts"), `findItemsDir` generalised into `findContentDir(kind)`. |
| #140 | EA | Lessons are seeded **from the outlines** (`content/outlines/<lang>-<level>.json`): `LessonOutlineFileSchema`, `workingTitle` → `title`, `intent` → `summary`, `brief: {}`. |
| #142 | EA | `add_lesson_content` migration (`content JSONB` column). The seed reads `briefs/` and `lessons/`, validates each lesson with `lessons.validateLesson`, rejects "orphan" files. |
| #143 | EA | Demo learners, only if `NODE_ENV=development` **and** `DEMO_PASSWORD` is set (`demoSkipReason`, `demoPassword`). Since then: `DEMO_PASSWORD` alone decides, servers included. |
| #171 | bastian-schnitzler | `ready` column (`add_lesson_ready` migration) updated by the seed on every run. |
| #190 | ninisse | When a lesson's brief or content changes, the seed deletes the **unfinished attempts** on that lesson, in the same transaction. |

---

## 3. The files and their role

| File | Role |
|---|---|
| [prisma/seed.ts](../../../../apps/api/prisma/seed.ts) | The script. Exports `findContentDir`, `seedQuestionBank`, `seedLessons`, `demoSkipReason`, `demoPassword`. Only runs if it is the entry point (`require.main === module`). |
| [prisma/schema.prisma](../../../../apps/api/prisma/schema.prisma) | The `QuestionBank` (with `sourceId @unique`) and `Lesson` (with `content Json?` and `ready`) models. |
| [migrations/20260913184446_question_bank_source_id_unique](../../../../apps/api/prisma/migrations/20260913184446_question_bank_source_id_unique/migration.sql) | `CREATE UNIQUE INDEX "QuestionBank_sourceId_key"`: makes `upsert where: { sourceId }` possible. |
| [migrations/20261007134739_add_lessons](../../../../apps/api/prisma/migrations/20261007134739_add_lessons/migration.sql) | Creates `Lesson`, `LessonResult`, the `LessonKind` and `Theme` enums. |
| [migrations/20261024122424_add_lesson_content](../../../../apps/api/prisma/migrations/20261024122424_add_lesson_content/migration.sql) | `ALTER TABLE "Lesson" ADD COLUMN     "content" JSONB;` (nullable). |
| [migrations/20261028175100_add_lesson_ready](../../../../apps/api/prisma/migrations/20261028175100_add_lesson_ready/migration.sql) | `ready BOOLEAN NOT NULL DEFAULT false`. |
| [packages/shared/src/schemas/item.ts](../../../../packages/shared/src/schemas/item.ts) | `ItemFileSchema`: validates a question file (`sourceId` format, 4 options, answer among the options, `readText` only for reading…). |
| [packages/shared/src/schemas/lesson.ts](../../../../packages/shared/src/schemas/lesson.ts) | `LessonOutlineFileSchema`: validates an outline file. |
| [packages/shared/src/lessons/validateLesson.ts](../../../../packages/shared/src/lessons/validateLesson.ts) | `validateLesson(brief, content, context)`: validates a written lesson. |
| [src/prisma/prisma.service.ts](../../../../apps/api/src/prisma/prisma.service.ts) | The Prisma client. The seed uses it outside Nest. Checks `DATABASE_URL`. |
| [src/demo/demo.ts](../../../../apps/api/src/demo/demo.ts) | `seedDemo`: the demo learners, imported **only** when `DEMO_PASSWORD` is set. |
| [test/seed.e2e-spec.ts](../../../../apps/api/test/seed.e2e-spec.ts) | Tests on a **real** Postgres database. |
| [test/fixtures/seed-valid, seed-invalid, seed-duplicate](../../../../apps/api/test/fixtures/) | Small folders of fake files for the tests. |

---

## 4. How the seed is run

```mermaid
flowchart TD
  Dev["make dev / make run / make reset-db"] --> Ready["make db-ready"]
  Ready --> Mig["make migrate : prisma migrate deploy"]
  Ready --> Seed["make seed"]
  Seed --> Tool["docker run of the tooling image (apps/api/Dockerfile, target build)"]
  Tool --> Script["pnpm --filter @ft/api run db:seed"]
  Deploy["Prod: docker compose --profile migrate (compose.deploy.yml)"] --> Both["prisma migrate deploy then db:seed"]
  Both --> Script
  Local["By hand: pnpm --filter @ft/api db:seed"] --> Script
  Script --> Tsx["tsx prisma/seed.ts"]
```

- The npm script, in [apps/api/package.json](../../../../apps/api/package.json): `"db:seed": "tsx prisma/seed.ts"`. `tsx` runs TypeScript directly, without compiling first.
- In the [Makefile](../../../../Makefile), the `db-ready` target runs `migrate` **then** `seed`. The comment says: "Every path that brings a database up goes through here, so no environment ends up migrated but with an empty question bank. Both halves are idempotent."
- In production, the `migrate` service in [compose.deploy.yml](../../../../compose.deploy.yml) runs `prisma migrate deploy && ... db:seed` **on every deploy**. This is safe **because** the seed is idempotent ("Both upsert on the authored ids, so running the seed on every deploy is safe").
- The order matters: **migrate first**, seed afterwards. The seed needs the tables and columns (e.g. `content`, `ready`) to exist.

---

## 5. The full execution path (sequence diagram)

```mermaid
sequenceDiagram
  autonumber
  participant M as make seed / compose
  participant S as seed.ts (main)
  participant FS as content/ files
  participant Z as Zod schemas (@ft/shared)
  participant DB as PostgreSQL (Prisma)

  M->>S: tsx prisma/seed.ts
  S->>S: demoSkipReason(env) then demoPassword if needed
  Note over S: a bad DEMO_PASSWORD fails before any write
  S->>S: new PrismaService() (checks DATABASE_URL)
  S->>S: findContentDir('items')

  rect rgb(235, 245, 255)
  Note over S,DB: 1. seedQuestionBank
  loop each .json file in content/items
    S->>FS: readFile
    S->>Z: ItemFileSchema.safeParse
    alt invalid
      S-->>M: throw Invalid config in file.json, exit 1
    end
    S->>S: sourceId already seen? then throw Duplicate sourceId
    S->>S: prepares an upsert (not run yet)
  end
  S->>DB: $transaction([270 upserts])
  DB-->>S: ok (all or nothing)
  end

  rect rgb(235, 255, 240)
  Note over S,DB: 2. seedLessons(content/)
  S->>FS: outlines/*.json, briefs/, lessons/
  S->>Z: LessonOutlineFileSchema then validateLesson
  S->>S: rejects duplicate ids and orphan files
  S->>DB: lesson.findMany (current state)
  S->>S: rejects if a lesson in the database is gone from the files
  S->>S: keeps only new or changed rows
  S->>DB: $transaction(upserts + deleteMany of unfinished attempts)
  end

  alt DEMO_PASSWORD set
    S->>DB: seedDemo (dynamic import of src/demo/demo)
  else otherwise
    S->>S: log demo learners skipped
  end
  S->>DB: $disconnect
```

The steps are chained with `.then(...)`. An error in this chain goes to `.catch`: `console.error` then `process.exit(1)`. Except the failure of a demo learner: `seedDemo` logs it and moves on to the next one (`buildLearners`), so it never blocks a deploy. Errors from before the chain (`demoPassword`, `new PrismaService()` without `DATABASE_URL`, the first `findContentDir('items')`) are thrown immediately and also stop Node with code 1. Exit code 1 makes `make` or the deploy fail.

---

## 6. The decisions (flowcharts)

### 6.1 `seedQuestionBank`: read → check duplicates → transaction → upsert

```mermaid
flowchart TD
  A["seedQuestionBank(dir, prisma)"] --> B["readdir: keeps the .json files"]
  B --> C["Next file"]
  C --> D{"JSON.parse OK?"}
  D -->|"no"| E1["throw Invalid JSON in file"]
  D -->|"yes"| F{"ItemFileSchema.safeParse OK?"}
  F -->|"no"| E2["throw Invalid config in file: Zod reason"]
  F -->|"yes"| G["Next item in the file"]
  G --> H{"sourceId already in the seenSourceIds Map?"}
  H -->|"yes"| E3["throw Duplicate sourceId in fileA and fileB"]
  H -->|"no"| I["Map.set(sourceId, file name)"]
  I --> J["operations.push(prisma.questionBank.upsert(...))"]
  J --> K{"More items?"}
  K -->|"yes"| G
  K -->|"no"| L{"More files?"}
  L -->|"yes"| C
  L -->|"no"| M["await prisma.$transaction(operations)"]
  M --> N{"Does a query fail?"}
  N -->|"yes"| O["ROLLBACK: nothing is written"]
  N -->|"no"| P["COMMIT: return operations.length"]
```

Key point: `prisma.questionBank.upsert(...)` **without `await`** does not run the query. Prisma returns a "pending" query. We put them in an array, and `$transaction` is what runs them all. So **all the checks (JSON, Zod, duplicates) happen before the first write**.

### 6.2 `seedLessons`: outlines + files → rows → diff → transaction

```mermaid
flowchart TD
  A["seedLessons(contentDir, prisma)"] --> B["Reads outlines/*.json"]
  B --> C{"LessonOutlineFileSchema OK?"}
  C -->|"no"| X1["throw Invalid outline file"]
  C -->|"yes"| D{"id already seen in another file?"}
  D -->|"yes"| X2["throw Duplicate lesson id"]
  D -->|"no"| E["Default row: title = workingTitle, summary = intent, empty brief, content null, ready false, position = index + 1"]
  E --> F["Lists briefs/ and lessons/"]
  F --> G{"A file with no outline entry, or a content with no brief?"}
  G -->|"yes"| X3["throw Lesson files that no outline entry plans"]
  G -->|"no"| H["For each brief: validateLesson(brief, content, context)"]
  H --> I{"valid?"}
  I -->|"no"| X4["throw Invalid lesson id with the list of problems"]
  I -->|"yes"| J["Row: title, summary, brief, content from the files, ready true"]
  J --> K["lesson.findMany: current state in the database"]
  K --> L{"A lesson in the database missing from the files (except lang-test- ids)?"}
  L -->|"yes"| X5["throw A shipped lesson is edited or moved, never deleted"]
  L -->|"no"| M["writes = new or different rows (isDeepStrictEqual)"]
  M --> N["edited = rows whose brief or content changed"]
  N --> O["$transaction: upsert of each write + deleteMany of the unfinished LessonAttempts of the edited ones"]
  O --> P["return writes.length (0 on the 2nd run)"]
```

---

## 7. The concepts to be able to explain

### 7.1 Idempotence

**Idempotent**: running the operation once or 10 times gives **the same final state**.

How the seed achieves it:

- **`upsert`** = "update or insert". We look up the row by a unique key:
  - it exists → `update` with the values from the files;
  - it does not exist → `create`.
- The key is a **stable identifier written by a human**: `sourceId` for questions, `id` for lessons. Never the UUID `id` generated by the database (it changes on every `create`).
- So running the seed again does **not** create duplicates, and a question **keeps its `id`**. This is crucial: `UserSeenQuestion` points to `QuestionBank.id`. If the id changed, the learners' "already seen" history would be lost.

The tests prove it: *"running it twice leaves the same row count and id (idempotent upsert)"* and *"re-seeding after editing the JSON updates the row and keeps its id"*.

A small difference between the two functions:

| | `seedQuestionBank` | `seedLessons` |
|---|---|---|
| What does a 2nd run do? | Redoes the 270 `upsert`s (same values) | **Writes nothing**: compares first, only writes what changed |
| Return value | always the number of items (270) | the number of rows **written** (0 on the 2nd run) |
| `updatedAt` | bumped by Prisma on every `update` | unchanged if nothing changed (test *"writes nothing on a second run"*) |

### 7.2 Prisma transaction

A **transaction** = a group of SQL queries run as **all or nothing**. If a single one fails, the database goes back to its previous state (**rollback**). Otherwise everything is committed together (**commit**).

```ts
await prisma.$transaction(operations); // operations = array of Prisma queries
```

This is the "array" form of `$transaction`: Prisma opens a transaction, runs the queries in order, and commits at the end.

Why it matters here: without a transaction, an error at question 150 would leave 149 questions updated and 120 old ones. A **half-seeded** database, hard to make sense of.

For lessons, the transaction also groups the `upsert`s **and** the deletion of unfinished attempts: you cannot end up with a modified lesson and an attempt that points into the old content.

### 7.3 Why reject duplicate `sourceId`s **before** the transaction

You might think the unique index `QuestionBank_sourceId_key` is enough. **It isn't**:

- with `upsert`, two items with the same `sourceId` do **not** cause an SQL error;
- the 1st does a `create`, the 2nd does an `update` **on top of it**;
- result: one question **silently overwrites** the other, and the seed says "OK".

Hence the `Map seenSourceIds` (sourceId → file name): the 2nd time the same `sourceId` shows up, we throw an error that **names both files**. Real example from the test (`seed-duplicate` folder):

```text
Duplicate sourceId "en-gram-9002" in en-grammar-a.json and en-grammar-b.json
```

And since all of this happens **during preparation**, before `$transaction`, **nothing** is written. The test checks that the `en-gram-9002` row does not exist after the failure.

Note: `ItemFileSchema` already rejects duplicates **within a single file**. The seed's `Map` catches duplicates **across two files**, which the schema of a single file cannot see.

Same idea for lessons: `Duplicate lesson id "..." in fileA and fileB`.

### 7.4 `findContentDir`: finding `content/` wherever you run from

```ts
export function findContentDir(kind: 'items' | 'lessons' | 'outlines'): string
```

The script can be run from the repo **root** or from **`apps/api`** (that is the case with `pnpm --filter @ft/api`, which moves into `apps/api`). The function tries:

1. `<current folder>/content/<kind>`;
2. `<current folder>/../../content/<kind>`;
3. otherwise: an error that gives the **two paths tried** and says where to run from.

`seedLessons` receives `dirname(findContentDir('outlines'))`, that is the `content/` folder itself, because it reads three subfolders (`outlines`, `briefs`, `lessons`).

### 7.5 Validate before writing (Zod)

Every file goes through a **Zod schema** from `@ft/shared` before it is used. The **same** schema is used in CI and in the seed: an error is seen by whoever writes the content, not by whoever deploys. The error message **names the file** (test: *"fails loudly, naming the file and the reason"*).

### 7.6 `require.main === module`

```ts
if (require.main === module) { ... }
```

True only if `seed.ts` is **the file being run** (`tsx prisma/seed.ts`). False if another file **imports** it. The tests import `seedQuestionBank` and `seedLessons` without triggering the seed of the real database.

### 7.7 The `add_lesson_content` migration and `Prisma.DbNull`

```sql
-- AlterTable
ALTER TABLE "Lesson" ADD COLUMN     "content" JSONB;
```

- `JSONB`: JSON stored in binary by Postgres. A lesson has rich content (exercises, texts): a JSON column avoids dozens of tables.
- **Nullable** (no `NOT NULL`): a lesson **not written yet** has no content, and a **vocabulary** lesson never has a `lessons/<id>.json` file (its content is built from its brief). On the Prisma side: `content Json?`.
- To write a real SQL `NULL` into a `Json?` column, Prisma requires `Prisma.DbNull` (it tells SQL `NULL` apart from the JSON value `null`). The seed keeps `null` to **compare** with the database, and only turns it into `Prisma.DbNull` at write time. Otherwise every run would see a difference and rewrite everything.

### 7.8 The safety rules of `seedLessons`

- **No deletion**: a lesson in the database but missing from the files makes the seed **fail** ("A shipped lesson is edited or moved, never deleted"). So the learners' results (`LessonResult`, with `onDelete: Restrict`) cannot disappear.
- Exception: `<lang>-test-...` ids left behind by an interrupted test are ignored.
- **`position`** = rank in the outline file (1, 2, 3…). Reordering the file reorders the lessons **without changing their `id`**, so the results stay attached.
- **`ready`** is recomputed on every run, from the files alone: adding a lesson's files and reseeding makes it available; removing them makes it unavailable. No migration.

---

## 8. What actually happens: a step-by-step example

### 8.1 A question

Real excerpt from [content/items/fr-grammar.json](../../../../content/items/fr-grammar.json) (first item only):

```json
{
  "lang": "fr",
  "category": "grammar",
  "items": [
    {
      "sourceId": "fr-gram-0001",
      "level": "A1",
      "topic": "verbs_morphology",
      "question": "Je ___ étudiante à Lyon.",
      "options": ["suis", "es", "est", "être"],
      "answer": "suis",
      "timeLimitS": 30
    }
  ]
}
```

1. `readFile` then `JSON.parse`.
2. `ItemFileSchema.safeParse`: `sourceId` follows `fr-gram-XXXX`, it does start with the file's language and category, 4 different options, `"suis"` is among the options, no `readText` (it is not reading). OK.
3. `seenSourceIds` does not contain `fr-gram-0001` → we add it with the value `"fr-grammar.json"`.
4. We prepare:

   ```ts
   prisma.questionBank.upsert({
     where:  { sourceId: 'fr-gram-0001' },
     create: { sourceId: 'fr-gram-0001', lang: 'fr', category: 'grammar', level: 'A1',
               topic: 'verbs_morphology', readText: null, question: 'Je ___ étudiante à Lyon.',
               options: ['suis', 'es', 'est', 'être'], answer: 'suis', timeLimitS: 30 },
     update: { /* the same fields, without sourceId */ },
   })
   ```

   `lang` and `category` come from the **file**, the rest from the **item**. `readText ?? null`: missing → `NULL` in the database.
5. After the 9 files: `$transaction` of the 270 upserts.
   - **1st seed** (empty database): 270 `INSERT`s. Log: `seeded 270 questions from /.../content/items`.
   - **2nd seed**: 270 `UPDATE`s with the same values. Same `id`s, still 270 rows.
   - Someone fixes the sentence to `"Je ___ étudiante à Paris."` and reseeds: the `fr-gram-0001` row is updated, **same `id`**, and the `UserSeenQuestion` history stays valid.

### 8.2 A lesson

Real excerpt from [content/outlines/fr-a1.json](../../../../content/outlines/fr-a1.json) (first entry only):

```json
{
  "lang": "fr",
  "level": "A1",
  "entries": [
    {
      "id": "fr-greetings-and-goodbyes",
      "kind": "functions",
      "theme": "relations",
      "workingTitle": "Saluer et dire au revoir",
      "intent": "Saluer et prendre congé à tout moment de la journée avec bonjour, bonsoir, salut, au revoir, à bientôt, et demander « Ça va ? »."
    }
  ]
}
```

1. Default row: `id`, `lang: 'fr'`, `level: 'A1'`, `position: 1` (1st entry), `kind: 'functions'`, `theme: 'relations'`, `topic: null`, `title: "Saluer et dire au revoir"`, `summary: <intent>`, `brief: {}`, `content: null`, `ready: false`.
2. If `content/briefs/fr-greetings-and-goodbyes.json` exists (and `lessons/...json` for this kind): `validateLesson` checks them, then `title`, `summary`, `brief`, `content` come from the files and `ready: true`.
3. Comparison with the database: if the row is identical (`isDeepStrictEqual`, which ignores key order, since `jsonb` does not keep it), it is **not** written.
4. If the **brief** or the **content** changed: `upsert` of the lesson **and** `deleteMany` of that lesson's `LessonAttempt`s with `completedAt: null`, in the same transaction. Finished attempts and results stay.

---

## 9. The relevant Prisma schema

```mermaid
erDiagram
  QuestionBank ||--o{ UserSeenQuestion : "seen by"
  User ||--o{ UserSeenQuestion : "has seen"
  Lesson ||--o{ LessonResult : "results (Restrict)"
  Lesson ||--o{ LessonAttempt : "attempts"
  QuestionBank {
    uuid id PK
    string sourceId UK "null if generated by the LLM"
    Language lang
    Level level
    Topic topic
    QuestionCategory category
    string readText "null except reading"
    string question
    string_array options
    string answer
    int timeLimitS
  }
  Lesson {
    string id PK "e.g. fr-greetings-and-goodbyes"
    Language lang
    Level level
    int position
    LessonKind kind
    Topic topic "grammar only"
    Theme theme "other kinds"
    string title
    string summary
    json brief
    json content "nullable, add_lesson_content migration"
    boolean ready "add_lesson_ready migration"
  }
```

- `sourceId String? @unique`: **optional** because questions **generated by the LLM** don't have one (`null`). In Postgres, several `NULL`s do not violate a unique index: only the written `sourceId`s have to be unique. Link with the [../llm-question-generation/](../llm-question-generation/README.md) module: the seed **never** touches generated questions, since it works by `sourceId`.
- `Lesson.id` is a **text chosen by a human**, not a UUID: it is the `upsert` key.

---

## 10. The tests (`seed.e2e-spec.ts`)

These are **e2e** tests: they run on a **real** Postgres database. The file's comment explains why: the criteria of issue #43 are about **what is left in `QuestionBank` after two runs**, which a fake Prisma client cannot show. To run: `pnpm --filter @ft/api test:e2e`. The file has 38 tests; here are the main ones.

| Test | What it proves |
|---|---|
| loads every item from the fixture directory, with every column mapped | Each field lands in the right column (not just the right number of rows). |
| running it twice leaves the same row count and id (idempotent upsert) | Idempotence. |
| re-seeding after editing the JSON updates the row and keeps its id | `update` and not `create`; the `id` does not change. |
| fails loudly, naming the file and the reason, on a malformed item file | Clear message: file name + Zod reason. |
| fails before writing when two files share a sourceId | Duplicate detected, both files named, **nothing** written. |
| loads all 270 authored items from the real content directory | The real files pass; covers `findContentDir`. |
| writes nothing on a second run, so updatedAt stays the same | Lessons: nothing is rewritten without a change. |
| fails on an entry removed from the outlines, names it, and writes nothing | No silent deletion. |
| deletes the unfinished attempts on a lesson whose brief changes, and keeps the rest | The #190 rule. |
| makes a lesson not ready when its files are removed, and ready again when they are back | The `ready` flag. |
| demoSkipReason / demoPassword | Demos as soon as `DEMO_PASSWORD` is set, whatever `NODE_ENV` is (a server too), with a valid password. |

---

## 11. Possible questions at the oral defence

**Q: What is the seed?**

A: A script that fills the database with the starting data written in `content/`: the 270 placement questions and the lessons. It validates them, then copies them into Postgres.

**Q: Why are the questions in JSON files and not directly in the database?**

A: They are versioned in Git, reviewed in PRs, validated by CI. The database is rebuilt from the files. The files are the source of truth.

**Q: What does idempotent mean? How is your seed idempotent?**

A: Running it several times gives the same state. We do `upsert`s on a stable, hand-written key (`sourceId`, lesson `id`): the row is created the 1st time, updated after that.

**Q: Why does being idempotent matter?**

A: The seed runs on every `make dev`, `make run` and on every deploy. If it created duplicates, the database would grow with every deploy.

**Q: Why keep the same `id` on update?**

A: `UserSeenQuestion` points to `QuestionBank.id`. If the id changed, we would lose the learners' "already seen" history.

**Q: Why a transaction?**

A: All or nothing. If one write fails, none is kept: never a half-seeded database.

**Q: Isn't the unique index on `sourceId` enough for duplicates?**

A: No: with `upsert`, the 2nd item would just do an `update` on the 1st, with no error. One question would silently overwrite another. The `Map` detects the duplicate and names both files.

**Q: Why check before the transaction and not during it?**

A: To write nothing at all if there is a problem, and to give a clear message (both file names) instead of an SQL error.

**Q: How is the seed run?**

A: `pnpm --filter @ft/api db:seed` (= `tsx prisma/seed.ts`). Through `make seed` / `make db-ready` in dev, and through the `migrate` service of `compose.deploy.yml` in prod, **after** `prisma migrate deploy`.

**Q: Why does `findContentDir` try two paths?**

A: The script can be run from the root or from `apps/api`. It tries `content/` then `../../content/`, and otherwise gives an error that lists both paths.

**Q: What is the `add_lesson_content` migration for?**

A: It adds the `content JSONB` column, nullable, where the seed stores the content of a written lesson. Nullable because a lesson not written yet, or a vocabulary lesson, has none.

**Q: What happens if you remove a lesson from a file?**

A: The seed refuses and writes nothing: a shipped lesson is edited or moved, never deleted, otherwise we would lose the learners' results.

**Q: Does the seed touch the questions generated by the LLM?**

A: No. It works by `sourceId`, and generated questions have `sourceId = null`.

**Q: Why `require.main === module`?**

A: So that the seed only runs when you run the file. The tests import it without seeding the real database.

**Q: Are the demo learners created in production?**

A: Yes, on a server whose `.env` has `DEMO_PASSWORD`: `demoSkipReason` only looks at that password (no longer `NODE_ENV`), and the deploy's `migrate` service passes it to the seed. Without it, the seed skips that step.
