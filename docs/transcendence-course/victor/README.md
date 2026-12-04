# Victor: defence preparation

Read [architecture/](architecture/README.md) first: it is the whole system on one page. Then read
the part for each defence row you show. Each part starts with "In one minute" and ends with the
questions an evaluator may ask.

## Reading order

| # | Part | Defence row and module | What you get |
| --- | --- | --- | --- |
| 1 | [architecture](architecture/README.md) | Every row | The system on one page. Every "why X and not Y" answer is in [decisions.md](architecture/decisions.md) |
| 2 | [mandatory](mandatory/README.md) | Row 1, the mandatory checks | `make`, HTTPS, secrets, passwords, validation, races, the clean console, the legal pages |
| 3 | [framework](framework/README.md) | Row 2, Framework (Major) | The monorepo, how NestJS starts and handles a request, how Next.js renders and calls the API |
| 4 | [orm](orm/README.md) | Row 3, ORM (Minor) | The Prisma workflow, the tables and relations, races, the Redis keys, `/api/health` |
| 5 | [auth-and-2fa](auth-and-2fa/README.md) | Row 10, Complete 2FA (Minor) | Sign-up, login, sessions, the two global guards, TOTP and recovery codes |
| 6 | [user-management](user-management/README.md) | Row 11, Standard user management (Major) | Profile, avatar, friends, search, public profile, online status |
| 7 | [chat](chat/README.md) | Row 12, User interaction (Major) | Direct messages: the tables, send over the socket, read over REST, unread counts |
| 8 | [websockets](websockets/README.md) | Row 13, Real-time features via WebSockets (Major) | The `/ws` gateway, the handshake, rooms, event checks, the tab's reconnect loop |
| 9 | [monitoring](monitoring/README.md) | Row 15, Monitoring (Major) | Metrics, Prometheus, the alert rules, Alertmanager, Grafana. PromQL line by line in [promql.md](monitoring/promql.md) |
| 10 | [ci-cd](ci-cd/README.md) | Row 16, CI/CD (custom Major) | Hooks, the five workflows, the ruleset, multi-arch images, the pull deploy. Job by job in [pipeline.md](ci-cd/pipeline.md) |
| 11 | [cloud-deploy](cloud-deploy/README.md) | Row 17, Cloud deployment (custom Minor) | The server stack, DNS, Let's Encrypt through Caddy, HSTS, the overlay behind another proxy |

## How the parts connect

Each box names the part that explains it.

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 400}}}%%
flowchart LR
  subgraph API["NestJS on api:3001: framework"]
    AU["auth-and-2fa"]
    UM["user-management"]
    CH["chat"]
    GW["websockets<br/>gateway on /ws"]
  end
  B["Browser"] -->|"HTTPS"| C["Caddy<br/>mandatory, cloud-deploy"]
  C -->|"pages"| W["Next.js on web:3000<br/>framework"]
  C -->|"/api"| API
  C -->|"/ws"| GW
  W -->|"http://api:3001"| API
  C -->|"/grafana"| MON["Grafana, Prometheus,<br/>Alertmanager<br/>monitoring"]
  MON -->|"scrapes :9464"| API
  API --> DB[("Postgres and Redis<br/>orm")]
  CI["ci-cd<br/>hooks, workflows, images"] -->|"ghcr.io"| SRV["cloud-deploy<br/>the server pulls"]
```

## Know by heart

- [architecture](architecture/README.md)
  - In the production stack, only Caddy publishes ports: 80 (redirects to HTTPS) and 443 (TCP,
    and UDP for HTTP/3). It sends `/api` and `/ws` to `api:3001`, `/grafana` to `grafana:3000`,
    the rest to `web:3000`. One origin, so no CORS (cross-origin rules) and a first-party cookie.
  - Postgres keeps what must last. Redis keeps hot data that expires, with AOF (a log of every
    write) on. The API's memory keeps the socket rooms and the rate-limit counters, so the API runs
    as one instance by design. To run several, we would add `@socket.io/redis-adapter` and a Redis
    store for the throttler.
  - We claim 22 points: 7 Major (14) and 8 Minor (8). At most 19 count: 14, plus up to 5 bonus.
- [mandatory](mandatory/README.md)
  - `make` runs `all`: `env-file` (creates `.env`, fills the secrets with random hex), `ci`, `run`,
    `monitoring-check`, `playwright` (Chromium, console gate), `llm-spend-check`, then `up`.
    `make run` is the start alone, with no checks.
  - argon2id (a slow, memory-hard hash): `memoryCost: 19_456` (19 MiB), `timeCost: 2`,
    `parallelism: 1`. An unknown email is checked against `DUMMY_HASH`: same 401, same time.
- [framework](framework/README.md)
  - The rule, word for word: "NestJS owns all business logic and data access. Next.js does
    presentation and SSR only." The Next.js server calls `http://api:3001` with the user's cookie.
  - `@ft/shared` holds the Zod schemas, so the browser and the API check the same rules.
    `pnpm run ci` = `format:check`, then `turbo run lint typecheck test:cov build`.
- [orm](orm/README.md)
  - Schema change: edit `schema.prisma`, run `make migrate-new NAME=x`, commit the SQL. On the
    server, a one-shot `migrate` container runs `prisma migrate deploy` before `up -d`.
  - The database settles races: `pairKey` (both ids, smaller first, joined by `:`) is the primary
    key of `Friendship` and `Conversation`. A duplicate insert gets `P2002` (unique key taken).
    `lockCourse` takes a `FOR UPDATE` row lock.
