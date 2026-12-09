# Rate limiting: `IdentityThrottlerGuard`

> PR involved: **#20**. Files that are mine: `identity-throttler.guard.ts` and its test. VictorBro reworked them in his PR #21 (commit `e276814`): the guard now reads its `THROTTLE_BY_IP` metadata instead of "the route sets its own limit".
> **Not mine**: [throttle-by-ip.decorator.ts](../../../../apps/api/src/throttler/throttle-by-ip.decorator.ts) (`@ThrottleByIp`), written by VictorBro in his PR #21, merged into my #20. That is why it shows up under my name in Git.
> Overview of the request: [../lessons-api/request-lifecycle.md](../lessons-api/request-lifecycle.md).

## 1. What it is for

**Rate limiting** stops a single caller from sending too many requests. In our app: **100 requests per minute per route** for one caller, and fewer on sensitive routes (login: 20, sign-up: 20). These are the default values in [rate-limits.ts](../../../../apps/api/src/throttler/rate-limits.ts); the `.env` can change them (`RATE_LIMIT_PER_MINUTE`, `LOGIN_LIMIT_PER_MINUTE`, `SIGNUP_LIMIT_PER_MINUTE`).

The real question is: **who is "one caller"?**

- The standard `@nestjs/throttler` guard counts by **IP address** (`req.ip`).
- But in our setup, **nobody arrives with their real IP**: Caddy (the reverse proxy) forwards the browser traffic, and Next.js calls the API from the `web` container on every server render. Everything arrives with a container address.
- Result before #20: the whole platform shared **a single counter**. The 101st visitor of the minute was refused, even if they had done nothing.

**My solution**: `IdentityThrottlerGuard` counts by **identity**:

| Situation | Key (the "tracker") |
|---|---|
| Signed-in user | `user:<userId>` |
| Anonymous visitor | `ip:<client address forwarded by Caddy>` |
| Route marked `@ThrottleByIp` (login, 2FA…) | `ip:<address>`, **even if signed in** |

### Technical terms

| Term | Simple explanation |
|---|---|
| **Guard** | A Nest bouncer. Its `canActivate` method returns `true` (you get through) or throws an exception (you are blocked). |
| **Global guard** | A guard applied to **all** routes. Here through `{ provide: APP_GUARD, useClass: IdentityThrottlerGuard }` in [app.module.ts](../../../../apps/api/src/app.module.ts). |
| **Tracker** | The string that says "who this counter belongs to". The standard guard uses `req.ip`. |
| **ttl** (time to live) | The time window: 60,000 ms = 1 minute. |
| **limit** | The maximum number of requests in the window. |
| **Storage** | Where the counters are kept. Here the default `@nestjs/throttler` storage (in the process memory). |
| **Reflector** | A Nest tool to read the **metadata** set by decorators (e.g. "this route has `@ThrottleByIp`"). |
| **Decorator** | An `@Something` annotation above a class or method. It attaches information that Nest reads later. |
| **`trust proxy`** | An Express setting. With the value `1`, Express trusts **one** proxy (Caddy) and reads the client IP from `X-Forwarded-For`. |
| **Inheritance / `override`** | `IdentityThrottlerGuard extends ThrottlerGuard`: we take the whole standard guard and replace only two methods. |

## 2. The files

