# Courses API: languages, levels and daily goals

> PR: **#60**, "feat(api): courses api for languages, levels and daily goals".
> Files: [apps/api/src/courses/](../../../../apps/api/src/courses/).
> Later changes by others are listed in section 2.

## 1. What it is for

A learner can study several languages. Each one is a **course**: one `UserLevel` row, with the
language, the CEFR level (or `null` before the placement test) and the daily goal. This part is the
API that creates and changes courses:

| Route | What it does | Answer |
| --- | --- | --- |
| `GET /api/courses` | The user's courses, oldest first, and the **active language** | `{ courses, activeLang }` |
| `POST /api/courses { lang, dailyGoal }` | Start a course. The level is `null`: only the placement test sets it. | 201, the course; 409 `course.alreadyStarted` |
| `PATCH /api/courses/:lang { dailyGoal }` | Change the daily goal, never the level | the course; 404 `course.notFound` |
| `PATCH /api/courses/:lang/level { level }` | Set the level: after the placement test, or when the learner picks one | the course; 404 `course.notFound` |

#60 also added `User.activeLang`: the language the user worked on last. The app opens on it.

### Technical words

| Word | Simple explanation |
| --- | --- |
| **Controller** (NestJS) | The class that maps URLs to methods (`@Get()`, `@Post()`, `@Patch(':lang')`). |
| **Service** (NestJS) | The class with the logic and the database calls. The controller calls it. |
| **DTO** | "Data Transfer Object": the shape of a request body. Here made from a Zod schema with `createZodDto`, so the same schema validates the body and documents it in Swagger. |
| **`@CurrentUser()`** | The team's decorator that gives the signed-in user (from the session). |
| **`LangParam`** | Endrit's pipe that checks the `:lang` of the URL. |
| **Prisma error codes** | `P2002`: a unique constraint refused the row. `P2025`: the row to update does not exist. |
| **Unique constraint** | `@@unique([userId, lang])`: one course per language per user, enforced by PostgreSQL. |

## 2. The files

