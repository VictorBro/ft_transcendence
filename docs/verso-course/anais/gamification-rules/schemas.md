# The gamification schemas (`@ft/shared`)

> File: [packages/shared/src/schemas/gamification.ts](../../../../packages/shared/src/schemas/gamification.ts).
> Tests: [gamification.test.ts](../../../../packages/shared/src/schemas/gamification.test.ts).
> Back to the part: [README.md](README.md).

## 1. What they are for

The API sends gamification data to the web app as JSON. A **Zod schema** says what that JSON must
look like: which fields, which types, which values are allowed. The same schema is used on both
sides:

- the **API** parses its own answer before sending it: `today()` ends with `TodaySchema.parse(...)`
  and `achievements()` with `AchievementListSchema.parse(...)` (in
  [lessons.service.ts](../../../../apps/api/src/lessons/lessons.service.ts)). A bug in the API then
  gives an error, not a strange page;
- the **web app** parses the achievements list again when it receives it
  ([lib/gamification/achievements.ts](../../../../apps/web/lib/gamification/achievements.ts));
- the **Swagger docs** of the routes come from them too (`TodayDto`, `AchievementListDto` in
  [lessons.dto.ts](../../../../apps/api/src/lessons/lessons.dto.ts), with `createZodDto`);
- the **TypeScript types** come from the schemas (`z.infer`), so the API code and the page code
  agree on the shape at compile time.

A schema checks more than types. With `.refine()` it can check a rule between two fields, for
example "the XP total sits inside its rank". These rules catch a bug in the API before the user
sees a progress bar that starts after its end.

| Word | Simple explanation |
| --- | --- |
| **`z.object({...})`** | An object with these fields. Extra fields are dropped by default. |
| **`z.enum([...])`** | One of these strings exactly. |
| **`.refine(check, { message, path })`** | An extra rule. If `check` returns false, parsing fails, and the error is attached to `path`. |
| **`z.infer<typeof S>`** | The TypeScript type that schema `S` describes. |
| **`z.iso.date()`** | A string in the form `YYYY-MM-DD` that is a real date (`2026-02-30` is refused). |
| **`safeParse`** | Like `parse`, but returns `{ success, data or error }` instead of throwing. Used in tests. |

## 2. The schemas, one by one

### 2.1 `XpSchema`: the XP and its rank

```ts
export const XpSchema = z
  .object({
    total: countSchema,                     // an integer >= 0
    rank: z.number().int().positive(),      // the first rank is 1, never 0
    rankStart: countSchema,                 // where the bar starts
    nextRankAt: z.number().int().positive(),// where the bar ends
  })
  .refine((xp) => xp.rankStart <= xp.total && xp.total < xp.nextRankAt, {
    message: 'total must sit inside its rank',
    path: ['total'],
  });
```

The API builds it with `{ total: course.xp, ...rankOf(course.xp) }` (in `lessons.service.ts`,
`today()`). `rankOf` gives the rank and the bounds, the course row gives the total. The `refine`
holds the two together: if one day someone changes `rankOf` and forgets the other half, the bar
would start past its end, and the schema refuses it.

`XpSchema` is used inside `Today` (in [lesson.ts](../../../../packages/shared/src/schemas/lesson.ts)),
the answer of `GET /api/courses/:lang/today`.

### 2.2 `ChallengeSchema`: today's challenge

```ts
export const ChallengeSchema = z.object({
  code: ChallengeCodeSchema, // one of the 6 CHALLENGES
  done: z.boolean(),
});
```

Only a code and a flag. The **text** ("Finish a grammar lesson") is not in the API answer: the web
app translates the code with its `Gamification` messages in English, French or German. The API
stays the same for every language.

### 2.3 `AchievementSchema`: one achievement on the achievements page

```ts
export const AchievementSchema = z
  .object({
    code: AchievementCodeSchema,
    day: z.iso.date().nullable(),          // the course day it was earned, or null
    current: countSchema,                  // the bar
    target: countSchema,
    level: AchievementLevelSchema.nullable(), // only for levelA1 ... levelC2
  })
  .refine((a) => a.current <= a.target, { message: 'current must not exceed target', path: ['current'] })
  .refine((a) => LEVEL_CODES.has(a.code) === (a.level !== null), {
    message: 'level is set on a level code and null on every other',
    path: ['level'],
  });
```

Two rules:

1. **`current <= target`**: a bar never overfills. `progress()` caps it already. This rule checks
   that it really does.
