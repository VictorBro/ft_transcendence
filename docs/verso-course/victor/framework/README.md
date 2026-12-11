# The framework: NestJS, Next.js and the monorepo

> Defence row 2, Framework (Major, 2 points), plus the SSR basics of row 4: the monorepo, how NestJS
> starts and handles a request, how Next.js renders, how the two apps talk, and the Docker setup.

## In one minute

- **One rule:** "NestJS owns all business logic and data access. Next.js does presentation and SSR
  only." `apps/web` holds no Prisma client and no server actions.
- **One address.** Caddy (the web server in front) sends `/api` and `/ws` to NestJS (port 3001),
  `/grafana` to Grafana, the rest to Next.js (port 3000). One origin: no CORS, first-party cookie.
- **One repo.** pnpm links the `@ft/*` packages into both apps. `@ft/shared` holds the Zod schemas,
  so browser and API check the same rules. Turborepo orders and caches the tasks.
- **NestJS starts in three moves:** build every provider once, add the global rules
  (`configureApp`), then `listen` on `0.0.0.0:3001`, which first runs `init()`.
- **A request goes** middleware → guards → pipe → controller → service. Any error leaves through one
  filter that answers with an error code. Every route is private unless marked `@Public()`.
- **Next.js renders on the server:** pages are server components that call `http://api:3001` with
  the visitor's cookie. Only parts with clicks or state are client components.

## Words to know

| Word              | Simple meaning                                                                          |
| ----------------- | --------------------------------------------------------------------------------------- |
| Monorepo          | One git repo that holds several apps and packages.                                      |
| Provider          | A class NestJS builds and hands to whoever asks for it (a service, a guard).            |
| Decorator         | The `@Something()` above a class, method or argument: information NestJS reads later.   |
| Server component  | A React component that runs only on the Next.js server. It can `await` data.            |
| Client component  | A file that starts with `'use client'`: it also runs in the browser (state, clicks).    |
| Same origin       | Same scheme, host and port. Page and `/api` share one, so the browser sends the cookie. |

## How it works

### 1. The monorepo map

```text
apps/web                @ft/web            Next.js 16 + React 19: the pages
apps/api                @ft/api            NestJS 11: all rules and all data
packages/shared         @ft/shared         Zod schemas and socket events, compiled to dist/
packages/ui             @ft/ui             a few React components, shipped as source
packages/tsconfig       @ft/tsconfig       TypeScript presets: base, library, nest, nextjs
packages/eslint-config  @ft/eslint-config  ESLint presets: base, nest, next
e2e                     @ft/e2e            the Playwright browser tests
```

`@ft` is an npm **scope**, a prefix we chose. It is defined by the `"name"` field of each
`package.json` (`"name": "@ft/shared"`). Every package is `"private": true`: nothing is published.
[pnpm-workspace.yaml](../../../../pnpm-workspace.yaml) lists the workspace folders, and
`"@ft/shared": "workspace:*"` in [apps/web/package.json](../../../../apps/web/package.json) means "the
local folder, never the npm registry": pnpm links `apps/web/node_modules/@ft/shared` to `packages/shared`.
`@ft/shared` is compiled to `dist/` because NestJS loads it at run time; `@ft/ui` ships source,
compiled by Next.js (`transpilePackages` in [next.config.ts](../../../../apps/web/next.config.ts)).

### 2. Turborepo: the right order, and a cache

[turbo.json](../../../../turbo.json#L14-L17)

```jsonc
    "build": {
      "dependsOn": ["^build", "db:generate"],
      "outputs": ["dist/**", ".next/**", "!.next/cache/**"]
    },
```

- `^build` means "first build the packages I depend on": `@ft/shared` writes `dist/` before the
  apps compile against it. `db:generate` (`prisma generate`, api only) makes the Prisma client, so
  a fresh clone builds with no manual step. `lint`, `typecheck` and `test` depend on the same two.
- **Cache:** turbo hashes a task's inputs (its files, `.nvmrc`, `.prettierrc`, `.prettierignore`,
  `CI`, `NODE_ENV`). A hash it has seen replays the saved `outputs` from `.turbo/cache` instead of
  running. `db:generate`, `dev` and `start` have `"cache": false`.
- `pnpm run ci` is `pnpm run format:check && turbo run lint typecheck test:cov build`.

### 3. TypeScript presets, CommonJS and ESM

