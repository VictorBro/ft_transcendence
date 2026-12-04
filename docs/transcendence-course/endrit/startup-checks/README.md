# Startup: refuse a bad `DATABASE_URL` or `REDIS_URL`

> PR involved: **#222** (issue #221). What is mine: the `SELECT 1` at startup and the connection timeout in `prisma.service.ts`, the reconnect strategy in `redis.service.ts`, the tests that go with them, and the new comment in `health.controller.ts`.
> **Not mine**: `PrismaService`, `RedisService` and the `/health` route themselves. VictorBro wrote them in #3 (persistence layer). My PR only changes the way they start.

## 1. What it is for

The API needs two services to work: **PostgreSQL** (the database) and **Redis** (sessions, presence, matchmaking state, discussion limits). It finds their address in two environment variables: `DATABASE_URL` and `REDIS_URL`.

The goal: **if one of these addresses is wrong, the API must stop right away at startup**, with a clear message. It must not start "halfway" and fail later, on a user's first request.

Before #222, that was not the case, for two different reasons:

| Service | What happened with a bad address | Why |
|---|---|---|
| PostgreSQL | The API wrote `database connected` and started listening. The first real request failed. | With the `pg` adapter, `$connect()` only creates a connection *pool*. A pool opens no connection before its first query. So nothing was really tested. |
| Redis | The API stayed stuck forever, neither listening nor stopping. | The 5 s timeout stopped **one** attempt, but the default strategy of `node-redis` retries endlessly. `connect()` never finished. |

**My solution**:

- PostgreSQL: run a real query (`SELECT 1`) at startup, and limit each new connection to 5 s.
- Redis: a reconnect strategy that **gives up if the first connection fails**, but **keeps retrying** if a connection that worked drops later.

### The idea in one picture

Before opening a shop, you check that the phone works: you **actually call** the supplier.

- Before #222, on the PostgreSQL side, we only checked that the phone was plugged in. It could be plugged into a wrong number.
- On the Redis side, we kept calling the wrong number **in a loop**, and the shop never opened.
- Now: a real call at startup. If it fails, we do not open, and we say why. If the line drops **later**, in the middle of the day, we call back until it comes back.

### Technical terms

| Term | Simple explanation |
|---|---|
| **Environment variable** | A value given to the program from outside (by Docker Compose, by the `.env`). Here `DATABASE_URL`, which Compose builds from the `POSTGRES_*` values in the `.env`, and `REDIS_URL`. |
| **`onModuleInit`** | A method NestJS calls on each service during startup, before the API listens. If it throws an error, startup fails. |
| **Connection pool** | A group of connections opened in advance and reused. `pg.Pool` only opens them when a query needs one. |
| **Adapter (`PrismaPg`)** | The piece that connects Prisma to the PostgreSQL driver `node-postgres` (`pg`). Our Prisma client has no engine of its own, so the adapter is required. |
| **Round-trip** | Sending a query and waiting for the answer. `SELECT 1` is the smallest possible query: it proves the database answers. |
| **Connection timeout** | The maximum time we wait to open a connection. Without it, a host that does not answer makes us wait a very long time. |
| **Reconnect strategy** | A function `node-redis` calls after each failure. It returns a **number** (wait that many milliseconds then retry) or an **`Error`** (give up). |
| **Exponential backoff** | Waiting longer and longer between two attempts: 50 ms, 100 ms, 200 ms… up to a maximum. |
| **Jitter** | A small random delay added to the backoff, so that several clients do not all retry at the same moment. |
| **Healthcheck** | A command Docker runs regularly to know whether a container is fine. |

## 2. The files

