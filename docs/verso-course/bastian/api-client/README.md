# The API client of the web app

> PR **#57** (issue #45: a generic API client), and two fixes in **#192** (a longer server timeout and
> `keepalive 4s` in Caddy).
> Every request from the web app to the NestJS API goes through two small modules: one for the
> **browser** (`api-client.ts`), one for the **Next.js server** (`api.ts`).

---

## 1. What it is for

Before #57, each feature wrote its own `fetch`: its own headers, its own error handling, and the answer
was trusted with `as SessionUser` without checking it. #57 made **one** way to call the API from each
side, and every answer is **checked with a Zod schema** from `@ft/shared`.

| Side | Module | Used by | Result type |
| --- | --- | --- | --- |
| Browser (client components) | `lib/api/api-client.ts`: `clientGet`, `clientPost`, `clientPut`, `clientPatch`, `clientDelete` | forms, the lesson player, the pickers | `ApiResult<T>` = `{ ok: true, data }` or `{ ok: false, code, status }` |
| Next.js server (server components) | `lib/api/api.ts`: `apiGet` (and `fetchSession`) | pages that render data | `BaseResult<T>` = `ok` with data, `signed-out`, or `unavailable` with a reason |

Two rules hold on both sides:

- **No exceptions for HTTP problems.** A 4xx, a 5xx, a network failure, broken JSON or a wrong shape
  all become a value the caller must look at. TypeScript forces the caller to check `ok` / `status`
  before touching `data`.
- **Codes, not sentences.** A browser failure carries a code like `auth.invalidCredentials`. The
  component turns it into text in the reader's language (`useErrorMessage`).

### Technical words

| Word | Plain meaning |
| --- | --- |
| **Zod schema** | A description of a data shape that can check a value at run time: `schema.safeParse(value)`. |
| **`safeParseAsync`** | The version that also runs async checks; it returns `{ success, data }` instead of throwing. |
| **Discriminated union** | A type that is one of several shapes, told apart by one field (`ok` or `status`). |
| **Same-origin** | The page and the API share one address (Caddy serves both), so the browser sends the session cookie by itself. |
| **SSR** | Server-side rendering: Next.js builds the HTML on the server. |
| **Internal network** | The Docker network between containers. The Next.js server calls `http://api:3001` directly, not through Caddy. |
| **`X-Forwarded-For`** | A header that carries the visitor's IP through proxies. The API uses it for rate limits. |
| **Reverse proxy** | Caddy, in front: it receives every request and passes it to `web` or `api`. |
| **Keep-alive** | Reusing one TCP connection for several HTTP requests. |
| **502 Bad Gateway** | What a proxy answers when the server behind it failed to reply. |
| **`FormData`** | A browser object for a file upload; it sets its own `Content-Type` with a boundary. |

---

## 2. The files

