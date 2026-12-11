# Design decisions: why X and not Y

> The answers to "why this and not that", grouped by topic. Each one is short enough to say out
> loud, and ends with where it is written. The system itself is in [README.md](README.md).

## Stack

**Why one monorepo with a pnpm workspace, and not two repositories?**
Both apps import one contract package, `@ft/shared`. In one repo a schema change and the code on
both sides move in one pull request and one CI run: "One edit, both sides". pnpm links the local
packages and keeps `node_modules` strict: a package can only import what it declares.
Source: [technical-plan.md §1](../../../architecture/technical-plan.md#1-stack),
[packages/shared/src/index.ts](../../../../packages/shared/src/index.ts).

**What is the `@ft` scope?**
It is the name prefix of every package in the repo: `@ft/api`, `@ft/web`, `@ft/shared`, `@ft/ui`,
`@ft/tsconfig`, `@ft/eslint-config` and `@ft/e2e`. Each one is `"private": true`, so it is never
published to npm. The apps list them as `"workspace:*"`, which tells pnpm to link the local folder
instead of downloading anything.
Source: [apps/api/package.json](../../../../apps/api/package.json),
[pnpm-workspace.yaml](../../../../pnpm-workspace.yaml).

**What does Turborepo add on top of pnpm?**
pnpm installs and links. Turbo runs the tasks of all packages in the right order, in parallel, and
caches their results. In `turbo.json`, `build`, `lint`, `typecheck` and `test` depend on `^build`
(build my dependencies first, so `@ft/shared` has its `dist` before the apps compile) and on
`db:generate` (the Prisma client exists before anything reads it). `pnpm run ci` is
`format:check`, then `turbo run lint typecheck test:cov build`.
Source: [turbo.json](../../../../turbo.json), [package.json](../../../../package.json).

**Why NestJS + Next.js, and not Next.js alone?**
So that "which runtime owns what" is one sentence: NestJS owns all logic and data, Next.js
renders. NestJS brings what an API needs: dependency injection (the LLM provider is swappable and
mockable), guards, a throttler, validation pipes, Swagger and socket.io gateways. Its modules also
map onto team members. A page render calls the API over the internal Docker network, one short
hop, chosen for this clear split.
Source: [technical-plan.md §1](../../../architecture/technical-plan.md#1-stack),
[framework.md](../../../modules/framework.md).

**Why the App Router and server components?**
Every page is a server component. The pages that show data load it from NestJS while they render,
so the first HTML already holds the content. Pages work with JavaScript turned off, and public pages are
indexable. Private pages set `dynamic = 'force-dynamic'`: rendered for each request, never cached.
Only the parts that react to clicks are client components.
Source: [ssr.md](../../../modules/ssr.md#how-we-meet-it),
[technical-plan.md §1](../../../architecture/technical-plan.md#1-stack).

**Why Zod contracts in `@ft/shared`, and not class-validator?**
The subject requires validation on the server and in the browser, and two copies of a rule drift
apart. Each payload is one Zod schema: NestJS turns it into a DTO with `createZodDto` and checks it
with a global `CodeValidationPipe`; Next.js checks forms and every API answer with the same schema.
The code says it: "Zod, not class-validator: @ft/shared owns the rules and the browser applies the
same ones."
Source: [app.setup.ts](../../../../apps/api/src/app.setup.ts#L67-L74),
[auth.dto.ts](../../../../apps/api/src/auth/auth.dto.ts).

**Why Postgres?**
The data is relational: users, courses, lessons, results, friendships and messages, linked by
foreign keys, each with a delete rule. Multi-user safety relies on transactions, unique
constraints and row locks (`FOR UPDATE`, `FOR SHARE`), all native in Postgres. We run Postgres 18.
Deleting an account leaves no orphan row (`onDelete: Cascade`).
Source: [data-model.md §1](../../../architecture/data-model.md#1-the-rules),
[schema.prisma](../../../../apps/api/prisma/schema.prisma).

**Why Prisma, and not TypeORM?**
With Prisma 7 the whole schema is one readable file, `schema.prisma`. `prisma migrate dev` writes
the SQL migrations from it, and `prisma generate` writes a fully typed client. CI replays every
migration and runs `prisma migrate diff`, so schema and migrations stay in step. The two row locks
are parameterised `$queryRaw` tagged templates inside Prisma transactions.
Source: [orm.md](../../../modules/orm.md#from-the-schema-to-the-database),
[hygiene.yml](../../../../.github/workflows/hygiene.yml).

## Data

**Why sessions in Redis, and not in Postgres or in the API's memory?**
In the API's memory, every API restart, so every deploy, would log everyone out. In Postgres, each
session would be a row that every request reads, and a job would have to delete the expired ones.
Sessions are "hot, short-lived and disposable": Redis keeps each one as `sess:<sid>` with a TTL, so
expiry is the cleanup. Redis runs with AOF (an append-only log on disk), so sessions also survive a
Redis restart.
Source: [product.md §4](../../../architecture/product.md#4-redis-what-it-holds),
[compose.yml](../../../../compose.yml).

**Why are the throttler counters in memory, and not in Redis?**
`@nestjs/throttler` runs with no storage adapter, so its counters live in the API process. One
process sees every request, so its memory holds the whole count; a restart simply starts the
one-minute windows again. To run several API copies, we would give the throttler a Redis storage.
The lesson tutor's limits, which guard the LLM key's quota, use their own Redis windows (60 s and
24 h).
Source: [product.md §4](../../../architecture/product.md#4-redis-what-it-holds),
[app.module.ts](../../../../apps/api/src/app.module.ts).

**Why one row per pair (`pairKey`) for friendships and conversations?**
`Friendship` and `Conversation` are keyed by `pairKey`: both user ids, the smaller first, so A→B and
B→A give the same key. Two friend requests that cross can never make two rows: one insert wins, the
other gets `P2002` (unique violation), reads again and accepts. Chat is one to one, so a pair has
one conversation, and its upsert and the message insert are one transaction. Each key is built
from the caller's own id, so a row that does not include you cannot be reached.
Source: [pair.ts](../../../../apps/api/src/friends/pair.ts),
[friends.service.ts](../../../../apps/api/src/friends/friends.service.ts#L77-L90),
[messages.service.ts](../../../../apps/api/src/messages/messages.service.ts#L51-L79).

**How do you stop races between two tabs or two users?**
Writes that belong together run in one transaction. A lesson write first locks the course row
(`SELECT … FOR UPDATE` in `lockCourse`), so two tabs finishing at once give one finish and one
streak step. Unique keys catch the rest: a `SELECT` before an `INSERT` still races, so signup
inserts and turns `P2002` into `409 auth.identityTaken`. Other writes put the check in the `WHERE`
of an `updateMany`: a recovery code is spent only while `usedAt` is null, so it works once.
Source: [orm.md](../../../modules/orm.md#transactions-and-races),
[goal.ts](../../../../apps/api/src/lessons/goal.ts#L64-L74).

**Why keyset pagination, and not OFFSET?**
A page is "the 50 messages before this one", not "page 3", so a new message never shifts older
pages. The query orders by `(createdAt, id)`, exactly the index `@@index([pairKey, createdAt, id])`,
so Postgres reads the page straight from the index; `id` breaks ties inside one millisecond. It
asks for 51 rows to know if an older page exists. The cursor must be a message of this pair, or
the answer is 400.
Source: [messages.service.ts](../../../../apps/api/src/messages/messages.service.ts#L121-L151),
[api/04-database.md](../../../api/04-database.md#example-3-a-transaction-and-keyset-paging-on-an-index).

## Security

**Why sessions, and not JWT?**
A JWT is a signed token that carries the user's data; the server keeps nothing, so it is hard to
cancel before it expires. Our cookie `ft.sid` holds only a random, signed id, and the session is
`sess:<sid>` in Redis: logout or a deleted account works at once, by deleting the key. The
half-finished 2FA login also needs a home on the server (`pendingUserId`).
Source: [api/05 Sessions vs tokens](../../../api/05-auth-and-users.md#sessions-and-cookies-vs-tokens).

**Why is the cookie httpOnly, SameSite=Lax and Secure?**
`httpOnly`: page JavaScript cannot read it, so an XSS cannot steal it. `secure` in production: sent
over HTTPS only. `sameSite: 'lax'`: not sent on most requests started by another site, our CSRF
defence, plus an Origin check on sockets. The API refuses to start if `SESSION_SECRET` is shorter
than 32 characters, and `rolling` with a 7-day `maxAge` makes the session expire after 7 idle days.
Source: [app.setup.ts](../../../../apps/api/src/app.setup.ts#L38-L95).

**Why a new session id at login?**
`regenerate()` gives a new id at signup, at login, at the 2FA code step, and when 2FA is turned on
or off. This blocks session fixation (an attacker planting a known id before the victim logs in),
and the old id's sockets are closed with it. A login that still owes a code stores only
`pendingUserId`, never `userId`, so it can never pass the AuthGuard by accident.
Source: [auth.controller.ts](../../../../apps/api/src/auth/auth.controller.ts),
[two-factor-auth.md](../../../modules/two-factor-auth.md#how-we-meet-it).

**Why argon2id, with these numbers?**
People choose passwords, so they need a slow, memory-hard hash. We use OWASP's second argon2id
configuration: 19 MiB of memory, 2 passes, 1 lane; memory is what makes guessing on graphics cards
expensive. The salt and the settings are stored inside the hash string. A login for an unknown
email still verifies a dummy hash, so the response time does not reveal which emails exist.
Source: [auth.service.ts](../../../../apps/api/src/auth/auth.service.ts#L8-L25).

**Why SHA-256 for recovery codes, and not argon2?**
A recovery code is random, not chosen by a person: 20 characters from a 31-character alphabet,
about 99 bits. Nothing to guess, so a fast digest is enough, and a login finds the code with one
indexed lookup instead of ten slow argon2 checks. One `updateMany` both matches the code and marks
it used, so two parallel logins cannot spend it twice.
Source: [two-factor.service.ts](../../../../apps/api/src/auth/two-factor.service.ts#L43-L50),
[two-factor.service.ts](../../../../apps/api/src/auth/two-factor.service.ts#L179-L189).

**Why TOTP, and why `otpauth`?**
TOTP is the standard that Google Authenticator and similar apps use: phone and server share a
secret once, through a QR code, then both compute the same 6-digit code every 30 s. We accept one
step either side, for clocks a little off. Setup stores the secret inactive; only a valid code
turns it on, so an abandoned setup cannot lock anyone out. `otpauth` was chosen over `otplib`: one
dependency instead of six. `qrcode-generator` was chosen over `qrcode`, which pulls `yargs` into
the runtime image.
Source: [two-factor.service.ts](../../../../apps/api/src/auth/two-factor.service.ts#L22-L41),
[versions.md](../../../operations/versions.md).

**Why a global AuthGuard that makes every route private?**
`AuthGuard` is the `APP_GUARD`, so a route is private unless it says `@Public()`: only signup,
login, the 2FA code step, logout and health do. With the opposite default, a route ends up open by
omission. The guard re-reads the user from Postgres on every request, so a deleted account loses
access on its next request, not when its session expires.
Source: [auth.guard.ts](../../../../apps/api/src/auth/auth.guard.ts#L10-L42),
[auth.module.ts](../../../../apps/api/src/auth/auth.module.ts).

**Why rate limits per IP on some routes, and per account on others?**
Signup and the routes that check a secret (login, the 2FA code step, turning 2FA on or off) count
per IP, 20 a minute: per account, an attacker with N accounts would get N budgets. Everything
else counts per account, 100 a minute (per IP when signed out); the account id, not the session
id, since a new login makes a new session. Friend requests have their own 10 a minute.
Source: [identity-throttler.guard.ts](../../../../apps/api/src/throttler/identity-throttler.guard.ts#L16-L46),
[throttle-by-ip.decorator.ts](../../../../apps/api/src/throttler/throttle-by-ip.decorator.ts),
[product.md §6](../../../architecture/product.md#6-throttling-four-separate-jobs).

**How does the API know the visitor's real IP?**
Caddy is the only way in and rewrites `X-Forwarded-For`. Express trusts exactly one proxy hop
(`trust proxy` 1), so `req.ip` is the right-most entry, the one Caddy wrote: a header the client
sent never becomes `req.ip`. When Next.js renders a page, it passes the header on unchanged.
The same setting lets Express see the request was HTTPS; without it the `secure` cookie would never
be set.
Source: [app.setup.ts](../../../../apps/api/src/app.setup.ts#L62-L65),
[apps/web/lib/api/api.ts](../../../../apps/web/lib/api/api.ts#L94-L115).

## Real time

**Why REST, a socket and SSE, and not everything on the socket?**
Most of the app is one question and one answer, so it is REST: simple, works with server rendering,
documented in Swagger. "The socket has to earn its place": direct messages, online status, and
live friend and course updates, where the server must talk first, to several clients. The tutor is
one learner and one answer read as it is written: SSE on a `POST`, which reuses the route's cookie,
guards, validation and error codes, and closing it cancels the LLM call.
Source: [realtime.md §1](../../../architecture/realtime.md#1-the-split).

**Why Socket.IO, and not raw WebSocket?**
Socket.IO gives what we would otherwise write by hand: named events, acks (a reply to one event)
and rooms. NestJS wraps it as gateways, the socket version of a controller. We keep only its
WebSocket transport (`transports: ['websocket']`), mounted on `/ws` so Caddy can route it: no long
polling, which holds a request open and would turn a 502 into a console error.
Source: [api/09 Socket.IO](../../../api/09-social-and-realtime.md#socketio),
[socket.gateway.ts](../../../../apps/api/src/gateway/socket.gateway.ts#L96-L104).

**Why a custom Socket.IO adapter (`SessionIoAdapter`)?**
engine.io, the layer under socket.io, answers `/ws` before Express sees the request, so the Express
session middleware would never run for a socket. `SessionIoAdapter` extends Nest's `IoAdapter` and
hands engine.io the same middleware: same `ft.sid` cookie, same Redis store, nothing parsed by hand.
So the cookie is the only credential, for REST and for sockets. This is Nest's adapter (how Nest
builds the socket server), not the socket.io Redis adapter used to scale.

[apps/api/src/gateway/session-io.adapter.ts](../../../../apps/api/src/gateway/session-io.adapter.ts)

```ts
  override createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, options) as Server;
    server.engine.use(this.session);
    return server;
  }
```

**Why check the Origin, when the cookie already says who you are?**
`ft.sid` is `SameSite=Lax`, and same-site is not same-origin: a page on a sibling subdomain would
send it too. So the handshake refuses a socket whose `Origin` host is not the `Host`. It also
refuses a session with no user, a deleted account, and a session that already holds 20 sockets. A
refusal is a CONNECT_ERROR, which the browser does not log; a 401 on the upgrade would be a console
error.
Source: [socket.gateway.ts](../../../../apps/api/src/gateway/socket.gateway.ts#L121-L188),
[realtime.md, the handshake](../../../architecture/realtime.md#the-handshake).

**Why do most events carry no data?**
`course:updated { lang }` and the friend events `{ userId }` only mean "look again". The tab calls
`router.refresh()`, and the server renders the page from Postgres: one source of truth, no second
copy in the browser. Events go out after the transaction commits, so a refresh never reads
unfinished data. Direct messages are the exception: `dm:message` carries the message, so the
thread shows it at once.
Source: [realtime.md, the events](../../../architecture/realtime.md#the-events),
[refresh-on.tsx](../../../../apps/web/components/realtime/refresh-on.tsx).

**Why rooms per user, and never a broadcast?**
One user has many tabs and devices. Each socket joins `user:<id>` (to reach all that user's tabs)
and `session:<sid>` (to close all sockets of one login). `SocketsService.toUser()` is the only way
the API reaches a user, and it names one user, so nothing can broadcast to everyone by mistake. Sockets close with their session: on
logout, on each new session id, and through a sweep every 60 s that checks `sess:<sid>` in Redis.
Source: [sockets.service.ts](../../../../apps/api/src/gateway/sockets.service.ts#L30-L56),
[api/09 Rooms](../../../api/09-social-and-realtime.md#rooms-how-the-api-reaches-one-user).

**How do you rate-limit socket events, when Nest's guards never see them?**
A socket is one HTTP upgrade, and in Nest 11 global guards, pipes and filters never reach a
gateway. So the gateway screens every inbound event itself: 20 of each event name per 10 s per
socket, frames of 16 KiB at most, one payload plus an ack, and a Zod parse with the shared
`CLIENT_EVENT_SCHEMAS`. On top, each account has a budget across all its sockets: 30 `dm:send` and
100 `dm:read` a minute.
Source: [realtime.md, every inbound event](../../../architecture/realtime.md#every-inbound-event),
[socket.gateway.ts](../../../../apps/api/src/gateway/socket.gateway.ts#L280-L320).

**Why one API instance, and how would it scale?**
The API runs one replica by design: one machine, one `docker compose up`, no orchestrator. Rooms
and throttler counters live in that process, which is right for one process. To run several, we
would add the socket.io Redis adapter (`@socket.io/redis-adapter`) so room emits cross processes,
give the throttler a Redis storage, and make the presence reset at boot per instance. Sessions are
already in Redis, so any copy could serve any user.
Source: [realtime.md, one API instance](../../../architecture/realtime.md#one-api-instance),
[product.md §4](../../../architecture/product.md#4-redis-what-it-holds).

## Delivery and operations

**Why Caddy, and not nginx or Traefik?**
Caddy does HTTPS by itself. On a server, two lines (the site `{$SITE_DOMAIN}` and
`email {$ACME_EMAIL}`) get and renew a Let's Encrypt certificate: no certbot, no cron job, no
script of ours. Locally, `local_certs` makes its own CA, since there is no public domain to
validate. It also sees the WebSocket upgrade inside `reverse_proxy`, serves HTTP/3 and exports its
own metrics; HSTS is in `Caddyfile.prod` only, because on `localhost` it would force HTTPS on every
other project there.
Source: [Caddyfile](../../../../infra/caddy/Caddyfile), [Caddyfile.prod](../../../../infra/caddy/Caddyfile.prod),
[custom-cloud-deploy.md](../../../modules/custom-cloud-deploy.md#the-certificate).

**Is Caddy a reverse proxy, a TLS terminator or a load balancer?**
The first two. As TLS terminator it decrypts HTTPS on 443 and talks plain HTTP to the containers,
which the subject allows for internal traffic. As reverse proxy it is the one entry point and
routes by path: `/api` and `/ws` to `api:3001`, `/grafana` to `grafana:3000`, the rest to
`web:3000`. A load balancer spreads requests over several copies of one service; each of our
routes has one upstream, so Caddy routes, it does not balance.
Source: [overview.md §2](../../../architecture/overview.md#2-production-make-make-run-make-up),
[subject/summary.md](../../../subject/summary.md) (HTTPS rule).

**Why multi-stage Docker images on Debian slim?**
Both apps share the stages `base`, `deps`, `dev`, `ci`, `build` and `prod`: one Dockerfile gives
the dev image, the CI test image and a small production image. The base is
`node:24.22.3-trixie-slim` (Debian), not Alpine: Prisma's engines and native modules like argon2 on
musl (Alpine's C library) and arm64 are "a bug class we don't want". `prod` is plain node with tini,
runs as the non-root `node` user, has a HEALTHCHECK, and has npm, npx and corepack deleted.
Source: [technical-plan.md §3](../../../architecture/technical-plan.md#3-docker),
[apps/api/Dockerfile](../../../../apps/api/Dockerfile).

**Why is the Prisma CLI not in the production image?**
The runtime only runs `node dist/main.js`. The API's `prune` stage uses `pnpm deploy --prod`, so
the image holds production dependencies only: no eslint, no TypeScript, no Prisma CLI. Migrations
and the seed run from a separate `tooling` image (the `build` stage), as a one-shot container:
`make migrate` locally, the `migrate` service on a server.
Source: [apps/api/Dockerfile](../../../../apps/api/Dockerfile),
[overview.md §7](../../../architecture/overview.md#the-tooling-image-and-the-content-it-carries).

**Why several compose files?**
`compose.yml` is the shared topology, with nothing dev- or prod-specific. `compose.override.yml`
(loaded automatically) adds dev targets, bind mounts and the workspace container.
`compose.prod.yml` sets prod targets and restart policies, and refuses to start without
`SESSION_SECRET`. `compose.deploy.yml` stands alone, because a server has no checkout: it pulls
images and never builds; `deploy.sh` adds the monitoring and proxy overlays when it finds them.
Source: [compose.yml](../../../../compose.yml), [compose.deploy.yml](../../../../compose.deploy.yml).

**Why GitHub Actions with a gate job?**
Five workflows: `ci`, `e2e` and `hygiene` on every pull request and on `main`, `images` on every
push, `devcontainer` when its files change. In GitHub a skipped job counts as passed, and naming
each of 6 matrix jobs as required is fragile. So one gate job, `playwright (production stack)`,
runs with `if: always()` and fails unless the whole matrix passed; the ruleset requires it.
Source: [e2e.yml](../../../../.github/workflows/e2e.yml#L155-L170),
[custom-ci-cd.md](../../../modules/custom-ci-cd.md#the-technical-challenges).

**Why native arm64 runners, and not QEMU emulation?**
Each image builds on a native `ubuntu-24.04` (amd64) and `ubuntu-24.04-arm` runner. Emulated arm64
builds "take tens of minutes and occasionally miscompile native addons", and argon2 is one. Each
job pushes by digest only; one merge job per image then joins both into one multi-arch tag. If each
job tagged, the last to finish would own the tag and half the hosts would pull the wrong one.
Source: [images.yml](../../../../.github/workflows/images.yml#L32-L38),
[custom-ci-cd.md](../../../modules/custom-ci-cd.md#the-technical-challenges).

**Why GHCR, and why tag images by commit?**
Images go to `ghcr.io` with the built-in `GITHUB_TOKEN`: no extra secret, and the packages are
public, so a server pulls with no login. Tags: `<branch>-<shortsha>` on a branch, `main-<shortsha>`
and `latest` on `main`, semver on a `v*` tag. A commit tag never moves, so a rollback is setting
`IMAGE_TAG` to an older `main-<shortsha>` in the server's `.env`. Trivy scans each production
image before it is pushed.
Source: [images.yml](../../../../.github/workflows/images.yml),
[technical-plan.md §5](../../../architecture/technical-plan.md#5-ci-five-workflows).

**Why does the server pull, and not CI push over SSH?**
"The server reaches out to a public registry, so there is no deploy key in GitHub and nothing
inbound to expose." `ft-deploy.timer` runs `deploy.sh` 3 min after boot, then every 5 min, with up
to 60 s of random delay. `deploy.sh` pulls, waits until every image carries the same commit label
(a release can be half published), compares with `.deployed`, migrates, runs `up -d`, and only
then writes `.deployed`, so a failed deploy is tried again at the next tick.
Source: [deploy.sh](../../../../infra/deploy/deploy.sh), [ft-deploy.timer](../../../../infra/deploy/ft-deploy.timer).

**Why migrate before `up`?**
A container that boots on a schema older than its code fails in ways that are hard to read. So
`deploy.sh` runs the one-shot `migrate` service first: `prisma migrate deploy`, then the seed.
With `set -e`, a failed migration stops the script and leaves the running stack untouched.
Source: [deploy.sh](../../../../infra/deploy/deploy.sh#L75-L84).

**Why Prometheus, pulling the metrics?**
Prometheus pulls ("scrapes") each target every 30 s over the Docker network: the API on `:9464`,
Caddy on `:2020`, and the node, Postgres, Redis and blackbox exporters. A target only serves a page
of numbers, and a target that stops answering is itself an alarm: `ApiDown` is
`up{job="api"} == 0` for 1 minute. Alertmanager groups alerts by name, mutes the symptoms behind
`ApiDown`, `PostgresDown` and `RedisDown`, and posts to Discord.
Source: [prometheus.yml](../../../../infra/monitoring/prometheus/prometheus.yml),
[alertmanager.yml](../../../../infra/monitoring/alertmanager/alertmanager.yml).

**How do you know an alert rule works before it fires?**
`promtool test rules` runs `alerts.test.yml`: it feeds made-up series and checks which alerts fire,
and when. Every critical rule has a firing test. `check-monitoring-config.sh` runs it, with
`amtool` and `caddy validate`, in `make ci` and in the CI job `monitoring config`. The config is
baked into our Prometheus, Alertmanager and Grafana images, so laptop, CI and server run the same
rules.
Source: [alerts.test.yml](../../../../infra/monitoring/prometheus/tests/alerts.test.yml),
[check-monitoring-config.sh](../../../../scripts/check-monitoring-config.sh).

**Why are the API's metrics on an internal port?**
The API serves `GET /metrics` on `:9464` from a bare `node:http` server, outside Nest. The port is
never published and Caddy never routes to it, so no guard, throttler or Swagger exemption is
needed, and `/api/metrics` is a 404. `check-monitoring-config.sh` also fails if any service but
`caddy` publishes a port in the prod and deploy compose files. The only monitoring page reachable from outside is Grafana, at `/grafana`,
behind its own login.
Source: [metrics-server.ts](../../../../apps/api/src/metrics/metrics-server.ts#L9-L13),
[overview.md §2](../../../architecture/overview.md#2-production-make-make-run-make-up).

## Team workflow

**Why a ruleset on `main`?**
Five people push to one repository, so "tested and reviewed" is a rule GitHub enforces, not a
habit. `main` takes no direct push: every change is a squash-merged pull request with 1 approving
review (CODEOWNERS routes the request), every thread resolved, and the required checks green on a
branch up to date with `main`. Approvals are dismissed on a new push, and nobody can bypass it.
Source: [custom-ci-cd.md](../../../modules/custom-ci-cd.md#how-we-meet-it),
[CODEOWNERS](../../../../.github/CODEOWNERS).

**What do the git hooks run, and why so little?**
husky installs them with `pnpm install`. `pre-commit` refuses a commit on `main` and formats the
staged files with Prettier; `commit-msg` runs commitlint; `pre-push` runs the TypeScript pin, the
`.env.example` check, the app boundary check and `turbo run lint typecheck`. Their comment says
why it stays small: "Anything slower than a few seconds gets bypassed with --no-verify". `make`
and CI are the full gate.
Source: [.husky/pre-push](../../../../.husky/pre-push), [.husky/pre-commit](../../../../.husky/pre-commit).

**Why commitlint, and a pull request title check?**
Commits are graded, so each one follows Conventional Commits (`feat(api): ...`), checked in the
hook and again in `hygiene.yml`. A squash merge of a PR with several commits uses the PR title as
the commit on `main`, so `pr-title.sh` lints the title too, and renames a bad one from the only commit or from a `type/slug`
branch name. The title goes through an environment variable, never into the script text, so it
cannot inject shell commands.
Source: [scripts/pr-title.sh](../../../../scripts/pr-title.sh),
[hygiene.yml](../../../../.github/workflows/hygiene.yml).

**Why a check that the two apps never compile each other?**
The apps use different TypeScript presets (`nest.json` turns on `experimentalDecorators`,
`nextjs.json` does not), so a shared file would compile differently in each. Worst case, Turbopack
bundles `@prisma/client` into the browser. `check-app-boundaries.sh` runs `tsc --listFiles` for
each app and fails if one compiles the other's source: an import, an `include` or a `paths` entry.
Shared code goes in `@ft/shared`.
Source: [check-app-boundaries.sh](../../../../scripts/check-app-boundaries.sh#L1-L11).

**Why pin exact versions?**
Every version is pinned exactly where it is used: package.json files, Dockerfiles, compose files,
workflows. Builds are reproducible. TypeScript is held at 6.0.3 and Prisma at 7 on purpose: npm's
`latest` points at TypeScript 7 and at a Prisma 8 release candidate. `assert-ts-version.sh` checks
the TypeScript pin in CI and in the pre-push hook. pnpm refuses a version published less than
24 h ago, which blunts npm account takeovers. `trivy-action` is pinned by commit, since 76 of its
77 tags were force-pushed to malicious commits in March 2026.
Source: [versions.md](../../../operations/versions.md), [pnpm-workspace.yaml](../../../../pnpm-workspace.yaml).
