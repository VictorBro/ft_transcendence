# Onboarding migration: courses and the question bank

> PR: **#29**, "feat: onboarding db migration with eval". It is a squash of **my commit**
> (`9c17019`) and of commits by **Victor** (CI checks, docs, PR title script, renames) and
> **Endrit** (#32 merged into it: the question bank adapted to the content files).
> This page covers my commit only.

## 1. What it is for

Before #29, the database knew users, sessions and two-factor keys, but not **what a user studies**.
My migration added the first tables of the learning part:

| Table | What one row is |
| --- | --- |
| `UserLevel` | **A course**: one language for one user, with its CEFR level (or none yet) and its daily goal. |
| `QuestionBank` | One placement question: language, level, category, the question, its options, the answer, a time limit. |
| `UserSeenQuestion` | "This user has already seen this question", so the placement exam does not ask it again. |

And three enums: `Language` (`en`, `fr`, `de`), `Level` (`A1` to `C2`), `QuestionCategory`
(`vocabulary`, `grammar`, `reading`).

`UserLevel` is still the centre of the app today. Others added columns to it later: the streak
(Luca, #141), the XP and the challenge (me, #180).

I also changed one line in `auth.controller.ts`: the signup limit went from **10 to 30 requests per
minute per IP**.

### Technical words

| Word | Simple explanation |
| --- | --- |
| **Migration** | A SQL file that changes the structure of the database. Prisma applies them in order, once each. |
| **`schema.prisma`** | The description of the tables for Prisma. A migration is generated from it. |
| **Enum** | A type with a fixed list of values. PostgreSQL refuses any other value. |
| **Foreign key** | A column that points to a row of another table. `ON DELETE CASCADE`: delete the user, and their rows go too. |
| **Unique index** | Two rows cannot have the same values in these columns. |
| **Index** | Makes searches on these columns fast. |
| **Throttle** | A limit on the number of requests in a time window. |

## 2. The files

| File | Role | Author |
| --- | --- | --- |
| [migrations/20260913181513_add_user_levels_and_question_bank/migration.sql](../../../../apps/api/prisma/migrations/20260913181513_add_user_levels_and_question_bank/migration.sql) | The 3 tables, the enums, the indexes, the foreign keys. | me (`9c17019`); **Endrit** (#32) changed `QuestionBank`: added `sourceId` and `topic` (with the `Topic` enum), removed my `generated` column. The file was generated again under this name when the branch was finished. |
| [migrations/20260913184446_question_bank_source_id_unique/migration.sql](../../../../apps/api/prisma/migrations/20260913184446_question_bank_source_id_unique/migration.sql) | `sourceId` unique. | **Endrit** (#32), not mine |
| [apps/api/prisma/schema.prisma](../../../../apps/api/prisma/schema.prisma) | The same models (`UserLevel`, `QuestionBank`, `UserSeenQuestion`) and enums. | me for these models first; many people since |
| [apps/api/src/auth/auth.controller.ts](../../../../apps/api/src/auth/auth.controller.ts) | `@ThrottleByIp(30)` on signup. The controller is Luca's and others'. | me for that line |

**Not mine in #29** (same squash): `scripts/check-prisma-drift.sh`, `scripts/check-prisma-format.sh`
(Victor, `83bc7ab`), `scripts/pr-title.sh`, the `Makefile` and `CONTRIBUTING.md` changes, the
hygiene workflow, the docs (`ITEM_BANK.md`, `PRODUCT_ARCHITECTURE.md`), and the shared item schema
changes (Victor, Endrit).

To check: `git show --stat 9c17019` (my commit: 3 files), and
`git log --all --format='%h %an %s' -- apps/api/prisma/migrations/20260913181513_add_user_levels_and_question_bank`.

### Diagram of the tables

```mermaid
erDiagram
  User ||--o{ UserLevel : "studies"
  User ||--o{ UserSeenQuestion : "has seen"
  QuestionBank ||--o{ UserSeenQuestion : "seen by"
  UserLevel {
    uuid id
    uuid userId
    Language lang
    Level level "null before placement"
    int dailyGoal
  }
  QuestionBank {
    uuid id
    Language lang
    Level level
    QuestionCategory category
    text question
    text_array options
    text answer
    int timeLimitS
  }
  UserSeenQuestion {
    uuid id
    uuid userId
    uuid questionId
  }
```

## 3. The code, piece by piece

### 3.1 `UserLevel`: one course

```sql
CREATE TABLE "UserLevel" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "lang" "Language" NOT NULL,
    "level" "Level",                 -- no NOT NULL: empty until placement
    "dailyGoal" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "UserLevel_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "UserLevel_userId_lang_key" ON "UserLevel"("userId", "lang");
ALTER TABLE "UserLevel" ADD CONSTRAINT "UserLevel_userId_fkey" FOREIGN KEY ("userId")
  REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
```

- **`level` can be `NULL`**: a course exists from the onboarding, before the placement exam gives a
  level.
- **Unique `(userId, lang)`**: one course per language per user. The courses API turns a duplicate
  into `409` (see [courses-api](../courses-api/README.md)).
- **`ON DELETE CASCADE`**: deleting a user deletes their courses, and, through later foreign keys,
  their results, attempts and achievements.
- The name `UserLevel` stayed, even though a row is a whole course. The code calls it "course".

### 3.2 `QuestionBank` and `UserSeenQuestion`

```sql
CREATE INDEX "QuestionBank_lang_level_category_idx" ON "QuestionBank"("lang", "level", "category");
CREATE UNIQUE INDEX "UserSeenQuestion_userId_questionId_key" ON "UserSeenQuestion"("userId", "questionId");
```

- The placement exam draws questions **by language, level and category**. The index makes that
  search fast.
- `UserSeenQuestion` remembers which questions a user has seen. The unique index stores each pair
  once.
- Both foreign keys of `UserSeenQuestion` cascade: delete a user or a question, and the "seen" rows
  go.

My `QuestionBank` had a `generated` column. Endrit (#32) replaced it with what the content files
needed: `sourceId` (unique, so a seed cannot insert the same file twice) and `topic`.

### 3.3 The enums

```sql
CREATE TYPE "Language" AS ENUM ('en', 'fr', 'de');
CREATE TYPE "Level" AS ENUM ('A1', 'A2', 'B1', 'B2', 'C1', 'C2');
CREATE TYPE "QuestionCategory" AS ENUM ('vocabulary', 'grammar', 'reading');
```

The database itself refuses `'es'` or `'D1'`. The same lists exist in `@ft/shared` for the API and
the web app.

### 3.4 The signup throttle

```ts
// Thirty per minute per IP. Signup writes a row and runs argon2, so it is
// both the most expensive unauthenticated endpoint and the one worth flooding.
@ThrottleByIp(30)
```

Before: 10. Signup is expensive (argon2 hashing), so it keeps a limit. **Why 30 exactly: to check.**
The commit message does not say, and no test or doc of #29 explains it. Be ready to give your own
reason at the defence.

## 4. Diagrams

### 4.1 Sequence: from signup to a course

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant API as API
  participant DB as PostgreSQL
  B->>API: POST signup (throttle 30/min/IP)
  API->>DB: INSERT User
  B->>API: POST /api/courses { lang, dailyGoal }
  API->>DB: INSERT UserLevel (level NULL)
  B->>API: placement exam
  API->>DB: SELECT QuestionBank by lang, level, category
  API->>DB: INSERT UserSeenQuestion
  API->>DB: UPDATE UserLevel SET level = 'A2'
```

### 4.2 Decision: what happens on delete?

```mermaid
flowchart TD
  A["DELETE User"] --> B["UserLevel rows deleted (cascade)"]
  A --> C["UserSeenQuestion rows deleted (cascade)"]
  B --> D["later tables: LessonResult, LessonAttempt, UserAchievement (cascade)"]
  Q["DELETE QuestionBank row"] --> C2["its UserSeenQuestion rows deleted"]
```

## 5. A concrete example

1. Alice signs up. The 31st signup from her IP in the same minute would get `429`.
2. She picks French, 30 minutes: one `UserLevel` row `{ lang: 'fr', level: NULL, dailyGoal: 30 }`.
3. She tries to add French again: the unique index `(userId, lang)` refuses the second row.
4. The placement exam reads questions `WHERE lang = 'fr' AND level = ... AND category = ...` (the
   index), and stores each seen question in `UserSeenQuestion`.
5. The exam ends at A2: `level` becomes `'A2'`.
6. If her `User` row is deleted (I found no API route that deletes an account: to check),
   her `UserLevel` and `UserSeenQuestion` rows are deleted by the cascades.

## 6. The tests

My commit had no test of its own. The structure is checked by:

| Check | What it proves | Author |
| --- | --- | --- |
| `scripts/check-prisma-drift.sh` (in `make ci` and the `hygiene` workflow) | Replaying every migration gives exactly `schema.prisma`. | Victor |
| `scripts/check-prisma-format.sh` | `schema.prisma` is formatted. | Victor |
| [courses.e2e-spec.ts](../../../../apps/api/test/courses.e2e-spec.ts) | The unique course per language (409), no course without a user. | me (#60) |

```sh
make ci     # runs both Prisma checks, then the tests
```

## 7. Concepts I must be able to explain

- **Migrations**: why the database structure is versioned in files, applied in order.
- **Nullable column** for "not decided yet" (`level`).
- **Unique constraints** as the real guard against duplicates.
- **Foreign keys and `ON DELETE CASCADE`**: deleting a user cleans everything.
- **Indexes**: what they speed up.
- **Enums in the database** vs in the code.
- **Rate limiting**: why signup is throttled.

## 8. Possible questions at the defence

**Q: Why is `level` nullable?**

A: The course is created at onboarding, before the placement exam. Until the exam (or the learner)
picks a level, there is none. `NULL` says "not decided", which is different from A1.

**Q: How do you stop two courses in the same language?**

A: A unique index on `(userId, lang)`. PostgreSQL refuses the second row, even if two requests arrive
at the same time.

**Q: What happens to a user's data when the user row is deleted?**

A: Every table of the learning part points to the user (directly or through `UserLevel`) with
`ON DELETE CASCADE`. One `DELETE` of the user removes it all.

**Q: Why the index on `(lang, level, category)`?**

A: The placement exam draws questions with exactly these three filters. Without the index, PostgreSQL
would read the whole table.

**Q: Why `UserSeenQuestion`?**

A: So a learner does not see the same question twice across exams. The unique index stores each
pair once.

**Q: Why did you raise the signup limit from 10 to 30?**

A: Signup stays limited because it runs argon2 and writes a row. The reason for 30 is not written in
the commit: **to check**, and to answer in your own words.

**Q: Are the Prisma drift and format scripts yours?**

A: No. They came in the same PR, but Victor wrote them (`83bc7ab`). My part of #29 is the migration
and the throttle line.

**Q: Why is the table called `UserLevel` and not `Course`?**

A: It started as "a user's level in a language". It became a whole course (goal, streak, XP), but
renaming a table touches every query and every migration after it. The code calls it a course.