[packages/tsconfig](../../../../packages/tsconfig) holds the presets each package `extends`: `base.json`
(`strict`, `ES2023`), `nest.json` for the api (`module: commonjs`, `experimentalDecorators`,
`emitDecoratorMetadata`), `nextjs.json` for web (`module: esnext`, `noEmit`: Next compiles), and
`library.json` for `@ft/shared` (`module: commonjs`, `.d.ts` type files).

**CommonJS vs ESM** are Node's two module systems: `require()`/`module.exports` (older) and
`import`/`export` (the standard). We always write `import`; the compiler outputs what the package
needs. The api is CommonJS (`module: commonjs`, no `"type": "module"`). `@ft/shared` is CommonJS too,
"so the NestJS runtime can require the package directly while the Next bundler still consumes it".
A `.mts` file is always ESM: [vitest.config.mts](../../../../apps/api/vitest.config.mts) is `.mts`
because "this package is CommonJS", and Vite refuses ESM syntax in a file it loads as CommonJS.

### 4. How NestJS starts

[apps/api/src/main.ts](../../../../apps/api/src/main.ts#L14-L32) (its line 1 is `import 'reflect-metadata'`)

```ts
async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  // ...
  await app.listen(Number(process.env.PORT ?? DEFAULT_PORT), '0.0.0.0');
  // ...
}

void bootstrap();
```

1. `NestFactory.create(AppModule)` follows every `imports` from `AppModule`, builds every provider
   once, and creates the Express server inside.
2. `configureApp(app)` ([app.setup.ts](../../../../apps/api/src/app.setup.ts#L53-L124)) adds, in
   order: the `httpMetrics` middleware (first, so it times rejections too); the prefix `api`;
   avatar files under `/api/uploads/avatars`; `trust proxy` 1 (Caddy is one hop, so Express
   believes its `X-Forwarded-Proto` and `X-Forwarded-For`); the global `CodeValidationPipe` and
   `ErrorCodeFilter`; sessions in Redis (cookie `ft.sid`, keys `sess:<id>`, 7 days renewed on each
   request, `httpOnly`, `secure` in production, `sameSite: 'lax'`); the same session on WebSockets
   (`SessionIoAdapter`); Swagger at `/api/docs`.
3. `app.listen` first runs `init()`: NestJS's own `listen()` does `await this.init()` when the app
   is not initialized yet. `init()` adds the JSON body parser, binds the WebSocket gateways,
   registers the routes, then runs each `onModuleInit()`: Postgres connects (`SELECT 1`), Redis
   connects. That is why the WebSocket adapter is set "before init, which is when gateways bind".
4. It listens on `0.0.0.0` (every network interface, not only loopback), so Caddy and web reach
   it. Then Prometheus metrics open on a second port, `9464`, internal only.

The start code sits in an `async` function because the file is CommonJS, which has no top-level
`await`. `void bootstrap()` starts it and says on purpose "I do not wait for this Promise".
If start fails (say, a `SESSION_SECRET` under 32 characters), the Promise rejects and the process
stops. The Supertest tests call `configureApp(app)` then `app.init()`, with no `listen`.

### 5. Dependency injection and singletons

A **module** groups one feature: controllers (HTTP routes), providers, and `exports`.
[AppModule](../../../../apps/api/src/app.module.ts) lists the feature modules. With **dependency
injection** (DI), a class asks for what it needs in its constructor, and NestJS hands it over:

[apps/api/src/auth/auth.guard.ts](../../../../apps/api/src/auth/auth.guard.ts#L14-L19)

```ts
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}
```

Types vanish after compiling, so how does NestJS know them? `emitDecoratorMetadata` makes the
compiler write a hidden note on each decorated class, under the key `design:paramtypes`: the list of
its constructor types. In `dist/auth/auth.guard.js`, `nest build` writes
`__metadata("design:paramtypes", [core_1.Reflector, auth_service_1.AuthService])`.
`reflect-metadata` is the library that stores and reads these notes. So an injected class is never
imported with `import type` (erased, and the note with it): `@ft/eslint-config/nest` turns the
`consistent-type-imports` lint rule off.

**Singletons:** each provider is built once and shared. There is one `PrismaService` and one
`RedisService` ("The one Redis connection"), and `configureApp` gets that same object with
`app.get(RedisService)`. `PrismaModule` and `RedisModule` are `@Global()`: any module can inject them.

### 6. The life of a request

| Step       | When it runs                               | Ours                                                                   | Fails with  |
| ---------- | ------------------------------------------ | ---------------------------------------------------------------------- | ----------- |
| Middleware | before a route is picked; every request    | `httpMetrics` (timing), `express-session` (loads `req.session`)        |             |
| Guard      | the route is known, so it reads decorators | `IdentityThrottlerGuard` (100 a minute per account or IP), `AuthGuard` | 429, 401    |
| Pipe       | per argument, just before the method       | `CodeValidationPipe` (every body), `LangParam`, `UserIdParam`          | 400 + codes |
| Filter     | when anything above throws                 | `ErrorCodeFilter`: every error reply carries a code                    | same status |

Then the controller method calls its service. **Global guards:** a provider under the special token
`APP_GUARD` runs on every route. `AppModule` registers `IdentityThrottlerGuard` this way, and
[auth.module.ts](../../../../apps/api/src/auth/auth.module.ts#L13) has `{ provide: APP_GUARD, useClass: AuthGuard }`.

**One schema, both sides.** [user.ts](../../../../packages/shared/src/schemas/user.ts#L175-L182) in
`@ft/shared`, then [auth.dto.ts](../../../../apps/api/src/auth/auth.dto.ts#L24) in the api:

```ts
export const UpdateProfileSchema = z
  .object({
    displayName: DisplayNameSchema.optional(),
    locale: LocaleSchema.optional(),
    timeZone: TimeZoneSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'profile.noChanges');
export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;
// ...
export class UpdateProfileDto extends createZodDto(UpdateProfileSchema) {}
```

`z.infer` turns the schema into a TypeScript type. `createZodDto` turns it into a class, which still
exists at run time (a type does not): `PATCH /api/users/me` declares `@Body() body: UpdateProfileDto`
([users.controller.ts](../../../../apps/api/src/users/users.controller.ts#L138-L148)), so the global
pipe finds the schema through that type (`design:paramtypes` again), and Swagger documents it.
The service then runs `this.prisma.user.update({ where: { id: userId }, data: input })`.

**Omitted field vs `null`:** an omitted field is not in the parsed object, so Prisma leaves that
column as it is (`{"locale":"fr"}` changes only the locale). `null` fails the schema:
`{"displayName":null}` gives 400 `displayName.tooShort`. `{}` gives 400 `profile.noChanges`, and so
does `{"avatarUrl":"x"}`, because `z.object` drops unknown keys.

### 7. How Next.js renders (SSR basics)

- Every `page.tsx` is a **server component** (none starts with `'use client'`): it `await`s its data
  from NestJS and sends finished HTML. Parts with state or clicks (forms, the lesson player, the
  chat) are client components; React **hydrates** them in the browser (attaches the click handlers).
- A page that reads the session sets `export const dynamic = 'force-dynamic'`: rendered for each
  request, never cached ([profile/page.tsx](<../../../../apps/web/app/[locale]/(main)/profile/page.tsx>)).
- [proxy.ts](../../../../apps/web/proxy.ts) (Next.js 16's name for middleware) runs first: the
  `next-intl` middleware redirects `/login` to a language, such as `/en/login`, and it saves the last
  course in the `ft.lang` cookie ("a server component cannot set one during a render"). Its
  `matcher` skips `/api`, `/_next`, `/healthz` and paths with a dot.

### 8. How web talks to the API: two paths

```mermaid
sequenceDiagram
    participant B as Browser
    participant C as Caddy
    participant W as web (Next.js, port 3000)
    participant A as api (NestJS, port 3001)
    B->>C: GET /en/profile, cookie ft.sid
    C->>W: every path but /api, /ws, /grafana
    W->>A: GET http://api:3001/api/auth/me, same cookie, X-Forwarded-For
    A-->>W: JSON, checked with SessionUserSchema
    W-->>B: finished HTML
    B->>C: PATCH /api/users/me, the browser sends the cookie itself
    C->>A: /api prefix forwarded intact
    A-->>B: JSON
```

- **From the Next.js server:** [lib/api/api.ts](../../../../apps/web/lib/api/api.ts), "The only place
  apps/web talks to NestJS", calls `http://api:3001` (or `API_INTERNAL_URL`) in plain HTTP (TLS
  stops at Caddy). It copies the browser's cookies, passes `X-Forwarded-For` unchanged (the rate
  limit counts the visitor, not the web container), uses `cache: 'no-store'`, waits at most 10 s,
  and checks the JSON with Zod. Answers: `ok`, `signed-out` (401 only) or `unavailable` (the rest).
- [lib/auth/session.ts](../../../../apps/web/lib/auth/session.ts#L20-L22) wraps `loadSession` in React's
  `cache`: the layout and the page share one `/api/auth/me` call. `requireUser()` redirects to
  `/login` on `signed-out` and throws on `unavailable`, so the error page shows and the cookie stays.
- **From the browser:** [lib/api/api-client.ts](../../../../apps/web/lib/api/api-client.ts) calls
  `fetch('/api/...')` with `credentials: 'same-origin'`, through Caddy.

### 9. Docker images and compose files

Both Dockerfiles start (`base` stage) from `node:24.22.3-trixie-slim` (Debian) plus pnpm 11.28.11.
The build context is the repo root: pnpm needs the root lockfile and every workspace `package.json`.

| Stage         | What it does                                                         | Used by                  |
| ------------- | -------------------------------------------------------------------- | ------------------------ |
| `deps`        | copies only manifests and lockfile, `pnpm install --frozen-lockfile` | layer cache              |
| `dev`         | all dependencies; the source is mounted at run time                  | `compose.override.yml`   |
| `ci`          | source and tests                                                     | the unit tests job in CI |
| `build`       | `prisma generate` (api), then Nest `dist/` or Next `standalone`      | `prod`, migrate, seed    |
| `prune` (api) | `pnpm deploy --prod /out`: production dependencies only              | `prod`                   |
| `prod`        | plain Node, `tini`, user `node`, `HEALTHCHECK`, npm and npx deleted  | `compose.prod.yml`       |

**"Masked by a named volume".** In dev the repo is bind-mounted (shared live) over `/app`, so the
code you edit runs with hot reload. That mount would hide the `node_modules` the image installed for
Linux and show the host's. So [compose.override.yml](../../../../compose.override.yml#L35-L40) puts
a Docker named volume on top of each `node_modules` path: `${LOCAL_WORKSPACE_FOLDER:-.}:/app`, then
`web-node-modules-root:/app/node_modules`, `web-node-modules-web:/app/apps/web/node_modules`, and so
on. Each service runs `pnpm install --frozen-lockfile` at start ("about a second" when nothing
changed). `dist`, `src/generated` and `.next` are masked too, so root-owned files never reach the repo.

- [compose.yml](../../../../compose.yml): the shared map, "nothing dev-specific and nothing prod-specific".
- [compose.override.yml](../../../../compose.override.yml): Compose loads it automatically on top of
  `compose.yml`, so `docker compose up` (`make dev`) is dev: `dev` target, bind mounts, db and redis
  on `127.0.0.1` only.
- [compose.prod.yml](../../../../compose.prod.yml) (`make`, `make run`, `make up`): `prod` target,
  `restart: unless-stopped`, caddy waits for a healthy web and api, `SESSION_SECRET` required. Only
  caddy publishes ports: 80, 443, and 443/udp for HTTP/3.

**Two Caddyfiles, same routes.** [Caddyfile](../../../../infra/caddy/Caddyfile), mounted by
`compose.yml` (dev and `make`), serves `localhost` with Caddy's own certificate authority
(`local_certs`). [Caddyfile.prod](../../../../infra/caddy/Caddyfile.prod), copied next to
`compose.deploy.yml` for the cloud server, serves the real domain with Let's Encrypt, adds HSTS
(on `localhost` it would force HTTPS on every project of that machine), and passes the visitor's IP
on in `X-Forwarded-For`.

### 10. The devcontainer

1. "Reopen in Container" first runs [initialize.sh](../../../../.devcontainer/initialize.sh) on the
   host. On a rootless daemon (42 machines) the shell runs as `root`, and the HTTP and HTTPS ports
   move to 8080 and 8443 when those are free.
2. VS Code attaches to the `workspace` service, on the app's Docker network. Only `workspace`, `db`
   and `redis` start; `make dev` or `make` start the rest through the host's mounted Docker socket.
3. Most `make` targets refuse to run outside it, so everyone builds with the same Node and pnpm.

## Why we built it this way

- **Why NestJS plus Next.js, and not Next.js full-stack?** So "which runtime owns what" is a
  one-sentence answer. Next's server calls NestJS like the browser does, without leaving Docker, and
  both are in the subject's list of frameworks. ([overview.md](../../../architecture/overview.md#1-the-rule-that-explains-the-rest), [framework.md](../../../modules/framework.md#what-the-subject-asks))
- **Why NestJS for the API?** DI (the AI provider is swapped for a fake in tests), guards, the
  throttler, validation pipes, WebSocket gateways and Swagger come built in. Its modules give each
  feature a clear boundary. ([technical-plan.md](../../../architecture/technical-plan.md#1-stack))
- **Why one repo, and not two?** Both apps import one contract package, `@ft/shared`: "One edit,
  both sides." `workspace:*` links it with nothing to publish. pnpm keeps `node_modules` strict, and
  turbo caches tasks. ([index.ts](../../../../packages/shared/src/index.ts), [technical-plan.md](../../../architecture/technical-plan.md#1-stack))
- **Why one origin behind Caddy, and not CORS?** The session cookie is first-party: no CORS setup,
  no `SameSite=None`, and `httpOnly` costs nothing. Caddy is also the single HTTPS entry point.
  ([overview.md](../../../architecture/overview.md#why-one-origin-matters))
- **Why Zod in `@ft/shared`, and not class-validator?** The subject wants input checked on the
  server and in the browser. "Writing those rules twice guarantees the two copies drift apart." So
  both sides parse one schema and share its `z.infer` type. ([index.ts](../../../../packages/shared/src/index.ts))
- **Why private by default, and not a guard per route?** "The opposite default is how endpoints end
  up unprotected by omission." The guard re-reads the user on each request, so a deleted account
  loses access at once. ([auth.guard.ts](../../../../apps/api/src/auth/auth.guard.ts))
- **Why `APP_GUARD`, and not `app.useGlobalGuards()`?** With `APP_GUARD`, Nest builds the guard
  through DI, so it can receive services: `AuthGuard` needs `AuthService` and `Reflector`.
  ([02-boot-and-request-flow.md](../../../api/02-boot-and-request-flow.md#global-guards))
- **Why middleware, guard and pipe, and not one check?** Each sits where its information is.
  Middleware sees every request, even unknown routes ("interceptors run after guards, so they would
  never see the 401s"). A guard knows the handler, so it reads `@Public()`. A pipe sees one argument
  and its type. ([01-big-picture.md](../../../api/01-big-picture.md#66-the-request-pipeline))
- **Why is `configureApp()` its own function, and not inside `bootstrap()`?** `main.ts` and the
  Supertest tests both call it, "so both exercise the same request pipeline".
  ([app.setup.ts](../../../../apps/api/src/app.setup.ts#L49-L53))
- **Why three answers, and not two?** Only a 401 is a verdict on the visitor. A 429 or a restart
  says nothing about them, so a private page shows the error page and nobody is logged out. ([api.ts](../../../../apps/web/lib/api/api.ts#L39-L44))
- **Why Debian slim, and not Alpine?** Alpine uses musl, another C library. "Prisma engines + native
  modules (argon2) on musl/arm64 is a bug class", so we picked the base where they just work.
  ([technical-plan.md](../../../architecture/technical-plan.md#3-docker))

## Show it at the defence

1. `make run` (or `make`, which runs every check first) prints the app and API docs URLs: use them
   if 443 is taken. Keep the Console tab open the whole time: no error, no warning.
2. Open [apps/web/package.json](../../../../apps/web/package.json) (`next`, `react`) and
   [apps/api/package.json](../../../../apps/api/package.json) (`@nestjs/core` and the others).
3. `https://localhost/` sends you to a path with a language, such as `/en`: Next.js rendered it.
4. `https://localhost/api/docs`: the Swagger page NestJS builds. Show the `auth` or `friends` group.
5. `https://localhost/healthz/upstream` answers `{"status":"ok","service":"web","upstream":"api"}`:
   Next.js reached NestJS inside Docker. `https://localhost/api/health` answers `"service":"api"`.
6. Network tab, `https://localhost/en/signup`, fill the form, **Create account**: the request is
   `POST /api/auth/signup` on `localhost` (same origin), and you land on `/en/onboarding`.
7. One route end to end: [profile/page.tsx](<../../../../apps/web/app/[locale]/(main)/profile/page.tsx>)
   (`requireUser()`) → [session.ts](../../../../apps/web/lib/auth/session.ts) → [api.ts](../../../../apps/web/lib/api/api.ts)
   → `@Get('me')` in [auth.controller.ts](../../../../apps/api/src/auth/auth.controller.ts#L272-L278).
8. SSR, if asked: `view-source:https://localhost/en`, search "Learn a language with a tutor that
   adapts to you!". Row 4's JavaScript-off demo is in [ssr.md](../../../modules/ssr.md#how-to-show-it-at-the-defence).

## Tests

| File                                                                                       | What it proves                                                                                |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| [e2e/tests/smoke.spec.ts](../../../../e2e/tests/smoke.spec.ts)                             | Prod stack: home renders, health routes, "web reaches api over the internal network", 404     |
| [apps/api/test/app.e2e-spec.ts](../../../../apps/api/test/app.e2e-spec.ts)                 | The real app via `configureApp()`: `/api/health` with database and redis ok, `/api/docs-json` |
| [apps/api/test/error-codes.e2e-spec.ts](../../../../apps/api/test/error-codes.e2e-spec.ts) | Bad body, no session, unknown route, crash, rate limit: each answers with a code              |
| [apps/api/src/auth/auth.guard.spec.ts](../../../../apps/api/src/auth/auth.guard.spec.ts)   | `@Public` passes, no session is refused, a deleted user's session is destroyed                |
| [apps/web/lib/api/api.test.ts](../../../../apps/web/lib/api/api.test.ts)                           | Cookie and address forwarding, 401 = signed out, other failures = unavailable                 |
| [apps/web/lib/auth/session.test.ts](../../../../apps/web/lib/auth/session.test.ts)                   | `requireUser`: redirect to `/login` on 401, throw (no redirect) when the API is down          |

```sh
make ci                                                         # what CI runs, Supertest included
make test-e2e                                                   # Playwright on Chromium, smoke included
pnpm --filter @ft/api test src/auth/auth.guard.spec.ts
pnpm --filter @ft/web test lib/api/api.test.ts lib/auth/session.test.ts
```

## Questions an evaluator may ask

1. **Is Next.js your backend too?** No. Every API route is a NestJS controller method. Next.js only
   renders pages and answers its health routes (`/healthz`, `/healthz/api`, `/healthz/upstream`).
2. **What does `@ft` mean?** Our npm scope, written in each `package.json` `"name"`. `workspace:*`
   links the local folder; nothing is published.
3. **What does Turborepo add over pnpm?** Order across packages (`^build`, `db:generate` first) and a
   cache: an unchanged package is not built or tested again.
4. **What is SWC?** A fast TypeScript-to-JavaScript compiler. Vitest uses it for the api because
   "Neither esbuild nor a plain type-stripping transform emits that metadata" (`design:paramtypes`).
   `nest build` uses the TypeScript compiler (`tsc`), Nest CLI's default.
5. **What is `async`/`await`?** A Promise is a value that arrives later (a database answer). `await`
   pauses only this function while Node serves other requests. An `async` function returns a Promise.
6. **What does PATCH do with a missing field, and with `null`?** Missing: unchanged. `null`: 400
   with a code from the Zod schema. Empty body: `profile.noChanges`.
7. **What if the API is down while a page renders?** A private page throws, so Next shows the error
   page and the cookie stays. A public page shows the signed-out view. Nobody is logged out.
8. **Why do web and api publish no ports?** Caddy is the only way in. Web reaches `http://api:3001`
   on the Docker network, and the subject allows plain HTTP between containers.

## Go deeper

- [modules/framework.md](../../../modules/framework.md): the module page, code map, demo steps.
- [modules/ssr.md](../../../modules/ssr.md): row 4 in full, the JavaScript-off demo and its tests.
- [api/01-big-picture.md](../../../api/01-big-picture.md) section 6, NestJS from zero; [api/02-boot-and-request-flow.md](../../../api/02-boot-and-request-flow.md), each step of `configureApp` and `POST /api/auth/login` end to end.
- [web/01-react-and-nextjs.md](../../../web/01-react-and-nextjs.md): server and client components, fetching with cookies.
- [web/04-talking-to-the-api.md](../../../web/04-talking-to-the-api.md): both API clients, line by line.
- [architecture/overview.md](../../../architecture/overview.md): prod and dev diagrams, masked paths, devcontainer.
- [architecture/technical-plan.md](../../../architecture/technical-plan.md): the stack and its reasons, Docker rules, Makefile.
