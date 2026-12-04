# The database: Prisma, Postgres and Redis

> Defence row 3, the ORM module (Minor, 1 point). Covers the Prisma workflow, the tables and their
> relations, how races are stopped, what Redis holds, and `/api/health`.

## In one minute

- **Prisma 7 is our ORM.** One file, `schema.prisma`, describes the 12 tables. Prisma writes the SQL
  migrations from it and generates a typed TypeScript client.
- **Only the API touches the database**, through one `PrismaService`. It runs `SELECT 1` at start,
  so a wrong `DATABASE_URL` stops the API before it listens.
- **Schema changes go one way:** edit the schema, `make migrate-new` writes the SQL, commit both. On
  the server, a one-shot `migrate` container runs `prisma migrate deploy` before the new API starts.
- **Every relation names its foreign key and its delete rule.** Deleting a user deletes their rows
  (`Cascade`). A lesson that has results cannot be deleted (`Restrict`).
- **The database stops races:** unique keys plus catching `P2002`, one row per pair of users
  (`pairKey`), transactions, and row locks (`FOR UPDATE`, `FOR SHARE`).
- **Indexes match the queries:** `(pairKey, createdAt, id)` pages the chat history,
  `(pairKey, readAt)` counts unread messages.
- **Redis holds hot data that expires:** sessions, the placement exam run and its lock, the AI
  discussion limits, presence. AOF is on, so sessions survive a Redis restart.
- **`/api/health` checks Postgres and Redis with a real round trip**, and always answers 200 with the
  verdict in the body.

## Words to know

| Word | Simple meaning |
| --- | --- |
| ORM | A library that maps tables to typed objects, so code calls functions instead of writing SQL. |
| Migration | One SQL file that moves the database from its old shape to the new one. |
| Shadow database | A throwaway empty database. Prisma replays all migrations into it to compare them with the schema. |
| Foreign key (FK) | A column that holds the id of a row in another table. The database refuses an id that does not exist. |
| Transaction | Several writes saved all together, or not at all. |
| Row lock | A hold on one row until the transaction ends. Another transaction that wants it waits. |
| Race | Two requests at the same moment that read the same old state and both act on it. |
| TTL | "Time to live": Redis deletes the key by itself when the time runs out. |

## How it works

### 1. From the schema to production

