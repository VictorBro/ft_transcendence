# Sign-up, login, sessions and two-factor authentication

> Defence row 10, the Complete 2FA module (Minor, 1 point). It also covers the auth that 2FA sits
> on: sign-up, login, the session, the two global guards and the rate limits.

## In one minute

- **Passwords** are hashed with argon2id (19 MiB of memory, 2 passes, 1 thread). A login with an
  unknown email still runs argon2 on a dummy hash: same time, same `401 auth.invalidCredentials`.
- **A login is a session, not a token.** The cookie `ft.sid` holds only a signed random id. The data
  (`userId`) is in Redis under `sess:<id>`, for 7 days without a request. Logout deletes the key.
- **A new session id at every step:** signup, login, the 2FA code step, 2FA on and off. The old id
  is deleted and its WebSockets closed. This blocks session fixation.
- **Private by default.** `AuthGuard` runs on every route; only `@Public()` routes skip it. It
  re-reads the user from Postgres on each request and puts it on `request.user`.
- **Two global guards, the throttler first.** Signup and every password or code check: 20 a minute
  per IP. Other routes: 100 a minute per account by default (per IP when signed out). Counters are in memory.
- **2FA is TOTP:** SHA-1, 6 digits, a new code every 30 s. Setup stores a secret but turns nothing
  on. Enable needs a valid code, then shows 10 recovery codes once; the database keeps their SHA-256.
- **Login with 2FA has two steps.** Right password: `202` and a session with `pendingUserId`, which
  the guard ignores. Then `POST /api/auth/2fa/verify` with an app code or a recovery code: a new
  session with `userId`. Turning 2FA off asks for the password again.

## Words to know

| Word             | Simple meaning                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------ |
| Session fixation | An attack: plant a known session id in a browser before the login, use it after.           |
| Guard            | A NestJS class that runs before a route and says yes (go on) or no (an error).             |
| Metadata         | A label a decorator sticks on a route or a class. Nest's `Reflector` reads it later.       |
| argon2id         | A password hash that is slow and needs much memory on purpose, so guessing costs a lot.    |
| TOTP             | Phone and server share a secret. Both compute a 6-digit code from it and the current time. |

## How it works

### 1. Sign-up

