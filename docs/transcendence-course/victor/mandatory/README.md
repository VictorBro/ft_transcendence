# The mandatory part

> Defence row 1, the mandatory checks (no module, no account). What the subject requires from every
> project, how we meet each rule, and how to prove it live. One missing rule rejects the project.

## In one minute

- **One command.** `make` checks, builds and starts everything in Docker. `make run` skips the checks.
- **HTTPS.** Caddy is the only door. It holds the certificate, signed by its own local authority,
  and talks plain HTTP to `web` and `api` inside the Docker network, which the subject allows.
- **Secrets.** In `.env`, which git ignores. `.env.example` is committed with every secret empty.
  `make` generates the secrets, and the production compose file refuses to start without them.
- **Passwords.** argon2id. The salt is random per password and stored inside the hash string.
- **Validation.** One Zod schema checks each form twice: in the browser, then in the API.
- **Several users.** One session per login. Unique constraints and row locks settle races.
- **Clean console.** A Playwright "console gate" opens every page and fails on any error or warning.
- **Legal pages.** Privacy Policy and Terms of Service, real text in 3 languages, in every footer.

## Words to know

| Word | Simple meaning |
| --- | --- |
| TLS, HTTPS | Encryption between the browser and the server. HTTPS is HTTP inside TLS. |
| CA (certificate authority) | Who signs certificates. A browser trusts only the CAs it knows. |
| Hash, salt | A hash is a one-way fingerprint. The salt is random bytes mixed in, so equal passwords give different hashes. |
| Zod schema | A set of rules for data (type, length, format), checked while the code runs. |
| Race condition | Two requests at the same moment read the same old data, so a result is lost or counted twice. |
| Row lock (`FOR UPDATE`) | Postgres makes a second transaction wait until the one holding the row ends. |
| Console gate | Our browser test that fails if a page logs any error or warning. |

## How it works

### The checklist

The rules are the subject's mandatory list ([summary.md](../../../subject/summary.md)).

| Requirement | How we meet it | Proof |
| --- | --- | --- |
| Frontend, backend, database | Next.js (`web`), NestJS (`api`), PostgreSQL through Prisma (`db`) | [compose.yml](../../../../compose.yml) |
| Docker, one command | `make` | [Makefile](../../../../Makefile), target `all` |
| Commits from all, clear messages | commitlint in the commit hook and in CI | `git shortlog -sn` |
| Latest stable Chrome | The browser suite runs on Chromium in every `make` and in CI | `make test-e2e` |
| No console error or warning | The console gate on every page | [console.spec.ts](../../../../e2e/tests/console.spec.ts) |
| Privacy Policy, Terms of Service | Real text in 3 languages, a link in every footer | `/en/privacy`, `/en/terms` |
| Several users at once | Sessions, transactions, row locks, unique constraints, Socket.IO | [finish.e2e-spec.ts](../../../../apps/api/test/finish.e2e-spec.ts) |
| A CSS framework, responsive | Tailwind CSS; every page fits a 360 px phone | [layout.spec.ts](../../../../e2e/tests/layout.spec.ts) |
| `.env` ignored, `.env.example` committed | `.gitignore`, a CI job, empty secrets | `git check-ignore -v .env` |
| Clear schema with relations | `schema.prisma`, 12 models | [schema.prisma](../../../../apps/api/prisma/schema.prisma) |
| Hashed and salted passwords | argon2id | [auth.service.ts](../../../../apps/api/src/auth/auth.service.ts) |
| Forms validated on both sides | One Zod schema from `@ft/shared` | [user.ts](../../../../packages/shared/src/schemas/user.ts) |
| HTTPS from outside | Caddy, the only service with published ports in `compose.yml` | `https://localhost` |

### One command: what `make` runs