| File | Role | Author |
|---|---|---|
| [identity-throttler.guard.ts](../../../../apps/api/src/throttler/identity-throttler.guard.ts) | The guard. Replaces `getTracker` (who to count) and `handleRequest` (read `@ThrottleByIp`). | me (#20), reworked by VictorBro (#21) |
| [identity-throttler.guard.spec.ts](../../../../apps/api/src/throttler/identity-throttler.guard.spec.ts) | Unit tests: 5 on `getTracker`, 7 on `canActivate`, with real decorators and a real `Reflector`. | me (#20), reworked by VictorBro (#21) |
| [throttle-by-ip.decorator.ts](../../../../apps/api/src/throttler/throttle-by-ip.decorator.ts) | `@ThrottleByIp(limit, ttl)`: sets a limit **and** the `throttle:by-ip` metadata. | VictorBro (#21) |
| [throttler-storage.spec.ts](../../../../apps/api/src/throttler/throttler-storage.spec.ts) | Test of the counter storage. | bastian-schnitzler (#192) |
| [rate-limits.ts](../../../../apps/api/src/throttler/rate-limits.ts) | `RATE_LIMITS`: `perAccount` (100), `signup` (20), `login` (20), read once from the `.env` at startup. A value that is not a positive integer stops the API. | VictorBro (#198) |
| [app.module.ts](../../../../apps/api/src/app.module.ts) | `ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: RATE_LIMITS.perAccount }], errorMessage: 'server.rateLimited' })` + global registration of the guard. | team (#20, #126, #198) |
| [app.setup.ts](../../../../apps/api/src/app.setup.ts) | `set('trust proxy', 1)`: without it, `req.ip` would be Caddy's address. | team |
| [auth.controller.ts](../../../../apps/api/src/auth/auth.controller.ts) | Uses `@ThrottleByIp`: `signup` (`RATE_LIMITS.signup`, 20), and `RATE_LIMITS.login` (20) on `login`, `2fa/verify`, `2fa/enable` and `DELETE 2fa`. | team |

### Diagram of files and dependencies

```mermaid
flowchart LR
  LIB["@nestjs/throttler (ThrottlerGuard, ThrottlerModule)"]
  MOD["app.module.ts (ThrottlerModule.forRoot, APP_GUARD)"]
  GUARD["identity-throttler.guard.ts (IdentityThrottlerGuard)"]
  DECO["throttle-by-ip.decorator.ts (ThrottleByIp, THROTTLE_BY_IP) - VictorBro"]
  AUTHC["auth/auth.controller.ts (login, signup, 2fa)"]
  SETUP["app.setup.ts (trust proxy = 1, session)"]
  SPEC["identity-throttler.guard.spec.ts"]

  GUARD -->|"extends"| LIB
  GUARD -->|"reads the THROTTLE_BY_IP key"| DECO
  MOD -->|"registers globally"| GUARD
  MOD --> LIB
  AUTHC -->|"@ThrottleByIp(20)"| DECO
  DECO -->|"@Throttle"| LIB
  SETUP -.->|"req.ip and req.session"| GUARD
  SPEC --> GUARD
  SPEC --> DECO
```

## 3. The code, piece by piece

### 3.1 `getTracker`: who do we count?

```ts
protected override async getTracker(req: Request): Promise<string> {
  // Checked before the session: a route guarding a secret must count every
  // attempt from one machine against one budget, whoever is signed in.
  if ((req as TrackedRequest)[BY_IP] === true) {
    return `ip:${this.clientAddress(req)}`;
  }

  // saveUninitialized is false, so an anonymous visitor carries no session.
  const userId = req.session?.userId;
  return userId === undefined ? `ip:${this.clientAddress(req)}` : `user:${userId}`;
}
```

- **`@ThrottleByIp` route** → by IP, even if the user is signed in.
- Otherwise, **signed in** → `user:<id>`. **Anonymous** → `ip:<address>`.
- A half-finished login session (2FA pending, `pendingUserId` but no `userId`) counts as **anonymous** (a test checks this).
- **Why the account id and not the session id?** On login, `regenerate()` creates a new session for the same user. With the session id, signing in again would be enough to reset your counter.

### 3.2 `clientAddress`: which IP?

```ts
return req.ip ?? req.socket.remoteAddress ?? 'unknown';
```

With `trust proxy = 1`, Express skips one proxy hop and takes the rightmost address in `X-Forwarded-For`: the one Caddy recorded. This header can be forged in general, but here Caddy is **the only entry point** and rewrites it. If nothing is available: `'unknown'` (we always have a key).

### 3.3 `handleRequest`: reading `@ThrottleByIp`

```ts
protected override async handleRequest(request: ThrottlerRequest): Promise<boolean> {
  const { context } = request;

  // Assigned on every pass rather than only when true. handleRequest runs
  // once per configured throttler, and a flag that is only ever set would
  // leak from one throttler to the next within a single request.
  (this.getRequestResponse(context).req as TrackedRequest)[BY_IP] =
    this.reflector.getAllAndOverride<boolean>(THROTTLE_BY_IP, [
      context.getHandler(),
      context.getClass(),
    ]) ?? false;

  return super.handleRequest(request);
}
```

**The problem**: `getTracker(req)` only receives the request. It does not know which route is being called, so it cannot read the decorator. **The solution**: `handleRequest` has the `context` (the route). It reads the metadata with the `Reflector`, **stores it on the request** under a `Symbol` key, then calls the standard guard, which will call `getTracker`.

- **Why a `Symbol`?** A unique key, which cannot collide with a field Express puts on `req`.
- **Why assign on every pass (`?? false`) and not only when it is true?** `handleRequest` is called once per configured throttler. A flag only ever set to `true` could "leak" from one throttler to the next within the same request.

### 3.4 The final key and the limit

The standard `ThrottlerGuard` does the rest:

1. It reads the route's limit (`@Throttle` / `@ThrottleByIp`) or takes the global limit (100).
2. `generateKey(context, tracker, 'default')` = `sha256("<Class>-<method>-default-<tracker>")`. **The route is part of the key**: the quota is **per route**.
3. `storage.increment(key, ttl, limit, …)` → number of requests and `isBlocked`.
4. Blocked → `Retry-After` header then `ThrottlerException` (429). Otherwise → `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` headers, and the request goes through.

The 429 message is `server.rateLimited` (the `errorMessage` option in `app.module.ts`), a code from `ERROR_CODES`: see [../error-codes/README.md](../error-codes/README.md).

## 4. Diagrams

### 4.1 Sequence: `POST /api/auth/login` (`@ThrottleByIp(20)` route)

```mermaid
sequenceDiagram
  autonumber
  participant C as Client
  participant CA as Caddy
  participant EX as Express (trust proxy, session)
  participant G as IdentityThrottlerGuard
  participant TG as ThrottlerGuard (parent)
  participant R as Reflector
  participant ST as Storage (in memory)
  participant AU as AuthGuard
  participant AC as AuthController.login
  participant F as ErrorCodeFilter

  C->>CA: POST /api/auth/login
  CA->>EX: adds X-Forwarded-For = client IP
  EX->>EX: req.ip = client IP, session loaded
  EX->>G: canActivate (inherited)
  G->>TG: canActivate reads the route limit (20)
  TG->>G: handleRequest(context, limit 20, ttl 60 s)
  G->>R: getAllAndOverride(THROTTLE_BY_IP)
  R-->>G: true
  G->>G: req[BY_IP] = true
  G->>TG: super.handleRequest
  TG->>G: getTracker(req)
  G-->>TG: ip:203.0.113.7
  TG->>TG: key = sha256(AuthController-login-default-ip:203.0.113.7)
  TG->>ST: increment(key, 60 s, limit 20)
  ST-->>TG: totalHits, isBlocked
  alt isBlocked (21st try within the minute)
    TG-->>F: ThrottlerException(server.rateLimited)
    F-->>C: 429, message server.rateLimited, Retry-After
  else under the limit
    TG-->>G: true (+ X-RateLimit-* headers)
    G->>AU: next guard (@Public route)
    AU->>AC: login(...)
    AC-->>C: 200 or 401
  end
```

### 4.2 Decision: which tracker?

```mermaid
flowchart TD
  A["Request reaches the guard"] --> H["handleRequest: reads THROTTLE_BY_IP on the method then the class"]
  H --> B{"Does the route have @ThrottleByIp?"}
  B -->|"yes"| IP1["tracker = ip:address"]
  B -->|"no"| S{"Does req.session.userId exist?"}
  S -->|"yes"| U["tracker = user:userId"]
  S -->|"no (anonymous or 2FA pending)"| IP2["tracker = ip:address"]
  IP1 --> ADDR{"Is req.ip available?"}
  IP2 --> ADDR
  ADDR -->|"yes"| K["address = req.ip (via X-Forwarded-For, trust proxy 1)"]
  ADDR -->|"no"| K2["address = socket.remoteAddress, otherwise unknown"]
  U --> KEY["key = sha256(Class-method-default-tracker)"]
  K --> KEY
  K2 --> KEY
  KEY --> LIM{"Requests in the minute > limit?"}
  LIM -->|"yes"| R429["429 server.rateLimited"]
  LIM -->|"no"| OK["Move on to the next guard (AuthGuard)"]
```

## 5. What actually happens?

**Scenario A: two users behind the same address.** Alice and Bob are signed in. All their requests arrive from the Next.js container `172.18.0.5`.

1. Alice calls `GET /api/courses/fr/today`. No `@ThrottleByIp`. `userId = u1` → tracker `user:u1`.
2. Bob calls the same route. Tracker `user:u2`.
3. Different keys → two counters. If Alice makes 100 requests, Bob is not blocked. Before #20, both would have had the key `172.18.0.5` and shared the 100 requests.

**Scenario B: an attacker with several accounts.** They try to guess a 2FA code on `POST /api/auth/2fa/enable` (`@ThrottleByIp(20)`), with 10 accounts.

1. Per account, they would get 20 × 10 = 200 tries per minute.
2. But the route has `@ThrottleByIp`: the key is `ip:<their address>`, whatever the account.
3. On the 21st try of the minute from their machine → `429 server.rateLimited`.

**Scenario C: a route that only sets a limit.** `friends.controller.ts` uses `@Throttle({ default: { limit: 10, ttl: 60_000 } })`, **without** `@ThrottleByIp`. Counting stays **per account** (limit 10). Choosing the IP has to be explicit, so as not to put all the users of the same network (NAT) into a single counter.

## 6. The tests (`identity-throttler.guard.spec.ts`)

They use **real** decorators (`@ThrottleByIp`, `@Throttle`) on a `RouteFixture` class and a **real** `Reflector`. A fake `Reflector` would answer anything and would not catch a misspelled metadata key. Only the `storage` is mocked (`vi.fn()`), to read the **key** it is asked to increment.

| Test | Proves |
|---|---|
| signed in → `user:u1` | we do not count the container IP |
| two users, same IP → different keys | no shared counter |
| no session → `ip:203.0.113.7` | fallback to the address |
| session without `userId` → by IP | a pending 2FA is not an account yet |
| no address → `ip:unknown` | always a key |
| `canActivate`, normal route → key of `user:u1` | the tracker is wired in |
| `canActivate`, anonymous → key of the IP | same |
| two users, same route → two keys | same, on the real key |
| `@ThrottleByIp` route, signed in → key of the IP | **the important regression** (otherwise 5 becomes 5 × N accounts) |
| `@ThrottleByIp` route → limit 5 | the route's limit is kept |
| `@Throttle`-only route → per account | choosing the IP is explicit |
| route with no decorator → limit 100 | the global limit applies |

The e2e tests in [error-codes.e2e-spec.ts](../../../../apps/api/test/error-codes.e2e-spec.ts) also check the real 429: 21st login and 21st sign-up within the minute from the same address.

## 7. Possible oral questions

**Q: Why not keep the default guard (by IP)?**

A: All requests arrive from Caddy or the Next.js container. By IP, the whole platform shared a single counter of 100 per minute.

**Q: Why the user id and not the session id?**

A: On login, the session is regenerated. With the session id, signing in again would reset the counter.

**Q: Why do some routes stay by IP?**

A: They check a secret (password, 2FA code). An attacker can create several accounts; per account, a limit of 20 would become 20 × N. By IP, it is 20 for their machine.

**Q: Why `handleRequest` on top of `getTracker`?**

A: `getTracker` only receives the request, not the route. `handleRequest` has the context: it reads the decorator with the `Reflector` and sets a flag on the request for `getTracker`.

**Q: The IP can be forged with `X-Forwarded-For`, right?**

A: In general, yes. Here, `trust proxy = 1` trusts a single hop, and Caddy is the only entry point: it rewrites that header. So we read the address Caddy saw.

**Q: Is the limit global or per route?**

A: Per route: the key contains the class and method name. 100 requests per minute on each route, for each caller.

**Q: What does the user see when blocked?**

A: A 429 with `message: "server.rateLimited"`. The front end shows « Trop de tentatives. Nouvel essai possible dans une minute ».

**Q: Who wrote `@ThrottleByIp`?**

A: VictorBro, in his PR #21 merged into my #20. I wrote the guard and its tests; in the same PR #21, VictorBro adapted them so the guard reads its `THROTTLE_BY_IP` metadata.

**Q: Does the throttler run before or after authentication?**

A: Before (it is declared in `AppModule`, which Nest scans first; `AuthGuard` is in `AuthModule`). So an anonymous caller who floods is counted on their IP. *(Inferred from Nest's registration order, not tested explicitly.)*

**Q: Where are the counters stored?**

A: In the default `@nestjs/throttler` storage, in the memory of the API process (no `storage` is passed to `ThrottlerModule.forRoot`). With several API instances, each would have its own counters.