All routes are in [auth.controller.ts](../../../../apps/api/src/auth/auth.controller.ts). The
`/signup` form and the API check the same rules from `@ft/shared`: display name 3 to 32 letters,
digits, `.`, `_` or `-`; password 12 to 128 characters with a lowercase letter, an uppercase letter
and a digit ([user.ts](../../../../packages/shared/src/schemas/user.ts#L24-L58)).
`POST /api/auth/signup` hashes the password, lower-cases the email and inserts the row. A duplicate
email or display name breaks a unique index (Prisma `P2002`): `409 auth.identityTaken`. Then a
session starts: `201`, the user and the cookie.

### 2. Login, from the form to the cookie

1. [login-form.tsx](../../../../apps/web/app/%5Blocale%5D/%28main%29/login/login-form.tsx) checks
   `LoginSchema`, the API's own schema. `method="post"` keeps the password out of the URL if Enter
   is pressed before JavaScript loads.
2. `logIn()` in [auth-client.ts](../../../../apps/web/lib/auth-client.ts) sends
   `POST /api/auth/login` from the browser, same origin. Caddy forwards it to `api:3001`.
3. The throttler counts `ip:<address>`, `AuthGuard` lets the `@Public` route pass, the pipe checks
   the body.
4. `validateCredentials` finds the email in lower case and runs `argon2.verify`. An unknown email is
   verified against `DUMMY_HASH`, so it takes as long as a real one
   ([auth.service.ts](../../../../apps/api/src/auth/auth.service.ts#L13-L25)).
5. The controller starts a full or a pending session. `@Res({ passthrough: true })` lets it set
   `202` and still return a body ([auth.controller.ts](../../../../apps/api/src/auth/auth.controller.ts#L143-L152)):

```ts
    if (twoFactorEnabled) {
      this.sockets.closeSession(await startPendingSession(request, user.id));
      // ...
      response.status(HttpStatus.ACCEPTED);
      return { twoFactorRequired: true };
    }

    this.sockets.closeSession(await startSession(request, user.id));
    return user;
```

6. `startSession` calls `regenerate()`: a new id, `userId` written, saved as `sess:<new id>`.
   `express-session` adds `Set-Cookie: ft.sid=...` to the `200`. The form then opens `/learn`.

### 3. The session: cookie and Redis

[app.setup.ts](../../../../apps/api/src/app.setup.ts#L79-L95) sets up `express-session` with a
`connect-redis` store:

- Cookie `ft.sid`: the id, signed with `SESSION_SECRET` (the API refuses to start under 32
  characters). `httpOnly`: page JavaScript cannot read it. `sameSite: 'lax'`: most cross-site
  requests do not carry it. `secure` in production: HTTPS only.
- Redis key `sess:<id>`, value like `{"cookie":{...},"userId":"..."}`. `saveUninitialized: false`:
  an anonymous visitor gets no session and no cookie.
- `rolling: true` with `maxAge` 7 days: each request restarts the 7 days, in the cookie and in the
  Redis TTL. It is an idle timeout. The WebSocket handshake runs the same middleware.

`express-session` works with callbacks. `regenerate()` wraps them in a `Promise`, so the controller
can `await` them: the reply leaves only once Redis holds the new session
([auth.controller.ts](../../../../apps/api/src/auth/auth.controller.ts#L59-L77)):

```ts
function regenerate(request: Request, assign: () => void): Promise<string> {
  const replaced = request.sessionID;
  return new Promise((resolve, reject) => {
    request.session.regenerate((error) => {
      if (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
        return;
      }
      assign();
      request.session.save((saveError) => {
        // ...
        resolve(replaced);
      });
    });
  });
}
```

- `session.regenerate` deletes the old Redis key and makes an empty session with a new id.
  `assign()` writes `userId` (or `pendingUserId`); `save` writes it to Redis.
- `reject(...)` makes the `await` throw, so the error reaches Nest's error filter:
  `500 server.unexpected`. A store may report a bare string, so it is wrapped in an `Error` first.
  The `return` after it matters: `reject` does not stop the function, and without `return`,
  `assign()` and `save()` would still run on a failed session.
- It resolves with the **old** id. The caller passes it to `sockets.closeSession()`.

**Logout** (`@Public`, so an expired session is not a `401`): `session.destroy()` deletes the key,
then the old id's sockets close, then `clearCookie('ft.sid')`, `204`. If Redis fails, the same
`Promise` pattern rejects: `500 server.unexpected`, cookie kept, sockets open. The session may still
work, so a `204` would be a lie ([auth.controller.ts](../../../../apps/api/src/auth/auth.controller.ts#L246-L270)).

### 4. Private by default: `AuthGuard`, `@Public`, `@CurrentUser`

`AuthModule` registers `{ provide: APP_GUARD, useClass: AuthGuard }`: it runs on every route
([auth.module.ts](../../../../apps/api/src/auth/auth.module.ts#L13)). The decorators
([auth.decorators.ts](../../../../apps/api/src/auth/auth.decorators.ts#L5-L13)):

```ts
export const IS_PUBLIC = 'auth:public';
// ...
export const Public = () => SetMetadata(IS_PUBLIC, true);
// ...
export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  return context.switchToHttp().getRequest<Request & { user?: SessionUser }>().user;
});
```

The guard ([auth.guard.ts](../../../../apps/api/src/auth/auth.guard.ts#L21-L47)):

1. `reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()])`
   reads the label (`'auth:public'` is just the key string) on the method, then on the class, and
   returns the first value found. `true`: pass. Public: signup, login, `2fa/verify`, logout, and
   `/api/health` (on its whole class).
2. No `request.session.userId`: `401 auth.sessionRequired`.
3. `findById(userId)` re-reads the user. Gone: destroy the session, same `401`.
4. `request.user = user`. `createParamDecorator` turns a small function into a parameter
   decorator. For `@CurrentUser()`, Nest calls that function while it builds the method's
   arguments, after the guards, and passes in what it returns: `request.user`.

### 5. Two global guards and the rate limits

`AppModule` registers `IdentityThrottlerGuard` as `APP_GUARD`: one throttler, a 60 s window,
`errorMessage: 'server.rateLimited'` ([app.module.ts](../../../../apps/api/src/app.module.ts#L29-L47)).
Nest scans `AppModule` before the modules it imports, so the throttler is registered first and runs
first. Over the limit: `429 server.rateLimited`. Each route has its own counter.

| Limit (env variable)      | Default | Counted per                                         |
| ------------------------- | ------- | --------------------------------------------------- |
| `RATE_LIMIT_PER_MINUTE`   | 100     | account, or IP when signed out                      |
| `SIGNUP_LIMIT_PER_MINUTE` | 20      | IP: signup                                          |
| `LOGIN_LIMIT_PER_MINUTE`  | 20      | IP: login, `2fa/verify`, `2fa/enable`, `DELETE 2fa` |

[throttle-by-ip.decorator.ts](../../../../apps/api/src/throttler/throttle-by-ip.decorator.ts#L10-L23)

```ts
export const THROTTLE_BY_IP = 'throttle:by-ip';
// ...
export function ThrottleByIp(limit: number, ttl = 60_000) {
  return applyDecorators(Throttle({ default: { limit, ttl } }), SetMetadata(THROTTLE_BY_IP, true));
}
```

- `getTracker` picks the key: `ip:<address>` on a `@ThrottleByIp` route, else `user:<userId>`, or
  `ip:<address>` when signed out ([identity-throttler.guard.ts](../../../../apps/api/src/throttler/identity-throttler.guard.ts#L36-L46)).
  It reads `req.session.userId` itself, so it needs nothing from `AuthGuard`.
- `getTracker` gets only the request, so `handleRequest` first copies the label onto it:
  `getAllAndOverride<boolean>(THROTTLE_BY_IP, [...]) ?? false`. No label gives `undefined`, and
  `?? false` makes it `false`. Written on every pass, a `true` cannot leak to the next throttler.
- `'throttle:by-ip'` is our own key. The library's key is built from the throttler's name and is
  not exported, so reading it could break without a sign.

**The real visitor IP.** Caddy, the reverse proxy in front, talks plain HTTP to the API and adds
`X-Forwarded-For` and `X-Forwarded-Proto`. With `set('trust proxy', 1)`
([app.setup.ts](../../../../apps/api/src/app.setup.ts#L65)) Express trusts one hop: `req.ip` is the
**right-most** `X-Forwarded-For` entry, the one Caddy wrote, and `req.secure` is true, so the
`secure` cookie is sent. Caddy is the only way in and rewrites that header. Next.js server renders
pass the visitor's header on unchanged ([lib/api.ts](../../../../apps/web/lib/api.ts#L103-L108)):
appending would make the web container the right-most entry, one key for all anonymous visitors.

### 6. Two-factor authentication

**Setup** (`POST /api/auth/2fa/setup`). A new 20-byte secret goes to `User.totpSecret` through an
`updateMany` whose `WHERE` has `totpEnabledAt: null` (`null` means off). If 2FA is on, nothing
matches: `409 twoFactor.alreadyEnabled`. It returns `{ secret, otpauthUri, qrDataUrl }`, issuer
`ft_transcendence`, the email as label. The server draws the QR (`qrcode-generator`) as a
`data:image/gif;base64,...` URL, an image inside a string. The page also shows the secret as text ([two-factor.service.ts](../../../../apps/api/src/auth/two-factor.service.ts#L83-L102)).

**Enable** (`POST /api/auth/2fa/enable`, a 6-digit code). A code is valid in the current 30 s step
or one either side (`VALIDATION_WINDOW = 1`). `totpEnabledAt` is set only `WHERE` the secret is
still the one checked and 2FA is still off. One transaction then replaces the `RecoveryCode` rows with 10
new ones: 20 characters from `abcdefghjkmnpqrstuvwxyz23456789` (no `i`, `l`, `o`, `0`, `1`), shown
as `xxxxx-xxxxx-xxxxx-xxxxx`. The table stores only their SHA-256 hex digest. This reply is the only
time the codes are sent. Then `rotateSession`: a new id, the old id's sockets closed.

**Login with 2FA on:**

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    participant R as Redis
    participant P as Postgres
    B->>A: POST /api/auth/login {email, password}
    A->>P: find user, argon2.verify
    A->>R: regenerate, new key with pendingUserId
    A-->>B: 202 {twoFactorRequired: true}, Set-Cookie ft.sid
    Note over B: the form switches to Authentication code
    B->>A: POST /api/auth/2fa/verify {code}
    A->>R: read pendingUserId
    alt six digits
        A->>A: TOTP check, window of 1 step
    else recovery code
        A->>P: mark one unused matching code as used
    end
    A->>R: regenerate, new key with userId
    A-->>B: 200 user, Set-Cookie ft.sid
```

- Mid-login, `GET /api/auth/me` is `401`: the guard reads only `userId`.
- One field takes both kinds. `SecondFactorSchema` accepts 6 digits or a recovery code (spaces and
  hyphens removed, lower case, 20 letters or digits)
  ([two-factor.ts](../../../../packages/shared/src/schemas/two-factor.ts#L35-L37)).
- `verifySecondFactor` accepts 6 digits that pass the TOTP check. Otherwise one `updateMany` sets
  `usedAt` on the row `WHERE userId, codeHash = digest(code), usedAt: null`; `count > 0` means it worked
  ([two-factor.service.ts](../../../../apps/api/src/auth/two-factor.service.ts#L149-L189)).
- No pending login: `401 auth.passwordFirst`. Wrong code: `401 twoFactor.invalidCode`.

**Disable** (`DELETE /api/auth/2fa`, the password). argon2 checks it: a wrong one is `401
auth.incorrectPassword`. One transaction sets `totpSecret` and `totpEnabledAt` to `null` and deletes
the recovery codes. Then `rotateSession` and `204`. Turning it on again starts with a new secret.
`rotateSession` logs a warning instead of throwing. On enable, 2FA is already on in the database and
the reply holds the only copy of the recovery codes: they must reach the user.

### Error codes

The API answers with a code, never a sentence. The browser translates it.

| Code                       | Status | When                                              |
| -------------------------- | ------ | ------------------------------------------------- |
| `auth.identityTaken`       | 409    | signup: email or display name already used        |
| `auth.invalidCredentials`  | 401    | login: unknown email or wrong password, same code |
| `auth.sessionRequired`     | 401    | `AuthGuard`: no `userId`, or the user is gone     |
| `auth.passwordFirst`       | 401    | `2fa/verify` with no pending login                |
| `twoFactor.invalidCode`    | 401    | wrong code on `2fa/verify` or `2fa/enable`        |
| `twoFactor.setupFirst`     | 400    | `2fa/enable` before `2fa/setup`                   |
| `twoFactor.alreadyEnabled` | 409    | `2fa/setup` or `2fa/enable` while 2FA is on       |
| `auth.incorrectPassword`   | 401    | `DELETE 2fa` with a wrong password                |

## Why we built it this way

**Why sessions and not JWT?** Logout deletes the Redis key and the session is dead at once; a JWT
stays valid until it expires. The "code still owed" state has a server-side home (`pendingUserId`)
([05-auth-and-users.md](../../../api/05-auth-and-users.md#sessions-and-cookies-vs-tokens)).

**Why Redis for sessions, and not RAM or Postgres?** In RAM, an API restart would log everyone out.
Sessions are hot and short-lived, and Redis deletes a key when its TTL ends: no cleanup job. Its
append-only file keeps them across a Redis restart
([product.md](../../../architecture/product.md#4-redis-what-it-holds), [compose.yml](../../../../compose.yml#L169-L171)).

**Why a new session id at each step, and on 2FA on or off?** With the same id, an id planted before
the login would still be valid after it. A 2FA change is a privilege change: any id seen before it
becomes worthless, and its sockets close ([auth.controller.ts](../../../../apps/api/src/auth/auth.controller.ts#L52-L58)).

**Why one global guard with `@Public()`, not a guard on each route?** With the opposite default, a
forgotten route is open; here it is closed. Re-reading the user means a deleted account loses access
on its next request ([auth.guard.ts](../../../../apps/api/src/auth/auth.guard.ts#L10-L13)).

**Why the throttler before `AuthGuard`?** Its counters are in memory; `AuthGuard` reads Postgres. A
flood gets `429` before any database read, and requests `AuthGuard` would refuse are counted too
([02-boot-and-request-flow.md](../../../api/02-boot-and-request-flow.md#global-guards)).

**Why per IP on the secret routes, per account elsewhere?** Per account, an attacker with N accounts
gets N budgets to guess with; per IP, one machine gets one. Elsewhere many users can share one
address (on one machine, every browser reaches the API as the docker gateway), so per account keeps
one user from using up everyone's budget ([throttle-by-ip.decorator.ts](../../../../apps/api/src/throttler/throttle-by-ip.decorator.ts#L12-L20)).

**Why `pendingUserId` and `202`, not `userId` with a flag?** The guard reads only `userId`, so a
half-finished login can never pass it by accident. `202` means "accepted, not finished", and its
body holds no user ([session.d.ts](../../../../apps/api/src/auth/session.d.ts#L4-L14)).

**Why SHA-256 for recovery codes and argon2 for passwords?** People choose passwords, so they need a
slow hash. Recovery codes are random (20 characters from 31, about 99 bits). A digest lets a login
find one with an indexed lookup, not 10 argon2 checks ([schema.prisma](../../../../apps/api/prisma/schema.prisma#L53-L67)).

**Why setup then enable, and the password to turn it off?** A real code must prove the app works
before the factor is required, so a bad scan locks nobody out. A browser left open must not remove a
factor: setup and enable answer `409` while 2FA is on, and changing authenticator means turning it
off with the password first ([auth.controller.ts](../../../../apps/api/src/auth/auth.controller.ts#L237-L241)).

## Show it at the defence

A new account and an authenticator app on a phone. DevTools on the Console tab. The code routes
allow 20 tries a minute per IP: if the page says "Too many attempts. Try again in a minute", wait.

1. `make run` (or `make all`). Open the address it prints, `https://localhost` (another port, such
   as `https://localhost:8443`, if 443 was taken). Swagger lists the routes at `/api/docs`, under `auth`.
2. `curl -k https://localhost/api/auth/me` gives
   `{"message":"auth.sessionRequired","error":"Unauthorized","statusCode":401}`.
3. Sign up at `/en/signup`; you land on `/en/onboarding`. DevTools, Application, Cookies: `ft.sid`
   is HttpOnly, Secure, SameSite Lax.
4. Optional: `docker compose exec redis redis-cli --scan --pattern 'sess:*'`, then
   `docker compose exec redis redis-cli TTL sess:<id>`: at most 604800 seconds (7 days).
5. `/en/profile`, **Security**, **Two factor authentication**: "Two factor authentication is off."
   **Set up**: "Scan this code", the QR, and the key as text. The app shows `ft_transcendence`.
6. `000000` in **Code from your app**, **Turn on**: "That code is not valid". 2FA stays off.
7. The app's code, **Turn on**: "Save your recovery codes", 10 codes. Copy two. **I have saved
   them**: "Two factor authentication is on. 10 recovery codes left."
8. `make shell SERVICE=db`, then
   `psql -U ft -d ft_transcendence -c 'select "codeHash", "usedAt" from "RecoveryCode";'`:
   64-character hashes, not the codes.
9. Header menu, **Sign out**. Sign in at `/en/login`: "Enter the six digit code from your
   authenticator app, or one of your recovery codes." In a new tab, `/api/auth/me` is `401`.
10. The app's code in **Authentication code**, **Verify**: signed in. Sign out and in again with a
    recovery code (hyphens or not): it works, and `/en/settings/2fa` says "9 recovery codes left."
    Sign out and in with the same code: "That code is not valid".
11. Sign in with the app. In **Confirm your password to turn it off**, a wrong password, **Turn
    off**: "Incorrect password". The right one: "Two factor authentication is off." Sign out and
    in: password only.

## Tests

| File | What it proves |
| --- | --- |
| [auth.service.spec.ts](../../../../apps/api/src/auth/auth.service.spec.ts) | argon2id hash stored, never returned; email lower-cased; `P2002` gives `409`; unknown email and wrong password get the same message |
| [auth.guard.spec.ts](../../../../apps/api/src/auth/auth.guard.spec.ts) | `@Public` passes with no session; no session is `401`; the user is attached; a session whose user is gone is destroyed |
| [auth.controller.spec.ts](../../../../apps/api/src/auth/auth.controller.spec.ts) | Logout clears the cookie only after the destroy, and fails if the store fails; new id and old sockets closed on every step and 2FA change; codes returned even if rotation fails |
| [two-factor.service.spec.ts](../../../../apps/api/src/auth/two-factor.service.spec.ts) | Setup turns nothing on; `409` while on; wrong code refused; a secret replaced after the check turns nothing on; two confirmations at once issue one set; a spent recovery code refused |
| [identity-throttler.guard.spec.ts](../../../../apps/api/src/throttler/identity-throttler.guard.spec.ts) | Keyed on the user when signed in; two users behind one IP get two keys; `@ThrottleByIp` counts per address even when signed in |
| [auth.e2e-spec.ts](../../../../apps/api/test/auth.e2e-spec.ts), [two-factor.e2e-spec.ts](../../../../apps/api/test/two-factor.e2e-spec.ts), [gateway.e2e-spec.ts](../../../../apps/api/test/gateway.e2e-spec.ts) | Real Postgres and Redis: httpOnly cookie, new id on login, no access after logout; the whole 2FA flow with `202`, `/me` `401` mid-login, a recovery code once; a 2FA change closes the old socket |
| [e2e/tests/auth.spec.ts](../../../../e2e/tests/auth.spec.ts) | In a browser: sign up, sign out, sign in, enrol in 2FA and sign in with a code |

- This part's unit tests, no database: `pnpm --filter @ft/api exec vitest run src/auth src/throttler`
- All unit tests: `make test`. API tests on real Postgres and Redis: `make ci`. Browser: `make test-e2e`.

## Questions an evaluator may ask

**Where does a user type a recovery code?** In the same **Authentication code** field as the app
code. That second form has its own React `key`, so React never reuses the password input for it.

**How does `2fa/verify` know who is logging in?** The `202` set a cookie for a session holding
`pendingUserId`. The browser sends that cookie back with the code.

**Can two logins spend one recovery code at the same time?** No. One `updateMany` matches `usedAt: null`
and sets `usedAt` in the same statement; only one of the two can match.

**What if the phone's clock is a little off?** The server accepts the current 30 s step and one either side.

**Why is `2fa/enable` limited per IP when it needs a session?** It still checks a secret. A stolen
cookie must not become a way to guess codes.

**Why does the browser call the auth routes itself, not the Next.js server?** The API's reply sets
the cookie. Page and API share one origin behind Caddy, so the browser receives it directly.

**Why are the throttler counters in memory, and how would this run on two API instances?** The API
runs one instance by design, so one process sees every request. With two, sessions are already in
Redis; the counters would move to a Redis storage, and Socket.IO would use its Redis adapter.

**Why `otpauth` and `qrcode-generator`?** `otpauth` has one dependency (`otplib` has six), and
`qrcode` would pull `yargs` into the runtime image ([versions.md](../../../operations/versions.md)).

## Go deeper

- [modules/two-factor-auth.md](../../../modules/two-factor-auth.md): the full demo and the test list.
- [api/05-auth-and-users.md](../../../api/05-auth-and-users.md): every auth file, line by line.
- [api/02-boot-and-request-flow.md](../../../api/02-boot-and-request-flow.md#the-life-of-a-request-post-apiauthlogin): one login request through every layer.
- [api/03-infrastructure.md](../../../api/03-infrastructure.md): the `throttler/` section.
- [web/05-account-pages.md](../../../web/05-account-pages.md): the login form and the 2FA panel.