1. Edit [schema.prisma](../../../../apps/api/prisma/schema.prisma).
2. `make migrate-new NAME=add_x` runs `prisma migrate dev --name add_x`. It writes
   `prisma/migrations/<timestamp>_add_x/migration.sql`, applies it to the dev database, then runs
   `db:generate`: Prisma 7's `migrate dev` no longer generates the client
   ([Makefile](../../../../Makefile#L524-L534)).
3. Commit the SQL with the schema. A committed migration is never edited; a change is always a new
   one. The first is `20260807022236_init_user`.
4. `prisma generate` writes the typed client into `apps/api/src/generated/prisma`. It is not
   committed: Turborepo runs it before build, lint, typecheck and test, and the Docker build runs it.
5. `prisma migrate deploy` applies only the files missing from the table `_prisma_migrations`, in
   order. Locally: `make migrate`. In CI: before the API e2e tests. On the server, `deploy.sh` runs
   `dc run --rm migrate` (the `migrate` service: `prisma migrate deploy`, then `db:seed`) and only
   then `docker compose "${COMPOSE[@]}" up -d`
   ([compose.deploy.yml](../../../../compose.deploy.yml#L137-L157), [deploy.sh](../../../../infra/deploy/deploy.sh#L74-L81)).
6. **The drift check.** `prisma migrate diff --from-migrations ... --to-schema ... --exit-code` replays
   every migration into a **shadow database** and compares the result with `schema.prisma`. Exit
   code 2 means "schema changed, no migration": the check fails. It runs as the `prisma-drift` job of
   [hygiene.yml](../../../../.github/workflows/hygiene.yml#L143-L206) on every pull request, and as
   [check-prisma-drift.sh](../../../../scripts/check-prisma-drift.sh) in `make ci`.

The shadow database is `SHADOW_DATABASE_URL`. Only the drift check sets it, and
[prisma.config.ts](../../../../apps/api/prisma.config.ts) passes it only when set:
`...(shadowDatabaseUrl ? { shadowDatabaseUrl } : {})`. In CI it is a database named `shadow` (same
Postgres image as production); locally the script creates `ft_drift_shadow` and drops it after.

### 2. The tables

12 models and 9 enums. Left out of the picture: `QuestionBank` and `UserSeenQuestion` (placement
questions, and which ones a learner has seen) and `UserAchievement`. `UserLevel` is one course: one
row per user and language. The labels are the foreign key columns.

```mermaid
erDiagram
    User ||--o{ RecoveryCode : "userId"
    User ||--o{ UserLevel : "userId"
    UserLevel ||--o{ LessonResult : "userLevelId"
    Lesson ||--o{ LessonResult : "lessonId (Restrict)"
    UserLevel ||--o{ LessonAttempt : "userLevelId"
    Lesson ||--o{ LessonAttempt : "lessonId"
    User ||--o{ Friendship : "requesterId, addresseeId"
    User ||--o{ Conversation : "userAId, userBId"
    Conversation ||--o{ Message : "pairKey"
    User ||--o{ Message : "senderId"
    Friendship {
        string pairKey PK
        enum status "pending or accepted"
    }
```

### 3. One client: `PrismaService`

Prisma 7's `prisma-client` generator makes a client with no query engine of its own. It needs a
**driver adapter**, `PrismaPg`, which talks to Postgres through `node-postgres`. `PrismaService` is
the only place the client is created. Its module is `@Global()`, so every feature injects it.

[apps/api/src/prisma/prisma.service.ts](../../../../apps/api/src/prisma/prisma.service.ts#L46-L68)

```ts
      adapter: new PrismaPg({
        connectionString: requireDatabaseUrl(),
        connectionTimeoutMillis: DATABASE_CONNECT_TIMEOUT_MS,
      }),
  // ...
  async onModuleInit(): Promise<void> {
    await this.$connect();
    await this.$queryRaw`SELECT 1`;
```

`requireDatabaseUrl()` throws on an empty `DATABASE_URL`. A new connection waits at most 5,000 ms.
If `SELECT 1` fails, the error comes out of `app.listen` and the API exits.

### 4. `senderId` and `sender`: column or relation field

[apps/api/prisma/schema.prisma](../../../../apps/api/prisma/schema.prisma#L229-L245)

```prisma
model Message {
  // ...
  pairKey      String
  conversation Conversation @relation(fields: [pairKey], references: [pairKey], onDelete: Cascade)
  senderId     String       @db.Uuid
  sender       User         @relation(fields: [senderId], references: [id], onDelete: Cascade)
```

- `senderId` is a **real column**: a UUID with a foreign key to `User.id`.
- `sender` is a **relation field**. It lives only in the Prisma client, to load the user with
  `include` or `select`. The migration has a `"senderId" UUID NOT NULL` column and this constraint,
  and no `sender` column
  ([20261116224104_add_messages](../../../../apps/api/prisma/migrations/20261116224104_add_messages/migration.sql)):

```sql
ALTER TABLE "Message" ADD CONSTRAINT "Message_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
```

**No `receiverId`:** a message belongs to a `Conversation` (`pairKey`), which holds exactly two
users. The receiver is the one who is not the sender. "Mark as read" uses exactly that: `updateMany`
where `pairKey: pairKey(me, them), senderId: them, readAt: null`
([messages.service.ts](../../../../apps/api/src/messages/messages.service.ts#L84-L87)).

### 5. Delete rules: `Cascade` and `Restrict`

- **Cascade** on every relation to `User` and `UserLevel`. Deleting an account deletes its recovery
  codes, courses, friendships, conversations and messages. No orphan row is left.
- **Restrict** only on `LessonResult.lesson`: Postgres refuses to delete a lesson that has results
  ([schema.prisma](../../../../apps/api/prisma/schema.prisma#L157-L163)).

### 6. Races: let the database decide

**a. One row per pair.** `Friendship` and `Conversation` have `pairKey` as primary key: both user
ids, smaller first, `` a < b ? `${a}:${b}` : `${b}:${a}` `` in
[pair.ts](../../../../apps/api/src/friends/pair.ts). A→B and B→A give the same key.

**b. Catch `P2002`, do not check first.** `P2002` is Prisma's error for a broken unique key. When two
friend requests cross, both read "no row" and both insert. One insert fails with `P2002`; that
request reads again, finds the other request, and accepts it:
`if (hasCode(error, 'P2002')) return this.trySend(me, them);`
([friends.service.ts](../../../../apps/api/src/friends/friends.service.ts#L81-L89)). Sign-up does the
same: a taken email or display name is `P2002`, answered `409 auth.identityTaken`
([auth.service.ts](../../../../apps/api/src/auth/auth.service.ts#L58-L68)).

**c. Transactions.** Sending a message upserts the conversation (moves `lastMessageAt`) and inserts
the message in one `$transaction`: both or neither
([messages.service.ts](../../../../apps/api/src/messages/messages.service.ts#L61-L71)). New recovery
codes delete the old set and create the new one in one transaction.

**d. Row locks.** Prisma's query API has no row-lock option, so the lock is one raw SQL line inside
a Prisma transaction. `FOR UPDATE` holds the course row: a second lesson finish or goal change on the
same course waits, then reads what the first one wrote. Two tabs cannot move the streak twice.

[apps/api/src/lessons/goal.ts](../../../../apps/api/src/lessons/goal.ts#L64-L74)

```ts
  await tx.$queryRaw`
    SELECT id FROM "UserLevel"
    WHERE "userId" = ${userId}::uuid AND "lang" = ${lang}::"Language"
    FOR UPDATE`;
  return tx.userLevel.findUnique({ where: { userId_lang: { userId, lang } } });
```

`FOR SHARE` is the shared lock. A lesson attempt holds its `Lesson` row with it, so the seed, which
rewrites lessons, waits for attempts in flight
([attempts.service.ts](../../../../apps/api/src/lessons/attempts.service.ts#L48)).

**e. Check and write in one statement.** A recovery code is spent by one `updateMany` whose `where`
has `usedAt: null`. Two logins with one code: only one gets `count = 1`
([two-factor.service.ts](../../../../apps/api/src/auth/two-factor.service.ts#L184-L188)).

### 7. Indexes that match the queries

- **Chat history.** A page holds 50 messages, paged back from the newest; the query takes 51 to know
  if an older page exists. It filters on `pairKey` and sorts by `createdAt, id`: exactly the index
  `(pairKey, createdAt, id)`. The next page is `(createdAt, id)` strictly before the cursor message,
  because two messages may share a millisecond: `orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]`,
  `take: MESSAGE_PAGE_SIZE + 1` ([messages.service.ts](../../../../apps/api/src/messages/messages.service.ts#L132-L146)).
- **Unread counts.** The index `(pairKey, readAt)` serves the counts and "mark as read". Their cost
  follows what is unread, not the whole history.

### 8. Redis: one shared connection for every job

| Job | Keys | Lifetime |
| --- | --- | --- |
| Sessions (`connect-redis`) | `sess:<sid>` | 7 days idle, renewed on each request |
| Placement exam run | `user:<id>:eval` (hash), `user:<id>:eval_questions` (list) | 1 hour |
| Placement lock | `user:<id>:eval_lock` | 5 s |
| AI discussion limits | `discussion:user:<id>:minute`, `...:day`, `discussion:global:minute` | 60 s, 24 h, 60 s |
| Presence | `presence:<id>`, a socket count | deleted at boot |

**The placement lock.** Start, answer and quit take it first, so two tabs or a double-click cannot
change one run at once. `SET NX EX` writes the key only if absent (`NX`), with a 5 s expiry (`EX`), in
one command. The expiry means a crash never leaves the lock forever. The value is a random token.
Release is a Lua script (one atomic step in Redis): delete the key only if it still holds our token,
so a slow request whose lock expired never frees the next holder's lock. A start that finds the lock
taken answers `409 placement.inProgress`; an answer or a quit retries up to 10 times, 50 ms apart.

[apps/api/src/placement/placement-session.service.ts](../../../../apps/api/src/placement/placement-session.service.ts#L44-L84)

```ts
    const result = await this.redis.client.set(this.evalLockKey(userId), token, {
      NX: true,
      EX: ttlSeconds,
    });
    // ...
    const script = `if redis.call("get",KEYS[1]) == ARGV[1] then return redis.call("del",KEYS[1]) else return 0 end`;
```

**Reconnect backoff.** Compose starts the API only once Redis is healthy, so a failed **first**
connect means a wrong `REDIS_URL`: the strategy returns an `Error` and the API stops. Later, a
dropped connection is an outage: the client keeps trying, and the wait doubles from 50 ms up to 2 s,
plus under 200 ms of jitter ([redis.service.ts](../../../../apps/api/src/redis/redis.service.ts#L19-L50)):

```ts
  return Math.min(2 ** retries * 50, 2_000) + Math.floor(Math.random() * 200);
```

**Persistence.** [compose.yml](../../../../compose.yml#L166-L173) and `compose.deploy.yml` start
Redis with `["redis-server", "--appendonly", "yes"]` and the `redis-data` volume. The comment says
why: "AOF on: sessions should survive a restart. RDB snapshots alone lose up to a minute of writes."
AOF (append-only file) logs every write. The rest is Redis's default, as `redis-cli config get`
shows: `appendfsync everysec` (the log goes to disk once a second) and RDB snapshots with
`save 3600 1 300 100 60 10000` (after 1 h if 1 key changed, 5 min if 100, 1 min if 10,000).

### 9. `/api/health`

`GET /api/health` is `@Public()` and `@SkipThrottle()`. It runs `SELECT 1` (Prisma) and `PING`
(Redis) at the same time and reports each latency. Above 250 ms a dependency is `degraded`; a failed
probe is `down`; the worst one sets `status`. The HTTP code is always 200
([health.service.ts](../../../../apps/api/src/health/health.service.ts)). A real answer:

```json
{"status":"ok","service":"api","version":"0.0.0","uptimeSeconds":7334,"checkedAt":"2026-12-03T19:43:38.653Z","dependencies":[{"name":"database","status":"ok","latencyMs":0.653805},{"name":"redis","status":"ok","latencyMs":0.544511}]}
```

## Why we built it this way

**Why Prisma, and not hand-written SQL?** The ORM is the module we claim. `schema.prisma` is one
readable file that is both the schema doc and the source of the migrations. The client is typed, so a
wrong column is a compile error, and `migrate diff` gives the drift check
([technical-plan.md](../../../architecture/technical-plan.md)).

**Why `SELECT 1` at start, and not just `$connect()`?** With the pg adapter, `$connect()` only builds
a pool, which opens no connection. Only a real query proves the address. A bad URL then stops the API
at start, not on a user's first request ([prisma.service.ts](../../../../apps/api/src/prisma/prisma.service.ts#L54-L68)).

**Why a one-shot `migrate` container, and not migrations at API boot?** The production API image has
no Prisma CLI and no migration files; it only runs `node dist/main.js`. The tooling image (the
`build` stage of the API Dockerfile) migrates and seeds. Schema first: an API booting against an
older schema fails in ways harder to read than a failed migration, and `set -e` in `deploy.sh`
leaves the running stack alone if the migration fails
([compose.deploy.yml](../../../../compose.deploy.yml#L123-L136), [deploy.sh](../../../../infra/deploy/deploy.sh#L74-L78)).

**Why catch `P2002`, and not SELECT first?** A SELECT before an INSERT still races another request:
both can read "free". The unique key is the only check that holds at the same instant, so Postgres
decides and we turn the error into a clear 409. The same goes for `pairKey`: crossing requests cannot
make two rows ([data-model.md](../../../architecture/data-model.md#6-social)).

**Why `Restrict` on `LessonResult.lesson`, when the rest is `Cascade`?** An account delete must leave
no orphan row, so relations to `User` and `UserLevel` cascade. A lesson is content: deleting one by
mistake must not erase learners' results, so Postgres refuses it.

**Why keyset pages, and not OFFSET?** The cursor is a message, so the query reads straight from the
`(pairKey, createdAt, id)` index, and a new message does not shift older pages. The `id` breaks ties
inside one millisecond. A cursor from another conversation is refused with 400.

**Why `(pairKey, readAt)`, and not `(pairKey, senderId, readAt)`?** The counts filter on "sender is
not me", which a B-tree index cannot seek on, so this one index serves the counts and the read.
`EXPLAIN ANALYZE` on 420k messages: counts 45.7 ms → 1.7 ms, a read 117 ms → 0.3 ms.

**Why Redis, and not Postgres, for this data?** "Redis is here for expiry, not for sharing." Each key
lives as long as its job, and the TTL is the cleanup; a table would hold rows deleted minutes later.
Sessions live outside the API process, so an API restart logs nobody out
([product.md](../../../architecture/product.md#4-redis-what-it-holds)).

**Why does `/api/health` answer 200 when Postgres is down?** Docker never restarts an unhealthy
container, so a 503 would only fail `docker compose up --wait` during a database outage. The image
healthcheck asks "does the API answer?"; Postgres and Redis have their own healthchecks
([health.controller.ts](../../../../apps/api/src/health/health.controller.ts#L22-L27)).

## Show it at the defence

The stack runs (`make run`, or `make` for every check first), and the app is at `https://localhost`.
Start `make studio` just before the row: it builds the tooling image first.

1. **Schema.** Open `apps/api/prisma/schema.prisma`: `Friendship` (two relations to `User`, both
   `Cascade`), `LessonResult` (`Restrict`), `Message` (`senderId` and `sender`).
2. **Migrations.** `ls apps/api/prisma/migrations`, then open
   `20261116224104_add_messages/migration.sql`: Prisma wrote it. A `senderId` column, no `sender`.
3. **Code.** `apps/api/src/prisma/prisma.service.ts`: `PrismaPg`, `$connect()` and `SELECT 1`. Then
   `apps/api/src/auth/auth.service.ts`, `signUp`: `this.prisma.user.create(...)` and the `P2002` catch.
4. **Studio.** Open `http://127.0.0.1:5555`. It listens on this machine only, on purpose: Studio has no login.
5. **Write in the app, read in Studio.** At `https://localhost/en/signup`, fill **Email**, **Display
   name**, **Password**, **Confirm password**, click **Create account**. In Studio, reload `User`: the
   new row, with an argon2 hash in `passwordHash`.
6. **Unique key.** In a private window, sign up with the same email and another display name: "That
   email or display name is already taken".
7. **Health.** `https://localhost/api/health`: `database` and `redis` are `ok`, with `latencyMs`.
8. **Optional, Redis.** `docker compose exec redis redis-cli --scan --pattern 'sess:*'` lists the new
   session. Or `make redis-ui` and open `http://127.0.0.1:5540`.
9. **Optional, the real table.** `docker compose exec db psql -U ft -d ft_transcendence -c '\d "Message"'`
   (compose's default user and database): the columns, the primary key, both indexes, both foreign keys.

Ctrl+C stops Studio.

## Tests

| File | What it proves |
| --- | --- |
| [prisma.service.spec.ts](../../../../apps/api/src/prisma/prisma.service.spec.ts) | The start runs a real query; a closed port fails the start; `ping` reports a latency. |
| [redis.service.spec.ts](../../../../apps/api/src/redis/redis.service.spec.ts) | Gives up before the first connect, reconnects after; backoff 50 ms to 2 s, under 200 ms jitter. |
| [health.service.spec.ts](../../../../apps/api/src/health/health.service.spec.ts) | `ok`, `degraded` when slow, `down` without throwing. |
| [placement-session.service.spec.ts](../../../../apps/api/src/placement/placement-session.service.spec.ts) | One lock holder for 5 s, released only by its token; run keys expire after an hour. |
| [auth.e2e-spec.ts](../../../../apps/api/test/auth.e2e-spec.ts) | "refuses a duplicate email with 409". |
| [friends.e2e-spec.ts](../../../../apps/api/test/friends.e2e-spec.ts) | Crossing requests: "one gets in, the other accepts it"; an account delete takes its requests. |
| [finish.e2e-spec.ts](../../../../apps/api/test/finish.e2e-spec.ts) | Two finishes at the same time meet the day once (`FOR UPDATE`). |
| [attempts.e2e-spec.ts](../../../../apps/api/test/attempts.e2e-spec.ts) | Two parallel starts make one attempt; two parallel last pages give one finish. |
| [seed.e2e-spec.ts](../../../../apps/api/test/seed.e2e-spec.ts) | Seeding twice changes nothing; deleting a lesson with a result is refused (`Restrict`). |
| [messages.e2e-spec.ts](../../../../apps/api/test/messages.e2e-spec.ts) | History pages from the newest, with no overlap. |

```sh
# the unit tests above
pnpm --filter @ft/api exec vitest run src/prisma src/redis src/health src/placement/placement-session.service.spec.ts
# everything: format and drift checks, migrate deploy, the e2e suite on real Postgres and Redis
make ci
# the drift check alone; prints "ok    prisma: schema.prisma and prisma/migrations agree"
./scripts/check-prisma-drift.sh
```

## Questions an evaluator may ask

1. **What is `SHADOW_DATABASE_URL`?** A throwaway empty database. The drift check replays all
   migrations into it and compares the result with `schema.prisma`. Nothing else sets it.
2. **I change the schema and forget the migration?** The drift check fails: locally "schema.prisma has
   changes with no migration" plus the missing SQL; in CI "schema.prisma and prisma/migrations disagree".
3. **Why no `receiverId` on `Message`?** The conversation (`pairKey`) has exactly two users, so the
   receiver is the one who is not the sender. A second column would store the same fact twice.
4. **Why does `LessonAttempt` exist?** The server runs every lesson attempt. The row keeps the page,
   the exam deadline, the locked answers and a 32-byte secret never sent. So the server computes the
   score, and a new start resumes the attempt in progress.
5. **How are recovery codes stored?** As a SHA-256 hex digest (64 characters) in `codeHash`, unique.
   The codes hold about 99 bits of randomness, so a fast hash is enough, and a login does one indexed
   lookup instead of ten argon2 checks.
6. **Does Redis write to disk?** Yes: AOF with `everysec`, plus RDB snapshots, in the `redis-data`
   volume. On restart Redis reloads the keys, so sessions survive. Live check:
   `docker compose exec redis redis-cli config get appendfsync` answers `everysec`.
7. **What if Redis drops while the API runs?** The `error` event is logged (with no listener it would
   crash the process), and the client reconnects with the backoff: 50 ms doubling to 2 s, plus jitter
   so clients do not retry in step.
8. **Is your raw SQL safe from injection?** Every raw query is a `$queryRaw` tagged template, which
   Prisma sends as a prepared query with the values as parameters. No `Unsafe` variant is used.
9. **Why is placement state keyed by user, not by session?** A learner who signs in again within the
   hour gets back the exam they left. The 1 hour TTL cleans up abandoned exams.

## Go deeper

- [modules/orm.md](../../../modules/orm.md): the subject's words, the full demo, every transaction.
- [api/04-database.md](../../../api/04-database.md): every model and every migration, the seed.
- [api/03-infrastructure.md](../../../api/03-infrastructure.md): `PrismaService`, `RedisService`, health, line by line.
- [architecture/data-model.md](../../../architecture/data-model.md): all 12 tables, keys and indexes; the Redis keys.
- [architecture/product.md §4](../../../architecture/product.md#4-redis-what-it-holds): why each Redis job is in Redis.
- [architecture/realtime.md](../../../architecture/realtime.md): unread snapshots, history paging, reconnects.