| File | Role | Author |
|---|---|---|
| [prisma.service.ts](../../../../apps/api/src/prisma/prisma.service.ts) | `PrismaService`: the only Prisma client in the API. #222 adds `DATABASE_CONNECT_TIMEOUT_MS` and the `SELECT 1` in `onModuleInit`. | VictorBro (#3), startup: me (#222) |
| [prisma.service.spec.ts](../../../../apps/api/src/prisma/prisma.service.spec.ts) | Tests for `PrismaService`. #222 adds: the query is really sent at startup, and startup fails on a closed port. | VictorBro (#3), me (#222) |
| [redis.service.ts](../../../../apps/api/src/redis/redis.service.ts) | `RedisService`: the only Redis connection. #222 adds `REDIS_CONNECT_TIMEOUT_MS`, `reconnectDelayMs`, the `connected` flag and `reconnectStrategy`. | VictorBro (#3), me (#195 and #222) |
| [redis.service.spec.ts](../../../../apps/api/src/redis/redis.service.spec.ts) | Tests for `RedisService`. #222 adds: failure on a closed port, giving up before / reconnecting after the first connection, backoff bounds. | VictorBro (#3), me (#222) |
| [health.controller.ts](../../../../apps/api/src/health/health.controller.ts) | The `GET /health` route. #222 only changes the comment that explains why it always answers 200. | VictorBro (#3), comment: me (#222) |
| [main.ts](../../../../apps/api/src/main.ts) | `bootstrap()`: `NestFactory.create`, then `app.listen`. Not modified, but this is where the error comes up. | VictorBro |
| [compose.yml](../../../../compose.yml) | The `api` waits for `db` and `redis` to be `service_healthy`. This is what makes the rule "first failure = bad address" correct. | team |

### Diagram of files and dependencies

```mermaid
flowchart LR
  ENV[".env / compose.yml (DATABASE_URL, REDIS_URL)"]
  MAIN["main.ts (bootstrap, app.listen)"]
  PRISMA["prisma.service.ts (PrismaService)"]
  REDIS["redis.service.ts (RedisService)"]
  PG[("PostgreSQL")]
  RD[("Redis")]
  HEALTH["health.controller.ts (GET /health)"]

  ENV --> PRISMA
  ENV --> REDIS
  MAIN -->|"Nest calls onModuleInit"| PRISMA
  MAIN -->|"Nest calls onModuleInit"| REDIS
  PRISMA -->|"SELECT 1, timeout 5 s"| PG
  REDIS -->|"connect, timeout 5 s"| RD
  HEALTH -->|"ping()"| PRISMA
  HEALTH -->|"ping()"| REDIS
```

## 3. The code, piece by piece

> The excerpts are shortened: `// ...` marks what is cut, and comments that are not in the real code are explanations added here. The exact code is in the linked file.

### 3.1 PostgreSQL: a real query at startup

```ts
/** Per new connection. Postgres on the compose network answers in milliseconds. */
export const DATABASE_CONNECT_TIMEOUT_MS = 5_000;

// ...
    super({
      adapter: new PrismaPg({
        connectionString: requireDatabaseUrl(),
        connectionTimeoutMillis: DATABASE_CONNECT_TIMEOUT_MS,
      }),
    });
```

- `requireDatabaseUrl()` already existed (VictorBro): if `DATABASE_URL` is empty, the API stops with `DATABASE_URL is unset: the api cannot start. See compose.yml.`
- `connectionTimeoutMillis` is new. By default, `node-postgres` waits for a connection **with no limit**. A host that does not answer at all (the packets get lost) would therefore make startup wait until the system gives up. With 5 s, the error comes quickly.

```ts
  async onModuleInit(): Promise<void> {
    await this.$connect();
    await this.$queryRaw`SELECT 1`;
    this.logger.log('database connected');
  }
```

- `$connect()` alone proves nothing: with the `pg` adapter, it builds the pool and that is all.
- `$queryRaw\`SELECT 1\`` is the round-trip that really opens a connection. If the address is wrong, this line throws an error.
- The error leaves `onModuleInit`, and so `NestFactory.create` in `main.ts`. `bootstrap()` is called with `void bootstrap()`, so nobody catches the rejected promise. Node then stops the process with an error. The API never reaches `app.listen`.
- The `database connected` log is now **true**: it is only written after an answer from the database.

### 3.2 Redis: give up before the first connection, retry after

```ts
/** Per connection attempt. Redis on the compose network answers in milliseconds. */
export const REDIS_CONNECT_TIMEOUT_MS = 5_000;

export function reconnectDelayMs(retries: number): number {
  return Math.min(2 ** retries * 50, 2_000) + Math.floor(Math.random() * 200);
}
```

- `reconnectDelayMs` copies the default behaviour of `node-redis`, because a strategy of our own **replaces** the default one. Delay: `2^retries × 50 ms` (50, 100, 200, 400…), capped at 2,000 ms, plus 0 to 199 ms of jitter.