2. **`level` is set if and only if the code is a level code.** A level achievement needs its
   numbers ("8 of 12 lessons passed") to label its bar, and the page chooses how to draw a card
   from this. `LEVEL_CODES` is built from `ACHIEVEMENTS` (the codes that have a `level` field), not
   from a hand-written list, so it cannot drift.

`AchievementLevelSchema` is `levelProgress()` from [roadmap-rules](../roadmap-rules/README.md)
without its `complete` field: `total`, `attempted`, `passed`, `needed`.

### 2.4 `AchievementListSchema`: the whole page

```ts
export const AchievementListSchema = z.object({
  items: z.array(AchievementSchema).length(ACHIEVEMENTS.length),
});
```

The answer of `GET /api/courses/:lang/achievements`: always **all 16**, earned or not, in the
order of `ACHIEVEMENTS`. `.length(16)` makes sure the API never forgets one. The page then shows
them in four groups.

### 2.5 The types made from `ACHIEVEMENTS`

```ts
export type AchievementDefinition = (typeof ACHIEVEMENTS)[number];
export type AchievementCode = AchievementDefinition['code'];   // 'firstLesson' | 'passed10' | ... 16 codes
export type AchievementStat = Extract<AchievementDefinition, { stat: string }>['stat'];
                                                                 // 'finished' | 'passed' | 'bestStreak' | 'challengesDone'
```

With `as const`, TypeScript knows every value of the list. These types are then **read from the
data**: add an achievement to the list, and its code becomes a valid `AchievementCode`
everywhere, with nothing else to update.

```ts
const ACHIEVEMENT_CODES = ACHIEVEMENTS.map((a) => a.code) as [AchievementCode, ...AchievementCode[]];
export const AchievementCodeSchema = z.enum(ACHIEVEMENT_CODES);
```

`z.enum` wants a tuple with at least one value. `.map()` returns a plain array type, so the cast
gives the tuple type back. It is safe, because the list is written right above.

## 3. Diagram: what checks what

```mermaid
flowchart TD
  A["GET /api/courses/:lang/today"] --> T["TodaySchema (lesson.ts)"]
  T --> X["xp: XpSchema<br/>rankStart <= total < nextRankAt"]
  T --> C["challenge: ChallengeSchema<br/>code in CHALLENGES"]
  T --> E["earnedToday: AchievementCode[]"]
  B["GET /api/courses/:lang/achievements"] --> L["AchievementListSchema<br/>exactly 16 items"]
  L --> I["each item: AchievementSchema"]
  I --> R1{"current <= target?"}
  I --> R2{"level set exactly on level codes?"}
  R1 -->|"no"| F["parse fails in the API: an error, not a broken bar on the page"]
  R2 -->|"no"| F
```

## 4. The tests

[gamification.test.ts](../../../../packages/shared/src/schemas/gamification.test.ts), the
schema half:

| Test | Proves |
| --- | --- |
| the earned day is spelled the way `CourseDaySchema` does | `2026-10-17` is accepted; `17/10/2026`, a full timestamp, `2026-02-30` and `''` are refused, exactly like the course day elsewhere |
| a rank in progress is accepted | a good `Xp` passes |
| a total below its rank, or that reached the next rank, is refused | the `refine` of `XpSchema` |
| rank 0 is refused | the first rank is 1 |
| an unearned achievement (day and level null), a level achievement with its level | the two good shapes |
| an unknown code, a level on a counter code, a level code without its level | the second `refine` and the enum |
| a bar past its end | the first `refine` |
| all sixteen, never fewer | `.length(ACHIEVEMENTS.length)` |

```sh
pnpm --filter @ft/shared exec vitest run src/schemas/gamification.test.ts
```

## 5. Questions about the schemas

**Q: Why check the data with Zod when TypeScript already has types?**

A: TypeScript types disappear when the code runs. Data built from database rows, or JSON coming
over the network, can be anything. Zod checks it at runtime, and gives the TypeScript type too.

**Q: Why does the API send codes and not sentences?**

A: The site is in three languages. The web app translates a code with its messages files. The API
answer is the same for everyone, and a new language needs no API change.

**Q: What does `.refine` add over the field types?**

A: A rule between two fields. "`total` is a number" is a type. "`total` is between `rankStart` and
`nextRankAt`" needs two fields at once, so it is a `refine`.

**Q: Why always send all 16 achievements?**

A: The page shows the locked ones too, with their bar. Sending all 16 in a fixed order keeps the
page simple, and `.length(16)` catches an API that forgets one.