`make` alone runs the target `all` (`.DEFAULT_GOAL := all`), inside the devcontainer
([Makefile](../../../../Makefile#L188-L195)):

```make
all: ALL_STARTED := $(shell date +%s)
all: env-file
	@$(MAKE) --no-print-directory ci
	@$(MAKE) --no-print-directory run LLM_PROVIDER=fixture LLM_API_KEY=
	@$(MAKE) --no-print-directory monitoring-check
	@$(MAKE) --no-print-directory playwright
	@$(MAKE) --no-print-directory llm-spend-check SINCE=$(ALL_STARTED)
	@$(MAKE) --no-print-directory up
```

1. `env-file` copies `.env.example` to `.env` if there is none, and fills the empty
   `SESSION_SECRET`, `GRAFANA_ADMIN_PASSWORD` and `GRAFANA_SECRET_KEY` with 24 random bytes in hex.
2. `ci` runs every CI check: format, lint, typecheck, unit tests, build, API tests on real Postgres
   and Redis.
3. `run` builds and starts the production stack (`compose.yml` + `compose.prod.yml`), waits up to
   300 s for the healthchecks, migrates, seeds, and exports Caddy's root CA.
4. `monitoring-check` checks every Prometheus target is up. `playwright` runs the browser suite on
   Chromium, console gate included. `llm-spend-check` proves no LLM call was made.
5. `up` starts the API again on the LLM provider `.env` names. `make` ends with `ALL GREEN` and the address.

### HTTPS with a local certificate

The browser speaks HTTPS to Caddy. Caddy speaks plain HTTP to `web:3000` (pages) and `api:3001`
(`/api` and `/ws`), inside the Docker network.

- Caddy publishes 80 and 443, plus 443/udp for HTTP/3. `HTTPS_PORT` in `.env` moves the host side:
  on a 42 machine (rootless Docker cannot publish 443), `.devcontainer/initialize.sh` writes the
  first free port from 8443 up. `make` prints the right address.
- `local_certs` in the [Caddyfile](../../../../infra/caddy/Caddyfile) makes Caddy sign with its own
  CA, kept in the `caddy-data` volume. `make certs` (part of `make run`) copies the root to
  `certs/ft-local-root.crt` (git-ignored) and prints how to trust it in each browser.
- On the default ports, `http://` gets `308 Permanent Redirect` to `https://`.
- Headers on every answer: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy`, `Permissions-Policy`. HSTS is only in `Caddyfile.prod`, for a real domain: it
  ignores the port, so on `localhost` it would force HTTPS on every other project there.

### Secrets

- `.gitignore` has `.env`, `.env.*` and `!.env.example`: every copy is ignored, the template is kept.
- `.env.example` has every secret empty. `scripts/check-env-example.sh` fails if a required one gets
  a value.
- `compose.prod.yml` has no fallback for `SESSION_SECRET` and the two Grafana keys.
  `${VAR:?message}` stops compose when the value is empty ([compose.prod.yml](../../../../compose.prod.yml#L37)):

```yaml
      SESSION_SECRET: ${SESSION_SECRET:?run make, which writes one into .env, or set SESSION_SECRET}
```

- The API refuses to boot with a `SESSION_SECRET` under 32 characters ([app.setup.ts](../../../../apps/api/src/app.setup.ts)).
- The pre-push hook runs `check-env-example.sh`, which fails if `.env` is tracked or staged. In CI,
  the `.env hygiene` job fails if any dotenv file is tracked, and `gitleaks` scans the commits for
  secrets ([hygiene.yml](../../../../.github/workflows/hygiene.yml)).

### Hashed and salted passwords

[apps/api/src/auth/auth.service.ts](../../../../apps/api/src/auth/auth.service.ts#L13-L25)

```ts
const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;
// ...
const DUMMY_HASH = argon2.hash('timing-equaliser', ARGON2_OPTIONS);
```

- OWASP's second recommended argon2id configuration: 19 MiB of memory, 2 iterations, parallelism 1.
- The stored string is `$argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>`. Salt and settings are
  inside, so `argon2.verify(hash, password)` needs nothing else.
- A login with an unknown email still runs one `verify` against `DUMMY_HASH`. Both failures take the
  same time and give the same code, `auth.invalidCredentials`, so nobody learns which emails exist.
- The hash never leaves the API: `toSessionUser` copies a fixed list of fields, without it.

### Validation on both sides, with one schema

The rules live once, in `packages/shared` (`@ft/shared`). Signup as the example: the browser sends
nothing if the form is wrong; the API checks the same rules again and answers 400 with the codes
([user.ts](../../../../packages/shared/src/schemas/user.ts#L52-L58)):

```ts
export const PasswordSchema = z
  .string('password.required')
  .min(12, 'password.tooShort')
  .max(128, 'password.tooLong')
  .regex(/[a-z]/, 'password.needsLowercase')
  .regex(/[A-Z]/, 'password.needsUppercase')
  .regex(/\d/, 'password.needsDigit');
```

- `CreateUserSchema` (email, display name, password, locale) uses it. `SignUpFormSchema` adds
  `confirmPassword`, which only the browser needs.
- The browser runs `SignUpFormSchema.safeParse(...)` before sending
  ([signup-form.tsx](../../../../apps/web/app/[locale]/(main)/signup/signup-form.tsx#L28-L37)).
- The API runs the same rules: `SignUpDto extends createZodDto(CreateUserSchema)`
  ([auth.dto.ts](../../../../apps/api/src/auth/auth.dto.ts#L21)), checked by the global
  `CodeValidationPipe` ([app.setup.ts](../../../../apps/api/src/app.setup.ts#L74)).
- A rule's message is a code, such as `password.tooShort`. The API sends codes, never sentences;
  the browser translates them ("Password needs at least 12 characters" in `messages/en.json`).

**Size limits.**

| What | Limit and answer | Where |
| --- | --- | --- |
| A JSON body | 100 kB, then `413 request.tooLarge` | The default of Express's JSON parser, which `NestFactory.create` turns on ([main.ts](../../../../apps/api/src/main.ts)). We keep it. [error-code.filter.ts](../../../../apps/api/src/error-code.filter.ts) turns the 413 into the code. |
| An avatar | 2 MiB, then `413 avatar.invalidFile` | `MAX_AVATAR_BYTES = 2 * 1024 * 1024` in [user.ts](../../../../packages/shared/src/schemas/user.ts), used by the profile form and by multer's `limits: { fileSize }` in [users.controller.ts](../../../../apps/api/src/users/users.controller.ts) |
| A Socket.IO message | 16 KiB (Socket.IO's default is 1 MB) | `maxHttpBufferSize: 16_384` in `GATEWAY_OPTIONS`, [socket.gateway.ts](../../../../apps/api/src/gateway/socket.gateway.ts) |

### Several users at once

**One concrete race.** A daily goal of 60 minutes is 6 lessons. Two tabs finish lessons 5 and 6 at
the same instant. Without a lock, both transactions count 5, and the goal is never met. Lesson
attempts and goal changes call `lockCourse` first, inside `prisma.$transaction`: the second one
waits on the course row, then reads what the first wrote and counts 6. The goal is met once, the
streak moves once. Raw SQL is only for the lock, because Prisma has no `FOR UPDATE`
([goal.ts](../../../../apps/api/src/lessons/goal.ts#L64-L74)):

```ts
export async function lockCourse(
  // ...
): Promise<UserLevel | null> {
  await tx.$queryRaw`
    SELECT id FROM "UserLevel"
    WHERE "userId" = ${userId}::uuid AND "lang" = ${lang}::"Language"
    FOR UPDATE`;
  return tx.userLevel.findUnique({ where: { userId_lang: { userId, lang } } });
}
```

**Races the database catches.** Two signups with the same email at once: the unique constraint lets
one in, and Prisma reports the other as `P2002` ([auth.service.ts](../../../../apps/api/src/auth/auth.service.ts#L58-L69)):

```ts
      // P2002 is the unique constraint on email or displayName. Caught rather
      // than pre-checked: a SELECT before INSERT still races another signup.
      // ...
        throw new ConflictException('auth.identityTaken');
```

Crossed friend requests use the same catch: the second reads again and accepts the first. Other
writes put the check in the `where` of an `updateMany` and read the `count`.

**Logins and live updates.** Each login gets its own session in Redis (`sess:<id>`), so many people
and tabs work side by side. Changes reach other users live over Socket.IO (rows 12 and 13).

### No console errors or warnings

- `watchConsole` in [console-guard.ts](../../../../e2e/support/console-guard.ts) records every
  console `error` and `warning`, every `pageerror` (an uncaught exception) and every `requestfailed`.
- `settle` waits until the page is quiet (no request open for 500 ms after load, or the engine's
  `networkidle`, at most 20 s). Then [console.spec.ts](../../../../e2e/tests/console.spec.ts)
  expects an empty list, on every route of `e2e/support/routes.ts`, signed out and signed in.
- A few lines pass on purpose, each matched narrowly, such as cancelled prefetch requests
  (`net::ERR_ABORTED`) and, on the 404 page, Chrome's line for the page's own 404 status.

### Privacy Policy and Terms of Service

- The text is data: `apps/web/lib/legal-content/en.ts`, `fr.ts` and `de.ts`, each with a title, an
  intro and numbered sections. `/[locale]/privacy` and `/[locale]/terms` render it.
- The privacy policy has 12 sections: scope, data we collect, why, the AI features, how long we keep
  data, who else sees it, cookies, your rights, security, age, changes, contact.
- `LegalFooter` is in every layout: the main, dashboard and messages shells, the error page, the 404.

### Container logs: the `x-logging` block

[compose.yml](../../../../compose.yml#L20-L30)

```yaml
x-logging: &logging
  driver: json-file
  options:
    max-size: 10m
    max-file: "3"
# ...
  caddy:
    logging: *logging
```

- `&logging` names the block (a YAML anchor). `*logging` pastes it (an alias) into each service.
  `docker compose -f compose.yml -f compose.prod.yml config` shows it pasted everywhere.
- An anchor works inside one file only. So `compose.deploy.yml` and `compose.deploy.monitoring.yml`
  have their own copy, and `scripts/check-monitoring-config.sh` checks that every deploy service
  has the caps.
- `json-file` writes one file per container on the Docker host, not in the container. `make logs`
  reads them. `docker inspect --format '{{.LogPath}}' ft_transcendence-caddy-1` prints the path:
  `<Docker root>/containers/<id>/<id>-json.log`. `docker info --format '{{.DockerRootDir}}'` prints
  the Docker root: `/var/lib/docker` on a rootful daemon. A rootless daemon, like on the 42
  machines, keeps it in your home, by default `~/.local/share/docker`.
- Why the caps: `json-file` keeps a log forever unless told otherwise, and Caddy's access log holds
  IP addresses. The Privacy Policy (section 5) says these logs are capped in size and rotated out,
  oldest first. The caps make it true: three files of 10 MB per container, at most.

## Why we built it this way

**Why does `make` run every check, and not only start the app?** It is the command the team runs
before every commit, so the evaluator's command is the most tested one. It starts the production
images that the console gate and Playwright test in CI. ([Makefile](../../../../Makefile),
[compose.prod.yml](../../../../compose.prod.yml))

**Why does `make` run in the devcontainer, and not on the host?** The devcontainer brings Node and
pnpm at the pinned versions. On the host, a build would use the wrong Node and pnpm store, so most
targets refuse and say why. ([README.md](../../../../README.md))

**Why `--frozen-lockfile`, and not a plain `pnpm install`?** pnpm installs exactly the versions in
`pnpm-lock.yaml`. If a `package.json` disagrees with it, the install fails instead of rewriting the
lockfile. "A CI run that is allowed to update the lockfile is testing a dependency tree that does
not exist on anyone's machine." The Dockerfiles and CI all use it ([action.yml](../../../../.github/actions/setup/action.yml)).

**Why one Caddy in front, and not `web` and `api` on their own ports?** One origin: no CORS, and the
session cookie stays first-party, so `httpOnly` costs nothing. One TLS entry point covers both apps.
([overview.md](../../../architecture/overview.md#why-one-origin-matters))

**Why Caddy's own CA locally, and not Let's Encrypt?** Let's Encrypt must validate a public domain,
and `localhost` is not one. The root stays in a volume, so you trust it once. The live server uses
Let's Encrypt (row 17). ([Caddyfile](../../../../infra/caddy/Caddyfile))

**Why argon2id, and not a fast hash like SHA-256?** A fast hash lets an attacker with the database
try billions of guesses a second. argon2id is slow and memory-hungry on purpose, and `memoryCost` is
what raises the attacker's cost. ([05-auth-and-users.md](../../../api/05-auth-and-users.md#password-hashing))

**Why one Zod schema in `@ft/shared`, and not class-validator DTOs?** The subject wants validation
on both sides, and two copies of the rules drift apart. One schema means one edit, and both sides
follow. `createZodDto` also gives Swagger the shape. ([auth.dto.ts](../../../../apps/api/src/auth/auth.dto.ts))

**Why test the console on the production build, with zero retries?** The dev server prints
hydration and fast-refresh warnings. A test that passes on the second try means a flaky app, and a
retry would hide it. ([playwright.config.ts](../../../../e2e/playwright.config.ts))

## Show it at the defence

Before: `make` green on the defence machine, the CA trusted in Chrome, DevTools open on the Console
tab for the whole defence. Run `curl` in a host terminal. Inside the devcontainer, write `caddy`
in place of `localhost` (`http://caddy/`, `https://caddy/api/...`).

1. **One command.** Show the end of `make`: `ALL GREEN`, then "The PRODUCTION stack is now running
   at https://localhost".
2. **HTTPS.** Open `https://localhost` (or the address `make` printed, such as `https://localhost:8443`).
   The padlock shows a certificate issued by "Caddy Local Authority - ECC Intermediate".
   `curl -I http://localhost/` answers `308 Permanent Redirect` on the default ports.
3. **Clean console.** Click through a few pages: no red and no yellow line in the Console tab.
4. **Secrets.** `git check-ignore -v .env` prints the rule that ignores it; `git ls-files .env.example`
   shows the template is tracked; `grep -n '^SESSION_SECRET=' .env.example` shows an empty value.
   `SESSION_SECRET= docker compose -f compose.yml -f compose.prod.yml config` stops with "required
   variable SESSION_SECRET is missing a value".
5. **Validation.** On `/en/signup`, type a valid email and name and the password `short`, then
   **Create account**: "Password needs at least 12 characters", and the Network tab shows no
   request. Then the API alone:

   ```bash
   curl --cacert certs/ft-local-root.crt https://localhost/api/auth/signup \
     -H 'content-type: application/json' \
     -d '{"email":"nope","displayName":"ab","password":"short"}'
   ```

   It answers 400 with `email.invalid`, `displayName.tooShort`, `password.tooShort`,
   `password.needsUppercase` and `password.needsDigit`.
6. **Legal pages.** The footer links open `/en/privacy` and `/en/terms`. Choose **Français** in the
   **Language** menu, then the footer link: `/fr/privacy`, "Politique de confidentialité". In German,
   `/de/terms` reads "Nutzungsbedingungen".
7. **Pages without JavaScript.** Row 4 shows it in full ([ssr.md](../../../modules/ssr.md#how-to-show-it-at-the-defence)).
   Ctrl+Shift+P in DevTools, "Disable JavaScript", reload `/en`: the text is still there. Then "Enable JavaScript".
8. **Hashes and users.** Row 3 shows the `$argon2id$...` hash in `make studio`; rows 11 to 13, two users live.

## Tests

| File | What it proves |
| --- | --- |
| [schemas.test.ts](../../../../packages/shared/src/schemas/schemas.test.ts) | The signup rules of `CreateUserSchema` and `SignUpFormSchema` |
| [auth.service.spec.ts](../../../../apps/api/src/auth/auth.service.spec.ts) | An argon2id hash is stored, never the password; the `P2002` race becomes a 409 |
| [auth.e2e-spec.ts](../../../../apps/api/test/auth.e2e-spec.ts) | A weak password gets 400, a duplicate email 409; the cookie is `httpOnly` |
| [error-codes.e2e-spec.ts](../../../../apps/api/test/error-codes.e2e-spec.ts) | A body over the parser limit gets `413 request.tooLarge` |
| [finish.e2e-spec.ts](../../../../apps/api/test/finish.e2e-spec.ts) | Two finishes at the same instant meet the day once |
| [legal.test.ts](../../../../apps/web/lib/legal.test.ts) | Each legal document, in each language: 1500+ characters, no empty section |
| [legal.spec.ts](../../../../e2e/tests/legal.spec.ts) | Both pages answer 200, render 1500+ characters, and are in every footer |
| [i18n.spec.ts](../../../../e2e/tests/i18n.spec.ts) | `/fr/privacy` and `/de/terms` show French and German text |
| [console.spec.ts](../../../../e2e/tests/console.spec.ts) | Every route logs nothing |

```bash
make                             # all of the below, then the running app
make test                        # unit tests (Vitest) in every package
make ci                          # every CI check, with the API tests on real Postgres and Redis
make test-e2e                    # Playwright on Chromium against the production stack
./scripts/check-env-example.sh   # the .env rules
```

## Questions an evaluator may ask

**Traffic between containers is plain HTTP. Is that allowed?** Yes. The subject asks HTTPS for every
connection from outside. TLS ends at Caddy, and nothing behind it leaves the Docker network.

**Two people sign up with the same email at the same moment?** The unique constraint lets one row
in. The other insert fails with `P2002`, and that person gets `409 auth.identityTaken`.

**What if I send a huge JSON body?** Express's JSON parser stops at 100 kB, before the request
reaches our pipe or controller. The API answers 413 with the code `request.tooLarge`.

**Chrome says the certificate is not trusted. Why?** It is signed by Caddy's own CA, which Chrome
does not know yet. `make certs` writes `certs/ft-local-root.crt` and prints the import command.

**What if someone commits `.env`?** `.gitignore` stops it. If it is forced, the pre-push hook and
the `.env hygiene` job fail, and `gitleaks` scans the commits for secrets.

**I opened a wrong URL and the console shows a 404 line. An error?** It is Chrome reporting the
page's own status, 404, the right answer for a missing page. The gate accepts that one line, only on
a route that must answer 404.

**Do you test in Chrome?** Every `make` and every CI run drive Chromium, the engine of Chrome, with
Playwright. The defence itself runs in Chrome, with the console open.

**How does a fresh clone start with no `.env`?** `make` runs `env-file` first: it copies
`.env.example` and generates the secrets. The other values have local defaults in `compose.yml`.

## Go deeper

- [subject/summary.md](../../../subject/summary.md): the subject's mandatory list.
- [architecture/overview.md](../../../architecture/overview.md#why-one-origin-matters): the routes behind Caddy.
- [api/05-auth-and-users.md](../../../api/05-auth-and-users.md#password-hashing): hashing, sessions, the signup route.
- [api/02-boot-and-request-flow.md](../../../api/02-boot-and-request-flow.md): `app.setup.ts`; Step 5 is the pipe and the error filter.
- [modules/orm.md](../../../modules/orm.md#transactions-and-races): every transaction, lock and caught race.
- [modules/i18n.md](../../../modules/i18n.md#how-to-show-it-at-the-defence): the language switch, legal pages included.
- [modules/custom-cloud-deploy.md](../../../modules/custom-cloud-deploy.md): Let's Encrypt and HSTS on the live server.