| File | Role | Author |
| --- | --- | --- |
| [courses.controller.ts](../../../../apps/api/src/courses/courses.controller.ts) | The 4 routes, with Swagger. | me (#60, 65 of 73 lines); Victor (`ApiUnauthorizedResponse`), Endrit (`LangParam`, #128), Luca (`setGoal` call, #141) |
| [courses.service.ts](../../../../apps/api/src/courses/courses.service.ts) | `listCoursesUser`, `createCourse`, `setLevel`, `write`. | me (#60). **`setGoal` is now Luca's** (#141: transaction, lock, meet the goal), with my `award` call (#180, see [award-xp](../award-xp/README.md)). **Victor** (#181) added the `COURSE_UPDATED` socket events. |
| [courses.dto.ts](../../../../apps/api/src/courses/courses.dto.ts) | The 5 DTOs. | me (#60) |
| [courses.module.ts](../../../../apps/api/src/courses/courses.module.ts) | The Nest module. | me (#60) |
| [courses.service.spec.ts](../../../../apps/api/src/courses/courses.service.spec.ts) | Unit tests with a fake Prisma. | me (#60) for list/create; Luca (#141) and Victor (#181) for their parts; me (#180) for the XP |
| [test/courses.e2e-spec.ts](../../../../apps/api/test/courses.e2e-spec.ts) | e2e tests. | me (#60) |
| [packages/shared/src/schemas/course.ts](../../../../packages/shared/src/schemas/course.ts) | `CourseSchema`, `DAILY_GOALS`, `StartCourseSchema`, `SetLevelSchema` are **Luca's** (#59). I added `CoursesSchema` and `SetGoalSchema`. Endrit added the error codes (#126). | Luca (#59) + me (#60) |
| [migrations/20260917234934_add_active_lang](../../../../apps/api/prisma/migrations/20260917234934_add_active_lang/migration.sql) | `ALTER TABLE "User" ADD COLUMN "activeLang" "Language";` | me (#60) |

The `UserLevel` table itself comes from my earlier PR #29, see
[onboarding-migration](../onboarding-migration/README.md).

### File diagram

```mermaid
flowchart LR
  C["courses.controller.ts"] --> S["courses.service.ts"]
  C --> D["courses.dto.ts"]
  D --> SH["@ft/shared course.ts<br/>(Luca #59 + me)"]
  S --> P[("UserLevel, User.activeLang")]
  S --> G["goal.ts + gamification.ts<br/>(setGoal: Luca #141, me #180)"]
  S --> W["SocketsService<br/>(Victor #181)"]
```

## 3. The code, piece by piece

### 3.1 Listing: through the user

```ts
async listCoursesUser(userId: string) {
  const user = await this.prisma.user.findUnique({
    where: { id: userId },
    select: {
      activeLang: true,
      userLevels: { select: COURSE_SELECT, orderBy: { createdAt: 'asc' } },
    },
  });
  if (!user) throw new UnauthorizedException('auth.sessionRequired');
  return { courses: user.userLevels, activeLang: user.activeLang };
}
```

- The query starts **from the user**, and reads their `userLevels`. So another user's course is
  **unreachable by construction**: there is no `where userId = ?` to forget.
- `COURSE_SELECT = { lang, dailyGoal, level }`: only these 3 fields leave. No ids, no streak.
- A session whose user was deleted → 401.

### 3.2 Creating: the database says "already started"

```ts
async createCourse(userId: string, dto: StartCourseDto) {
  try {
    const course = await this.prisma.userLevel.create({
      data: { userId, lang: dto.lang, dailyGoal: dto.dailyGoal, level: null },
      select: COURSE_SELECT,
    });
    return CourseSchema.parse(course);
  } catch (error) {
    if (/* error.code === 'P2002' */) throw new ConflictException('course.alreadyStarted');
    throw error;
  }
}
```

- **No "read, then create".** Reading first and creating after would leave a gap: two requests at
  the same time could both see "no course" and both create. Instead, the unique constraint
  `(userId, lang)` refuses the second row, and Prisma throws `P2002`. It becomes **409**.
- Any other error is thrown again (500): a database failure must not look like a conflict.
- `level: null`: only the placement test sets a level.

### 3.3 Changing the level: `setLevel` and `write`

```ts
type CourseWrite = { dailyGoal: DailyGoal; level?: never } | { level: Level; dailyGoal?: never };

private async write(userId: string, lang: Language, data: CourseWrite) {
  try {
    const [course] = await this.prisma.$transaction([
      this.prisma.userLevel.update({ where: { userId_lang: { userId, lang } }, data, select: COURSE_SELECT }),
      this.prisma.user.update({ where: { id: userId }, data: { activeLang: lang } }),
    ]);
    return CourseSchema.parse(course);
  } catch (error) {
    if (/* error.code === 'P2025' */) throw new NotFoundException('course.notFound');
    throw error;
  }
}
```

- **`CourseWrite`**: the type allows the goal **or** the level, never both. `level?: never` means
  "this field must not be there". Changing the goal cannot change the level by mistake.
- **`update`, never `upsert`**: a goal or level change never creates a course. No course → Prisma
  `P2025` → **404**.
- **The active language moves** to the course just written, in the same transaction.

`setGoal` used `write` too in #60. Luca rewrote it in #141 (lock, meet the goal), so it now has its
own transaction.

### 3.4 Validation: the schemas

```ts
export const DAILY_GOALS = [10, 30, 60] as const;                   // Luca, #59
export const DailyGoalSchema = z.literal(DAILY_GOALS, 'course.invalidGoal');
export const SetGoalSchema = z.object({ dailyGoal: DailyGoalSchema }); // me, #60
```

`DAILY_GOALS` is a closed set: each value is a button in the UI. `45` is refused with
`course.invalidGoal`. The `:lang` of the URL is checked by `LangParam`.

## 4. Diagrams

### 4.1 Sequence: start a course

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser (onboarding)
  participant C as CoursesController
  participant S as CoursesService
  participant DB as PostgreSQL
  B->>C: POST /api/courses { lang: 'fr', dailyGoal: 30 }
  C->>C: validate body (StartCourseDto)
  C->>S: createCourse(user.id, body)
  S->>DB: INSERT UserLevel (level null)
  alt the pair (userId, lang) exists
    DB-->>S: P2002
    S-->>B: 409 course.alreadyStarted
  else
    DB-->>S: row
    S-->>B: 201 { lang, level: null, dailyGoal: 30 }
  end
```

### 4.2 Decision: what error?

```mermaid
flowchart TD
  A["request"] --> B{"body valid?"}
  B -->|"no"| E400["400 (course.invalidGoal, ...)"]
  B -->|"yes"| C{"route"}
  C -->|"POST"| D{"P2002?"}
  D -->|"yes"| E409["409 course.alreadyStarted"]
  D -->|"no"| OK["201"]
  C -->|"PATCH level"| F{"P2025?"}
  F -->|"yes"| E404["404 course.notFound"]
  F -->|"no"| OK2["200, activeLang moved"]
```

## 5. A concrete example

1. Alice signs up and picks French, 30 minutes: `POST /api/courses { lang: 'fr', dailyGoal: 30 }`
   → **201** `{ lang: 'fr', level: null, dailyGoal: 30 }`.
2. `GET /api/courses` → `{ courses: [{ fr, null, 30 }], activeLang: null }`. Nothing was written
   with `write` yet, so no active language.
3. The placement test ends at A2: `PATCH /api/courses/fr/level { level: 'A2' }` → `{ fr, A2, 30 }`,
   and `activeLang` becomes `fr`.
4. She tries `POST /api/courses { lang: 'fr', dailyGoal: 10 }` again → **409**. Her goal stays 30.
5. `PATCH /api/courses/de/level { level: 'B1' }` (no German course) → **404**. No course created.
6. `PATCH /api/courses/fr { dailyGoal: 45 }` → **400** `course.invalidGoal`.

## 6. The tests

| File | What it checks |
| --- | --- |
| [courses.e2e-spec.ts](../../../../apps/api/test/courses.e2e-spec.ts) | Start with no level; listed, no active language until something is written; goal change keeps the level, level change keeps the goal; active language moves; second course in the same language refused, and the goal kept; never creates a course from a goal or level change; goal outside the three refused; language not learnable refused; level the exam cannot produce refused; German to onboard while French is complete; anonymous refused; never lists another user's course. |
| [courses.service.spec.ts](../../../../apps/api/src/courses/courses.service.spec.ts) | List through the user; product names; 401 for a deleted user; create with no level; P2002 → conflict; another database error is not a conflict; and the `setGoal` tests (Luca's and mine). |

```sh
pnpm --filter @ft/api exec vitest run src/courses/courses.service.spec.ts
make ci     # includes test/courses.e2e-spec.ts (needs make stores-up)
```

## 7. Concepts I must be able to explain

- **Controller / service / DTO** in NestJS.
- **Let the database enforce uniqueness** (constraint + `P2002`) instead of "check, then insert".
- **`update` vs `upsert`**, and turning `P2025` into 404.
- **Union types with `never`** to forbid writing both fields.
- **Scoping by the user**: start the query from the user, so other users' data is unreachable.
- **Selecting only what leaves** (`COURSE_SELECT`).

## 8. Possible questions at the defence

**Q: How do you stop a user from starting French twice?**

A: The database has a unique constraint on `(userId, lang)`. The second insert fails with `P2002`, and
the service turns it into `409 course.alreadyStarted`. No "check first", which would leave a race.

**Q: Why not check first with `findUnique`, then create?**

A: Two requests at the same time could both read "no course", then both create. The constraint is
checked by PostgreSQL inside the insert, so only one can win.

**Q: Can a goal change create a course?**

A: No. It uses `update`, not `upsert`. Without a course, Prisma throws `P2025`, which becomes 404. An
e2e test checks it.

**Q: Why is the level `null` at the start?**

A: Only the placement test decides it (or the learner, if they skip it). `StartCourseSchema` has no
level field.

**Q: How do you make sure a user never sees another user's courses?**

A: The list starts from the user (`user.findUnique({ where: { id } })`, then `userLevels`), and every
write uses the pair `{ userId, lang }` with the session's user id. There is no route that takes a
course id.

**Q: What is `activeLang` for?**

A: The language the learner last worked on. The app opens on it. It moves in the same transaction as
the course write.

**Q: What does `level?: never` do?**

A: In `CourseWrite`, it forbids `level` when `dailyGoal` is given, and the other way round. A write
cannot change both by mistake.

**Q: What did others change in this part?**

A: Luca (#141) rewrote `setGoal` with a lock and the daily goal logic. I added the XP call to it
(#180). Victor (#181) added the socket event after each write. Endrit added `LangParam` and error
codes.