```ts
  /** Set once the first connect succeeds. Before it, a failure is a bad setup. */
  private connected = false;

  // ...
      socket: {
        connectTimeout: REDIS_CONNECT_TIMEOUT_MS,
        reconnectStrategy: (retries, cause) =>
          this.connected
            ? reconnectDelayMs(retries)
            : new Error(`redis: first connect failed: ${cause.message}`),
      },
```

- `connectTimeout` (5 s) bounds **one** attempt.
- `reconnectStrategy` decides what to do after a failure:
  - `connected` is `false`: we have never succeeded yet. We return an `Error`, so `node-redis` gives up and `connect()` rejects with `redis: first connect failed: ...`.
  - `connected` is `true`: the connection worked and dropped. It is an outage, not a bad config. We return a delay, and the client retries.

```ts
  async onModuleInit(): Promise<void> {
    await this.client.connect();
    this.connected = true;
    this.logger.log('redis connected');
  }
```

- `connected` becomes `true` only **after** the first successful connection.

**Why "first failure = bad address" is correct**: in [compose.yml](../../../../compose.yml), the `api` has `depends_on` with `condition: service_healthy` for `db` and `redis`. So Compose only starts the API once Redis already answers its healthcheck. If the first connection still fails, the address does not point to the right place.

### 3.3 The `/health` comment

The `GET /health` route **always answers 200**, even when a dependency is down: the verdict is in the response body. The old comment said a non-2xx code would make Docker restart the container. That is wrong: **Docker never restarts an "unhealthy" container**. The new comment gives the real reason: a non-2xx would only mark the API as unhealthy during a database outage, and would make `docker compose up --wait` fail, even though it is not the API's fault. A bad address, on the other hand, already stops the API at startup.

## 4. The execution path

```mermaid
sequenceDiagram
  participant Node as main.ts (bootstrap)
  participant Nest as NestFactory.create
  participant P as PrismaService
  participant PG as PostgreSQL
  participant R as RedisService
  participant RD as Redis

  Node->>Nest: create the application
  Nest->>P: onModuleInit()
  P->>P: $connect() (creates the pool, nothing more)
  P->>PG: SELECT 1 (timeout 5 s)
  alt the database answers
    PG-->>P: 1
    P->>P: log "database connected"
  else wrong address
    PG--xP: error
    P--xNest: rejection
    Nest--xNode: rejection, the process stops
  end
  Nest->>R: onModuleInit()
  R->>RD: connect() (timeout 5 s)
  alt Redis answers
    RD-->>R: ok
    R->>R: connected = true, log "redis connected"
  else wrong address
    RD--xR: failure
    R->>R: reconnectStrategy: connected = false, returns an Error
    R--xNest: connect() rejects "redis: first connect failed"
  end
  Nest-->>Node: application ready
  Node->>Node: app.listen(3001)
```

### The `reconnectStrategy` decision

```mermaid
flowchart TD
  FAIL["A Redis connection attempt fails"] --> Q{"connected?"}
  Q -->|"false: never connected"| ERR["returns Error: node-redis gives up"]
  ERR --> STOP["connect() rejects, the API does not start"]
  Q -->|"true: the connection worked"| DELAY["returns reconnectDelayMs(retries)"]
  DELAY --> WAIT["wait 50 ms ... 2 s + jitter"]
  WAIT --> RETRY["new attempt"]
  RETRY -->|"fails again"| FAIL
```

## 5. A concrete example, step by step

Someone puts `REDIS_URL=redis://redis:6380` in their `.env` (wrong port, Redis listens on 6379).

1. `docker compose up` starts `db` and `redis`, waits for them to be `healthy`, then starts `api`.
2. Nest builds `RedisService`: `requireRedisUrl()` does find a value, so no error here.
3. `PrismaService.onModuleInit()`: `SELECT 1` answers, log `database connected`.
4. `RedisService.onModuleInit()` calls `connect()`. Port 6380 refuses the connection.
5. `node-redis` calls `reconnectStrategy(0, cause)`. `connected` is `false`, so it returns `Error('redis: first connect failed: ...')` with the message of the cause (the refused connection).
6. `connect()` rejects. The `'error'` listener writes the failure to the logs (`redis: ...`).
7. The rejection goes up to `bootstrap()`. Node stops. The `api` container exits with an error, and the logs say exactly what to look for.

Before #222, step 5 returned a delay, then another, endlessly: the API stayed stuck before `app.listen`, with no useful message.

## 6. The tests