- [auth-and-2fa](auth-and-2fa/README.md)
  - Sessions, not JWT. The cookie `ft.sid` (httpOnly, SameSite Lax, Secure in production) holds only
    a signed random id. The data is `sess:<sid>` in Redis, 7 days, renewed on each request.
  - `AuthGuard` is the global guard. Only signup, login, `2fa/verify`, logout and health are
    `@Public()`. Signup, login, the 2FA code step, and 2FA on and off each get a new session id
    (`regenerate()`), and the old id's sockets close.
  - Rate limits: 20 a minute per IP on signup and every password or code check, 100 a minute per
    account elsewhere (per IP when signed out). The throttler guard runs before `AuthGuard`.
  - 2FA login: right password, then `202 {twoFactorRequired: true}` and a session with
    `pendingUserId`. Then `POST /api/auth/2fa/verify` with a TOTP code (SHA-1, 6 digits, 30 s) or
    one of the 10 recovery codes (20 characters, shown once, stored as SHA-256).
- [user-management](user-management/README.md)
  - Display name: 3 to 32 letters, digits, `.`, `_` or `-`. One Zod schema in the browser and in
    `PATCH /api/users/me`. A taken name gives `409 auth.displayNameTaken`.
  - Avatar: PNG, JPEG or WebP, 2 MiB at most. The API reads the first 12 bytes (the "magic bytes"
    that tell the real format) and saves the file under a random UUID name.
  - Online status: `INCR presence:<id>`, and a count of 1 means "just came online". The `DECR` waits
    10 s, so a reload shows nothing. Only accepted friends get `presence:update`.
- [chat](chat/README.md)
  - Only accepted friends can send; anyone else gets `message.notFriends`. Reading needs no
    friendship, so after unfriending both still see the history.
  - Send over the socket (`dm:send`, with an ack, 10 s timeout). Read over REST
    (`GET /api/conversations/:userId/messages`, 50 a page). A message: trimmed, 1 to 1,000
    characters, no NUL. Per account: 30 `dm:send` and 100 `dm:read` a minute.
  - Unread means `readAt` is null and I am not the sender. The index `(pairKey, readAt)` cut that
    count from 45.7 ms to 1.7 ms on 420k messages.
- [websockets](websockets/README.md)
  - Socket.IO on `/ws`, WebSocket transport only, frames up to 16 KiB. `SessionIoAdapter` runs the
    session middleware on the handshake (`server.engine.use`): the `ft.sid` cookie is the only key.
  - Handshake: Origin equals Host, the session has a user, fewer than 20 sockets per session, the
    account still exists. Then it joins `user:<id>` (to send) and `session:<sid>` (to close).
  - Each inbound event: 20 per name per 10 s, then a Zod schema. Sockets close on logout, on each
    new session id, and by a 60 s sweep. The tab redials after 1, 2, 4, 8, then 10 s.
- [monitoring](monitoring/README.md)
  - Prometheus scrapes 10 targets in 8 jobs every 30 s and keeps 15 days or 1 GB. The API's metrics
    are on internal port 9464, never routed, so `/api/metrics` is a 404.
  - 25 alert rules in 6 groups (7 critical, 18 warning), tested by `promtool`. `ApiDown` is
    `up{job="api"} == 0` for 1m. Alertmanager groups by alert name and posts to Discord.
  - Grafana is the only monitoring service you can reach: `/grafana`, user `admin`, a random
    password from `.env`. 5 failed logins in 5 minutes lock that IP.
- [ci-cd](ci-cd/README.md)
  - The `ci` ruleset on `main`: 19 required checks, 1 approval, squash merge only, and
    `current_user_can_bypass: never`, even for the repo owner.
  - Six images, each built on native `ubuntu-24.04` (amd64) and `ubuntu-24.04-arm` (arm64) runners,
    no emulation. On `main`, a manifest job joins the two under `main-<shortsha>` and `latest`.
  - Pull deploy: `ft-deploy.timer` runs `deploy.sh` every 5 minutes: pull, check that all images
    come from one commit, migrate, `up -d`. GitHub stores no SSH key or password.
- [cloud-deploy](cloud-deploy/README.md)
  - `transcendence.dpdns.org` is one `A` record to `140.238.209.2`, TTL 300. The firewall opens
    22/tcp, 80/tcp, 443/tcp and 443/udp.
  - Caddy gets a Let's Encrypt certificate, renews it itself and keeps it in the `caddy-data`
    volume. HTTP gets `308` to HTTPS. HSTS (`max-age=31536000; includeSubDomains`, only in
    `Caddyfile.prod`) tells the browser to use HTTPS only, for a year.

## Run everything

```sh
make                    # checks, build, start, Playwright; ends with the app at https://localhost
make run                # build, start, migrate, seed, export the root CA (no checks)
make ci                 # everything the ci workflow runs, natively
make test-e2e           # Playwright on Chromium against the production stack
make monitoring-check   # every scrape target up, every rule healthy, Alertmanager found
make studio             # Prisma Studio for row 3, at http://127.0.0.1:5555
```

The Grafana password is in `.env`: `grep GRAFANA_ADMIN_PASSWORD .env`. If port 443 is taken,
set `HTTPS_PORT` in `.env`; the app is then at `https://localhost:<HTTPS_PORT>`.
