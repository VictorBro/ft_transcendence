# The architecture and the design decisions

> For the whole defence, and first for the mandatory checks and the Framework module: the system on
> one page. Every "why X and not Y" answer is in [decisions.md](decisions.md).

## In one minute

- **NestJS owns all logic and data. Next.js only renders.** The Next.js server calls NestJS at
  `http://api:3001`, on the internal Docker network.
- **One origin behind Caddy.** In the production stack, Caddy is the only container that publishes
  ports (80 and 443). It ends TLS and routes by path: `/api` and `/ws` to the API, `/grafana` to
  Grafana, the rest to Next.js. So there is no CORS and the session cookie is first-party.
- **One Zod schema per payload**, in `@ft/shared`. NestJS and Next.js validate with the same one.
- **Sessions, not JWT.** The `ft.sid` cookie holds only a signed random id. The session is
  `sess:<sid>` in Redis, for 7 idle days. Every route is private unless it is marked `@Public()`.
- **Postgres keeps what must last. Redis keeps hot data that expires** (sessions, the placement
  run, the tutor's limits, presence counts). **The API's memory** keeps the socket.io rooms and
  the throttler counters, so the API runs as one instance, by design.
- **REST does the work. The socket only pushes** (direct messages, online status, friend and
  course updates). The tutor's answer streams as Server-Sent Events.
- **22 points claimed**, at most 19 count.

## Words to know

| Word | Simple meaning |
| --- | --- |
| Reverse proxy | A server in front of the others. It gets every request and passes it to the right container. |
| TLS termination | Decrypting HTTPS at the edge. Behind it, containers talk plain HTTP on a private network. |
| Origin | Scheme + host + port, like `https://localhost`. The browser treats one origin as one site. |
| Server component | A React component that runs only on the Next.js server and sends HTML. |
| Zod schema | A description of a data shape. It checks a value at run time and gives its TypeScript type. |
| Session | Login state kept on the server. The browser holds only a random id, in the `ft.sid` cookie. |
| Room | A named group of sockets in socket.io. "Send to `user:42`" reaches every tab of user 42. |
| TTL | "Time to live": Redis deletes the key by itself when the time runs out. |

## The system in one picture

Production stack (`make`): [compose.yml](../../../../compose.yml) + [compose.prod.yml](../../../../compose.prod.yml),
routes in [infra/caddy/Caddyfile](../../../../infra/caddy/Caddyfile).

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 400}}}%%
flowchart LR
    browser["Browser"] -->|"HTTPS :443<br/>(HTTP :80 redirects)"| caddy["caddy<br/>TLS + routing"]
    caddy -->|"/api, /ws"| api["api: NestJS :3001"]
    caddy -->|"/grafana"| grafana["grafana :3000"]
    caddy -->|"everything else"| web["web: Next.js :3000"]
    web -->|"server render<br/>http://api:3001"| api
    api --> db[("db: Postgres 18 :5432")]
    api --> redis[("redis :6379")]
    prometheus["prometheus :9090"] -.->|"scrape :9464"| api
    prometheus -.->|"scrape :2020"| caddy
    prometheus -.-> exporters["node :9100, postgres :9187,<br/>redis :9121, blackbox :9115"]
    prometheus -->|"firing alerts"| alertmanager["alertmanager :9093"]
    grafana -->|"queries"| prometheus
    alertmanager -->|"HTTPS, outbound only"| discord["Discord webhook"]
```

- **Only `caddy` publishes ports**: 80 (redirects to HTTPS) and 443, in TCP and in UDP (UDP is
  HTTP/3). Every other container is reachable only on the Docker network `ft`.
- **TLS stops at Caddy.** Inside, the web server calls the API directly at `http://api:3001`
  (`API_INTERNAL_URL`), not through Caddy.
- **Caddy routes by path**, with one upstream per route:

| Path | Goes to | Note |
| --- | --- | --- |
| `/api`, `/api/*` | `api:3001` | Prefix kept: NestJS has the global prefix `api` |
| `/ws`, `/ws/*` | `api:3001` | socket.io. Caddy sees the WebSocket upgrade by itself |
| `/grafana/metrics`, `/grafana/metrics/*` | nothing | Answers 404 |
| `/grafana`, `/grafana/*` | `grafana:3000` | Grafana has its own login |
| everything else | `web:3000` | Next.js |

- **Metrics stay inside.** Prometheus pulls from the API's own listener on `:9464` and from
  Caddy's on `:2020`. Neither port is published, so `/api/metrics` is just a 404 from NestJS.
- **`make dev`** ([compose.override.yml](../../../../compose.override.yml)): same topology, hot
  reload, and Postgres and Redis also published on `127.0.0.1` only. The monitoring containers
  start only with `make monitoring-up`.

## The four rules