| File | Role | Author |
| --- | --- | --- |
| [apps/web/lib/api/api-client.ts](../../../../apps/web/lib/api/api-client.ts) | The browser client: `send`, `readCode`, `clientGet` … `clientDelete`, `ApiResult`. | mine (#57), unchanged since |
| [apps/web/lib/api/api-client.test.ts](../../../../apps/web/lib/api/api-client.test.ts) | Its tests. | mine (#57) |
| [apps/web/lib/api/api.ts](../../../../apps/web/lib/api/api.ts) | The server client. | **created by Victor** (#2), the "three answers" idea and the session fetch from Victor (#5) and Endrit (#20). **Mine (#57):** `BaseResult<T>`, the generic `fetchJson`, `apiGet`, `fetchWithRequestHeaderAndIP` (moved here from `session.ts`), `fetchSession` as a call of `fetchJson`. **Mine (#192):** `DEFAULT_TIMEOUT_MS` 2 s → 10 s, `HEALTH_TIMEOUT_MS`. **Not mine:** `FindResult`, `apiFind` and the 404 branch (Anaïs, #104), `settle` (Victor, #200). |
| [apps/web/lib/api/api.test.ts](../../../../apps/web/lib/api/api.test.ts) | Its tests. | many authors; mine: the `apiGet` tests (#57) and "keeps a successful session when the API takes longer than two seconds" (#192) |
| [apps/web/lib/auth/auth-client.ts](../../../../apps/web/lib/auth/auth-client.ts) | Sign-up, log-in, 2FA, profile, avatar calls. | created by Victor (#5), touched by Luca and Anaïs. **Mine (#57):** rewritten on top of `clientPost`/`clientPatch`/`clientDelete` with a schema for each answer; the old private `send` and `readCode` moved to `api-client.ts`. |
| [apps/web/lib/auth/session.ts](../../../../apps/web/lib/auth/session.ts) | `loadSession`, `currentUser`, `requireUser`. | created by Victor (#5), Endrit (#20). **Mine (#57):** `loadSession` now calls `fetchWithRequestHeaderAndIP(fetchSession)`; `data` instead of `user`. |
| [two-factor-panel.tsx](../../../../apps/web/app/%5Blocale%5D/%28main%29/settings/2fa/two-factor-panel.tsx) | The 2FA settings. | not mine (Luca, Victor, Endrit); mine (#57): `loadStatus` uses `clientGet(TwoFactorStatusSchema, ...)` |
| [infra/caddy/Caddyfile](../../../../infra/caddy/Caddyfile), [infra/caddy/Caddyfile.prod](../../../../infra/caddy/Caddyfile.prod) | The reverse proxy. | Victor's files; mine (#192): `transport http { keepalive 4s }` on the `/api` and `/ws` routes |

---

## 3. The code, piece by piece

### 3.1 The browser side: `send`

In plain words: build the request, send it with the cookie, read the JSON, and turn every possible
outcome into an `ApiResult`. Check the shape with the schema before returning `ok: true`.

```ts
// apps/web/lib/api/api-client.ts
export type ApiResult<T> = { ok: true; data: T } | { ok: false; code: string; status: number };

export async function send<Schema extends z.ZodType>(
  schema: Schema, path: string, init: RequestInit = {}, params: Record<string, string> = {},
): Promise<ApiResult<z.infer<Schema>>> {
  if (path.includes('?')) return { ok: false, code: 'server.unexpected', status: 400 };

  let response: Response;
  try {
    const query = new URLSearchParams(params).toString();
    const headers = new Headers({ accept: 'application/json' });
    const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
    if (init.body !== undefined && !isFormData) headers.set('content-type', 'application/json');
    new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    response = await fetch(path + (query ? `?${query}` : ''), { ...init, credentials: 'same-origin', headers });
  } catch {
    return { ok: false, code: 'network.unreachable', status: 0 };
  }

  let body: unknown;
  if (response.status !== 204) {
    try { body = await response.json(); }
    catch { return { ok: false, code: 'server.unexpected', status: response.status }; }
  }
  if (!response.ok) return { ok: false, code: readCode(body) ?? 'server.unexpected', status: response.status };
  try {
    const parsed = await schema.safeParseAsync(body);
    if (parsed.success) return { ok: true, data: parsed.data };
  } catch { /* async validators may throw */ }
  return { ok: false, code: 'server.unexpected', status: response.status };
}
```

Step by step:

| Outcome | Result |
| --- | --- |
| The path already has a `?` | `server.unexpected`, 400. Query parameters must go in `params`, so they are always encoded. |
| `fetch` throws (offline, DNS, refused) | `network.unreachable`, status **0** |
| Body is not JSON (and not 204) | `server.unexpected` |
| HTTP error (4xx, 5xx) | the API's code from `message` (`readCode`), else `server.unexpected` |
| 2xx but the shape is wrong | `server.unexpected`. A wrong answer is never passed on as data. |
| 2xx and the shape is right | `{ ok: true, data }`, typed from the schema |

- **204 No Content.** There is no body, so `body` stays `undefined`. Use `z.void()` as the schema;
  any other schema refuses `undefined`, so a 204 where data was expected is an error.
- **Headers.** `Content-Type: application/json` only when there is a body and it is not `FormData`
  (the browser must set the multipart boundary itself, or the upload cannot be parsed). Caller headers
  are copied **on top** (the second commit of #57: "preserve all supported headers").
- **`credentials: 'same-origin'`**: the session cookie goes with the request.

`readCode` reads what NestJS sends: `message` is a string, or an array of codes for a Zod validation
failure (the first is enough):

```ts
// apps/web/lib/api/api-client.ts
export function readCode(body: unknown): string | null {
  if (typeof body === 'object' && body !== null && 'message' in body) {
    const { message } = body as { message: unknown };
    if (typeof message === 'string') return message;
    if (Array.isArray(message) && typeof message[0] === 'string') return message[0];
  }
  return null;
}
```

The five helpers only set the method and serialise the body:

```ts
// apps/web/lib/api/api-client.ts
export function clientPost<Schema extends z.ZodType>(schema: Schema, path: string, body?: unknown, params = {}) {
  return send(schema, path, { method: 'POST', body: serializeBody(body) }, params);
}
```

`serializeBody` leaves `undefined` (no body) and `FormData` as they are, and `JSON.stringify`s the rest.

### 3.2 What changed for the callers (`auth-client.ts`)

Before #57, `logIn` had its own `fetch` and returned `body as SessionUser`, trusting the server. After:

```ts
// apps/web/lib/auth/auth-client.ts
const LoginResponseSchema = z.union([SessionUserSchema, TwoFactorRequiredSchema]);

export async function logIn(input: unknown): Promise<LoginResult> {
  const result = await clientPost(LoginResponseSchema, '/api/auth/login', input);
  if (!result.ok) return result;
  return 'twoFactorRequired' in result.data ? { ok: 'twoFactor' } : { ok: true, data: result.data };
}

export async function logOut(): Promise<ApiResult<void>> {
  return clientPost(EmptyResponseSchema, '/api/auth/logout');      // z.void(): a 204
}
```

Every call names the schema of its answer: `SessionUserSchema`, `TwoFactorSetupSchema`,
`RecoveryCodesSchema`, `z.void()`. The 2FA panel's `loadStatus` went from a raw `fetch` with
`as TwoFactorStatus` to `clientGet(TwoFactorStatusSchema, '/api/auth/2fa')`.

### 3.3 The server side: three answers, generic

In plain words: a server page must tell apart "the API said you are not signed in" (401) from "the API
did not answer properly" (429, 5xx, timeout). The first redirects to `/login`; the second must **not**,
or a restart would log everybody out. That idea was already in `fetchSession` (Victor #5, Endrit #20).
#57 made it **generic**, for any endpoint and any schema:

```ts
// apps/web/lib/api/api.ts
export type BaseResult<T> =
  | { status: 'ok'; data: T }
  | { status: 'signed-out' }
  | { status: 'unavailable'; reason: string };

export type SessionResult = BaseResult<SessionUser>;
```

```ts
// apps/web/lib/api/api.ts (fetchJson, simplified)
const url = new URL(buildApiUrl(baseUrl, apiPath));
new URLSearchParams(urlParams).forEach((value, key) => url.searchParams.set(key, value));
const response = await fetchImpl(url.toString(), {
  cache: 'no-store',                                   // never cache someone's data
  headers: { accept: 'application/json', ...(cookie ? { cookie } : {}),
             ...(forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}) },
  signal: AbortSignal.timeout(timeoutMs),
});
if (response.status === 401) return { status: 'signed-out' };
// ... (404 → not-found when asked: Anaïs, #104)
if (response.status === 204) return { status: 'unavailable', reason: 'the API returned an empty payload' };
if (!response.ok) return { status: 'unavailable', reason: `the API answered HTTP ${response.status}` };
const parsed = await schema.safeParseAsync(await response.json());
if (!parsed.success) return { status: 'unavailable', reason: 'the API returned an unexpected payload' };
return { status: 'ok', data: parsed.data };
// catch → { status: 'unavailable', reason: describeFetchError(error) }
```

`fetchSession` became one line: `return fetchJson(SessionUserSchema, SESSION_PATH, options)`.

### 3.4 Forwarding the cookie and the visitor's IP

The browser's cookie does not reach the internal request by itself: the Next.js server must copy it.
And the API rate-limits by IP, so the real visitor IP must be passed on. This code was in
`loadSession`; #57 moved it into a reusable wrapper:

```ts
// apps/web/lib/api/api.ts
export async function fetchWithRequestHeaderAndIP<R>(fetcher: (options: FetchSessionOptions) => Promise<R>): Promise<R> {
  const store = await cookies();
  const cookie = store.getAll().map(({ name, value }) => `${name}=${value}`).join('; ');
  const forwardedFor = (await headers()).get('x-forwarded-for');   // passed through unchanged
  return fetcher({ baseUrl: process.env.API_INTERNAL_URL, cookie, forwardedFor: forwardedFor ?? undefined });
}

export async function apiGet<Schema extends z.ZodType>(schema: Schema, apiPath: string, urlParams = {}) {
  return fetchWithRequestHeaderAndIP((options) => fetchJson(schema, apiPath, options, urlParams));
}
```

Why "unchanged": the API trusts one proxy and takes the **right-most** `X-Forwarded-For` entry.
Appending the web container's address would make every visitor look like the web container, all in one
rate-limit bucket. (The comment explaining this was written before #57; I moved it with the code.)

Every server page now reads data the same way, for example `loadToday` (part 6):
`apiGet(TodaySchema, \`/api/courses/${lang}/today\`)`.

### 3.5 #192: a longer timeout, and `keepalive 4s`

Both came from flaky e2e runs while building the lesson player.

**Timeout.** `fetchJson` gave up after 2 s. Under load (three browsers in CI), a page render could wait
longer for a busy API and show an error page although the request would have succeeded. The default is
now 10 s; only the health ping keeps 2 s.

```ts
// apps/web/lib/api/api.ts
// Page renders need room for a busy API; a two-second cutoff turns brief load
// spikes into an error page even when the request would complete successfully.
export const DEFAULT_TIMEOUT_MS = 10_000;
const HEALTH_TIMEOUT_MS = 2_000;
```

The test starts a real HTTP server that answers after 2.5 s and checks the session is still `ok`.

**`keepalive 4s`.** Node.js closes an idle keep-alive connection after **5 s**. Caddy kept idle
connections longer. Sometimes Caddy reused a socket at the exact moment Node closed it: the request was
lost and the browser got a **502** (seen on POSTs). Telling Caddy to drop idle connections after 4 s, before
Node does, removes that race:

```caddy
# infra/caddy/Caddyfile
handle @api {
	reverse_proxy api:3001 {
		# Retire idle connections before Node's 5s keep-alive timeout.
		# Reusing a socket Node is closing can turn a POST into a 502.
		transport http {
			keepalive 4s
		}
	}
}
```

The same block is on `/ws` and in `Caddyfile.prod`. (On the server, the new `Caddyfile.prod` must be
copied and Caddy reloaded: see `docs/DEPLOYMENT.md`.)

---

## 4. Diagrams

### 4.1 Who calls what

```mermaid
flowchart LR
  subgraph browser["Browser"]
    CC["client components<br/>(forms, player, pickers)"] --> AC["api-client.ts<br/>clientGet/Post/Put/Patch/Delete"]
    AUTH["auth-client.ts"] --> AC
  end
  subgraph next["Next.js server (web container)"]
    SC["server components<br/>(pages)"] --> AG["api.ts apiGet / apiFind"]
    SES["session.ts loadSession"] --> FS["api.ts fetchSession"]
    AG --> FW["fetchWithRequestHeaderAndIP"]
    SES --> FW
    FW --> FJ["fetchJson + Zod"]
    FS --> FJ
  end
  CADDY["Caddy :443<br/>keepalive 4s to api"]
  API[("NestJS api:3001")]
  AC -->|"same-origin /api/..."| CADDY
  CADDY --> API
  FJ -->|"http://api:3001 internal"| API
```

### 4.2 One browser call, every outcome

```mermaid
flowchart TD
  A["send(schema, path, init)"] --> Q{"path has '?'"}
  Q -->|"yes"| E1["server.unexpected / 400"]
  Q -->|"no"| F["fetch, same-origin"]
  F -->|"throws"| E2["network.unreachable / 0"]
  F --> S{"status 204?"}
  S -->|"no"| J{"JSON parses?"}
  J -->|"no"| E3["server.unexpected"]
  J -->|"yes"| OK{"response.ok?"}
  S -->|"yes, body undefined"| OK
  OK -->|"no"| E4["readCode(body) or server.unexpected"]
  OK -->|"yes"| Z{"schema accepts?"}
  Z -->|"no"| E5["server.unexpected"]
  Z -->|"yes"| D["ok: true, data"]
```

### 4.3 The keep-alive race that `keepalive 4s` removes

```mermaid
sequenceDiagram
  participant C as Caddy
  participant N as Node (api)
  C->>N: request 1 on socket S
  N-->>C: response 1 (S stays open, idle)
  Note over N: 5 s idle: Node closes S
  Note over C: before: Caddy reuses S at 5.0 s
  C-xN: request 2 on S (closing) → 502
  Note over C: after: Caddy drops S at 4 s and opens a new one
```

---

## 5. A concrete example: logging in

1. The learner types an email and a password and presses Log in. The form calls `logIn(input)`.
2. `clientPost(LoginResponseSchema, '/api/auth/login', input)` → `send` with method POST, the body
   `JSON.stringify(input)`, `Content-Type: application/json`, `credentials: 'same-origin'`.
3. **Wrong password**: the API answers 401 with `{ "message": "auth.invalidCredentials" }`. `send`
   returns `{ ok: false, code: 'auth.invalidCredentials', status: 401 }`. The form shows
   `errorMessage(code, status)`, the sentence in the learner's language.
4. **Right password, 2FA on**: the API answers 202 with `{ "twoFactorRequired": true }`. It matches
   `TwoFactorRequiredSchema` in the union, so `logIn` returns `{ ok: 'twoFactor' }` and the form asks
   for the code.
5. **Right password, no 2FA**: 200 with the user. It matches `SessionUserSchema`: `{ ok: true, data }`.
   The session cookie is set by the response.
6. **Wi-Fi off**: `fetch` throws. `{ ok: false, code: 'network.unreachable', status: 0 }`.
7. Next page load: the server component calls `requireUser()` → `loadSession()` →
   `fetchWithRequestHeaderAndIP(fetchSession)` copies the cookie, calls `http://api:3001/api/auth/me`,
   and gets `{ status: 'ok', data: user }`. If the API is restarting, it gets `unavailable` and
   `requireUser` **throws** (error page) instead of redirecting: the learner stays signed in.

---

## 6. Tests

```bash
pnpm --filter @ft/web test        # api-client.test.ts, api.test.ts, auth-client.test.ts, session.test.ts
```

| Test | What it checks |
| --- | --- |
| [api-client.test.ts](../../../../apps/web/lib/api/api-client.test.ts) | `clientGet` validates and sends the cookie; refuses a wrong shape and broken JSON; network failure as a code; 204 only with a void schema; schema transforms and async checks; query parameters encoded; `clientPost` serialises objects and strings, passes `FormData` as is; headers kept and merged; `Content-Type` only for a JSON body; paths with `?` refused. |
| [api.test.ts](../../../../apps/web/lib/api/api.test.ts) | `fetchSession`: 401 is signed-out, 429/500/204/bad JSON are unavailable; a 2.5 s answer still works (#192); a timeout and an unreachable API are unavailable. `apiGet`: forwards cookie and IP, refuses `?`, async refinements. (`apiFind`, `settle`: others' tests.) |
| [auth-client.test.ts](../../../../apps/web/lib/auth/auth-client.test.ts) | The auth calls on top of the client (several authors). |

---

## 7. Concepts to be able to explain

- **Validate at the boundary**: data from the network is `unknown` until a schema checks it.
- **Errors as values** (a discriminated union) instead of exceptions, and why TypeScript then forces the
  check.
- **Error codes vs messages**: the API speaks codes; the UI translates.
- **Signed-out vs unavailable**: why an outage must never look like a logout.
- **Browser vs server fetch**: same-origin cookie vs forwarding the cookie by hand over the internal
  network.
- **`X-Forwarded-For` and `trust proxy`**: why the header is passed unchanged.
- **HTTP keep-alive** and the idle-timeout race between a proxy and Node.

---

## 8. Possible questions at the defence

**Q: Why validate the API's answers if we wrote the API ourselves?**
A: The two can drift apart (a renamed field, a deploy of one side only). A schema check turns that into
a clear error instead of `undefined` deep in a component. For the lesson player it also guarantees no
answer key reaches the page: the schemas are strict.

**Q: Why return a result instead of throwing?**
A: Every HTTP failure is expected and must be handled: show a message, retry, redirect. With a union
type the compiler forces the caller to check `ok` before reading `data`.

**Q: Why is a network failure status 0?**
A: There is no HTTP status when the request never got an answer. 0 is what the browser itself reports
for such failures, and it cannot be confused with a real status.

**Q: Why refuse a path with `?` in it?**
A: Query parameters go through `URLSearchParams`, so they are always encoded. A hand-built query string
could break the URL or inject a parameter.

**Q: Why not set `Content-Type` for `FormData`?**
A: The browser adds `multipart/form-data` with a boundary string. Setting it by hand drops the boundary
and the server cannot read the upload.

**Q: Why two clients, one for the browser and one for the server?**
A: The browser sends the cookie itself, same-origin through Caddy. The Next.js server calls the API on
the internal network and must copy the cookie and the visitor IP by hand. Their results differ too: the
server needs "signed-out" vs "unavailable" to decide between a redirect and an error page.

**Q: Why does an unavailable API throw on a protected page instead of redirecting?**
A: A redirect to `/login` would look like a logout over a 429 or a restart. Throwing shows the error page
and the cookie survives: a reload works.

**Q: What was the 502 problem and how did you fix it?**
A: Node closes idle keep-alive sockets after 5 s. Caddy sometimes reused a socket just as Node closed it,
and the request failed with a 502. With `keepalive 4s`, Caddy drops idle sockets first.

**Q: Why raise the server timeout from 2 s to 10 s?**
A: Under load a page read could take more than 2 s and show an error page although it would have
worked. The health ping keeps its 2 s, since it only says whether the API is reachable.