| File | Test added by #222 | What it checks |
|---|---|---|
| [prisma.service.spec.ts](../../../../apps/api/src/prisma/prisma.service.spec.ts) | `reaches the database during bootstrap rather than on the first query` | `onModuleInit` does call `$queryRaw` once. |
| | `fails the start when DATABASE_URL points at nothing` | **No mock**: a real pool to a closed port. `onModuleInit()` must reject. |
| [redis.service.spec.ts](../../../../apps/api/src/redis/redis.service.spec.ts) | `fails the start when REDIS_URL points at nothing` | **No mock**: a real client to a closed port. `onModuleInit()` must reject with `first connect failed`. |
| | `gives up before the first connect, then keeps reconnecting after it` | The strategy returns an `Error` before `onModuleInit`, then a number after. |
| | `backs off from 50 ms up to 2 s, with under 200 ms of jitter` | `reconnectDelayMs(0)` is between 50 and 249, `reconnectDelayMs(20)` between 2,000 and 2,199. |

The "closed port" comes from `closedPort()`: we open a TCP server on port `0` (the system picks a free port), note the port, then close the server. Nothing listens on it any more, so every connection is refused.

Running the tests:

```sh
pnpm --filter @ft/api exec vitest run src/prisma/prisma.service.spec.ts src/redis/redis.service.spec.ts   # these two files (18 tests)
make test                                                    # all the unit tests in the repo
```

## 7. The concepts to be able to explain

- **NestJS lifecycle**: `onModuleInit` is called during `NestFactory.create`, before `app.listen`. An error at this point stops the API from listening.
- **Uncaught promise**: `void bootstrap()` does not handle the rejection. Since Node 15, a rejected promise with no `catch` stops the process. That is what we want here.
- **Lazy connection pool**: creating a pool does not prove the database is reachable. Only a query proves it.
- **Refusal versus silence**: a closed port **refuses** right away. A host that drops packets **never** answers. The timeout is needed for this second case.
- **Fail fast**: a configuration error must break startup, not a user's first request.
- **Exponential backoff with jitter**: why we wait longer and longer, and why we add randomness.
- **Docker healthcheck and `depends_on: service_healthy`**: Compose waits for the dependencies, but Docker does not restart an unhealthy container.

## 8. Possible oral questions

1. **Why is `$connect()` not enough?** With the `pg` adapter, it only creates a `pg.Pool`. The pool only opens a connection on the first query. `SELECT 1` is that first query.

2. **Why `SELECT 1` and not a real query on a table?** It is the simplest query: it does not depend on any table or any migration. It only tests that the database answers.

3. **What exactly happens when the `SELECT 1` fails?** `onModuleInit` rejects, so `NestFactory.create` rejects, so `bootstrap()` rejects. Nobody catches that promise, so Node stops the process. `app.listen` is never called.

4. **Why a 5 s timeout on PostgreSQL?** By default, `node-postgres` waits with no limit. If the host drops the packets instead of refusing, startup would stay stuck for a long time. On the Compose network, the database answers in a few milliseconds: 5 s leaves plenty of margin.

5. **Why not simply give up on Redis at every failure?** Because after startup, a drop is a temporary outage (Redis restarts, the network blips). Then we need to reconnect on our own. We only give up if we have **never** succeeded.

6. **How do we know a first failure is a bad address and not Redis starting slowly?** Compose only starts the API once Redis is `service_healthy`. So at the time of the first `connect()`, Redis already answers. If we cannot reach it, the address is wrong.

7. **Why copy the default backoff into `reconnectDelayMs`?** As soon as we give a `reconnectStrategy`, it replaces the one from `node-redis`. To keep the same behaviour after the first connection, we have to write it again ourselves.

8. **What is the jitter for?** If several clients lose Redis at the same moment, without jitter they all retry at the same instant and overload it. The randomness spreads them out.

9. **Why does `/health` always answer 200, even if the database is down?** The image's healthcheck only asks "does the API answer?". Docker does not restart an unhealthy container, so a 503 would fix nothing. It would just mark the API unhealthy during a database outage and make `docker compose up --wait` fail. The state of the database and of Redis is in the response body.

10. **Why do the tests use a real closed port instead of a mock?** The bug came precisely from the real behaviour of the libraries (lazy `pg.Pool`, `node-redis` strategy that retries endlessly). A mock would have hidden that behaviour. With a real closed port, the test would have failed before #222.