**1. NestJS owns all logic and data. Next.js only renders.** In the words of
[overview.md](../../../architecture/overview.md#1-the-rule-that-explains-the-rest): "No Prisma
client in `apps/web`, no domain logic in server actions." Next's server calls NestJS over the
Docker network, like a browser would. [check-app-boundaries.sh](../../../../scripts/check-app-boundaries.sh)
fails if one app compiles the other's source. It runs in `make ci`, in the pre-push hook and in CI.

**2. One Zod schema validates both sides.** From
[packages/shared/src/index.ts](../../../../packages/shared/src/index.ts#L4-L11):

```ts
 * The subject requires every user input to be validated on the server and, where
 * a form exists, on the client too. Writing those rules twice guarantees the two
 * copies drift apart. So each payload that crosses the network is declared once
 * here as a Zod schema: NestJS parses requests with it, Next parses form input
 * and API responses with it, and both derive their TypeScript types from the same
 * `z.infer`. One edit, both sides.
// ...
 * This package is a leaf. It must never import from apps/*.
```

Example: the signup route applies `CreateUserSchema`; the signup form applies `SignUpFormSchema`,
the same schema plus the password confirmation.

**3. One origin, HTTPS at the edge.** The page, `/api` and `/ws` share one origin. So the session
cookie is first-party, nothing needs CORS (cross-origin rules), and `httpOnly` costs nothing.
Locally Caddy signs with its own CA (`local_certs`); on a server it gets a Let's Encrypt
certificate by itself ([Caddyfile.prod](../../../../infra/caddy/Caddyfile.prod)).

**4. REST does the work. The socket pushes only what several clients must see.** Reads and writes
are REST routes, documented in Swagger at `/api/docs`. socket.io on `/ws` carries direct messages,
online status, and friend and course updates. A message is sent over the socket (`dm:send`, with
an ack), but its history is read over REST. `course:updated` (`{ lang }`) and the friend events
(`{ userId }`) carry a name, not the data: they mean "look again", and the tab asks the server to
render the page again. The tutor's one streamed answer is Server-Sent Events (SSE) on a `POST`
([realtime.md](../../../architecture/realtime.md#1-the-split)).

## Where state lives

| Where | What it holds | Why there |
| --- | --- | --- |
| Postgres (12 tables) | Users and recovery codes, courses, question bank and seen questions, lessons, attempts, results, achievements, friendships, conversations, messages | Must last. Relations, transactions, unique keys and row locks |
| Redis | `sess:<sid>` (7 days, renewed on each request); placement run `user:<id>:eval` and `user:<id>:eval_questions` (1 h), its lock `user:<id>:eval_lock` (5 s); the lesson tutor's rate limits (60 s and 24 h windows); `presence:<id>` socket counts | Hot data that expires: the TTL is the cleanup. AOF on, so sessions survive a Redis restart |
| API process memory | socket.io rooms `user:<id>` and `session:<sid>`; throttler counters (HTTP limits, `dm:send` and `dm:read` budgets); each socket's event windows; presence's 10 s grace timers | One API process sees every request and every socket |
| Browser | `ft.sid` (httpOnly, an opaque id), `ft.lang` (last course, 1 year) and `NEXT_LOCALE` (the page language) | An id and language codes only: the data stays on the server |

Rule of thumb ([product.md §4](../../../architecture/product.md#4-redis-what-it-holds)): what must
survive between requests goes to Postgres, or to Redis when losing it "costs a redo rather than data".

## The life of one page

`GET /en/profile`, a page that only a signed-in user can see.

1. The browser sends the request to Caddy over HTTPS, with the `ft.sid` cookie.
2. Caddy sends it to `web:3000` in plain HTTP, with the visitor's address in `X-Forwarded-For`.
3. The page is a server component. It calls `requireUser()`, which calls `GET /api/auth/me` on
   `http://api:3001`. It forwards the cookie and `X-Forwarded-For`, with `cache: 'no-store'`.
4. In NestJS, `express-session` reads `sess:<sid>` from Redis. The global `AuthGuard` re-reads the
   user from Postgres, so a deleted account loses access at once.
5. The API answers a `SessionUser`. The web parses it with `SessionUserSchema` and sends back, through
   Caddy, HTML already filled with the data. A 401 redirects to `/login`; an API that is down shows
   the error page and keeps the cookie.

[apps/web/app/[locale]/(main)/profile/page.tsx](<../../../../apps/web/app/[locale]/(main)/profile/page.tsx>)

```tsx
// Renders one specific person's data, so it must never be prerendered or cached.
export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const user = await requireUser();
```

```mermaid
sequenceDiagram
    participant B as Browser
    participant C as caddy
    participant W as web (Next.js)
    participant A as api (NestJS)
    participant R as redis
    participant P as db (Postgres)
    B->>C: GET /en/profile + cookie ft.sid (HTTPS)
    C->>W: same request, plain HTTP
    W->>A: GET /api/auth/me + cookie (http://api:3001)
    A->>R: read sess:#lt;sid#gt;
    R-->>A: { userId }
    A->>P: AuthGuard re-reads the user
    A-->>W: 200 SessionUser (JSON)
    W->>W: Zod parse, render the server components
    W-->>C: HTML with the data
    C-->>B: HTML (HTTPS)
```

## The life of one action

Anna sends Ben a friend request. Ben has /friends open in two tabs.

1. Anna clicks "Add friend": `POST /api/friends/requests/<Ben's id>`, same origin, cookie included.
2. NestJS runs the guards (session, 10 requests a minute on this route), then
   `FriendsService.send` inserts one `Friendship` row, keyed by the pair.
3. After the write, the service sends `friend:request` to the rooms of both users:

[apps/api/src/friends/friends.service.ts](../../../../apps/api/src/friends/friends.service.ts#L163-L167)

```ts
  /** After the write, to both rooms: the other user, and the actor's other tabs. */
  private notify(me: string, them: string, event: FriendEventName): void {
    this.sockets.toUser(them, event, { userId: me });
    this.sockets.toUser(me, event, { userId: them });
  }
```

4. Every tab on /friends renders `<RefreshOn events={FRIEND_EVENTS} />`. On the event it calls
   `router.refresh()`:

[apps/web/components/realtime/refresh-on.tsx](../../../../apps/web/components/realtime/refresh-on.tsx#L33-L38)

```tsx
function RefreshOnEvent({ event }: { event: ServerEventName }) {
  const router = useRouter();

  useServerEvent(event, () => router.refresh());
  return null;
}
```

5. `router.refresh()` asks Next.js for the page again, without a full reload. The server
   components run again and call `GET /api/friends`. React updates the page in place. Ben's two
   tabs show the request. Anna's tab refreshes too, after the `POST` answers. There is one source
   of truth: Postgres, read by NestJS.

## The repository in 15 lines

```
apps/web/          Next.js (@ft/web): pages, forms, server rendering
apps/api/          NestJS (@ft/api): all logic, Prisma, the socket.io gateway, metrics
packages/shared/   @ft/shared: Zod schemas and socket event contracts, used by both apps
packages/ui/       @ft/ui: shared React components
packages/tsconfig/, packages/eslint-config/   shared presets
content/           lesson outlines, briefs and files, placement items: the seed loads them
e2e/               Playwright browser tests (@ft/e2e)
infra/caddy/       Caddyfile (local stacks), Caddyfile.prod (servers)
infra/monitoring/  Prometheus, Alertmanager, Grafana config, baked into their images
infra/deploy/      deploy.sh and its systemd service and timer
scripts/           the shell checks that make, the git hooks and CI run
.github/           5 workflows, the setup action, CODEOWNERS
.husky/ .devcontainer/   git hooks; the development container (`workspace` service)
compose*.yml       compose.yml + dev and prod overlays; compose.deploy*.yml for servers
Makefile           `make` = checks, build, run, migrate, seed, browser tests
```

## The modules we claim

From [modules/README.md](../../../modules/README.md).

| Module | Type | Points |
| --- | --- | --- |
| [Framework (Next.js + NestJS)](../../../modules/framework.md) | Major | 2 |
| [ORM (Prisma)](../../../modules/orm.md) | Minor | 1 |
| [Standard user management](../../../modules/user-management.md) | Major | 2 |
| [Complete 2FA](../../../modules/two-factor-auth.md) | Minor | 1 |
| [User interaction: chat, profiles, friends](../../../modules/user-interaction.md) | Major | 2 |
| [Real-time features via WebSockets](../../../modules/websockets.md) | Major | 2 |
| [Complete LLM interface](../../../modules/llm-interface.md) | Major | 2 |
| [Internationalization: 3 languages](../../../modules/i18n.md) | Minor | 1 |
| [Support for 2 additional browsers](../../../modules/browsers.md) | Minor | 1 |
| [Server-Side Rendering](../../../modules/ssr.md) | Minor | 1 |
| [Advanced search](../../../modules/advanced-search.md) | Minor | 1 |
| [Gamification](../../../modules/gamification.md) | Minor | 1 |
| [Monitoring (Prometheus + Grafana)](../../../modules/monitoring.md) | Major | 2 |
| [CI/CD](../../../modules/custom-ci-cd.md) | Major (custom) | 2 |
| [Cloud deployment with DNS and Let's Encrypt](../../../modules/custom-cloud-deploy.md) | Minor (custom) | 1 |

**Total: 22 points**, 7 Major (14) and 8 Minor (8). The subject counts at most 19: the 14 required
and a bonus of up to 5.

## Go deeper

- [architecture/overview.md](../../../architecture/overview.md): every container, port and route,
  dev and prod, with diagrams.
- [architecture/technical-plan.md](../../../architecture/technical-plan.md#1-stack): the stack
  table with its "Why" column, Docker stages, Makefile and CI.
- [architecture/product.md](../../../architecture/product.md#4-redis-what-it-holds): what Redis
  holds, and the four kinds of rate limit (§6).
- [architecture/realtime.md](../../../architecture/realtime.md): REST, socket and SSE, the
  gateway's handshake and rooms, one live update end to end.
- [architecture/data-model.md](../../../architecture/data-model.md): the 12 tables, keys and
  delete rules.
- [api/02-boot-and-request-flow.md](../../../api/02-boot-and-request-flow.md): NestJS boot and
  what runs on each request.
