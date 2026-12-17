# CI/CD pipeline, job by job

> The lookup page behind [README.md](README.md): every hook, every job, and the scripts they run.
> Read the README first. Come here when an evaluator points at one job and asks "what is this?".

## The hooks

[.husky/](../../../../.husky). All three are installed by `pnpm install` (the `prepare` script runs
husky). The Dockerfiles set `HUSKY=0`, so husky stays off inside an image build.

[.husky/pre-commit](../../../../.husky/pre-commit#L3-L12)

```sh
if [ "$(git branch --show-current)" = "main" ]; then
  printf 'Commits go on a branch, not on main. Start one:\n' >&2
  printf '  git switch -c feat/your-change\n' >&2
  exit 1
fi
# ...
pnpm exec lint-staged
```

lint-staged runs `prettier --write --ignore-unknown` on the staged files only (`package.json`).

[.husky/commit-msg](../../../../.husky/commit-msg#L5-L6)

```sh
pnpm dlx --package "@commitlint/cli@21.2.1" commitlint \
  --config .github/commitlint.config.mjs --edit "$1"
```

commitlint is fetched with `pnpm dlx`, not installed: it stays out of the app's dependencies. The
rules ([commitlint.config.mjs](../../../../.github/commitlint.config.mjs)) are Conventional Commits:
types `build chore ci docs feat fix perf refactor revert style test` in lower case, a subject
that is not capitalised and has no full stop, a header of at most 100 characters.

[.husky/pre-push](../../../../.husky/pre-push#L7-L10)

```sh
./scripts/assert-ts-version.sh
./scripts/check-env-example.sh
./scripts/check-app-boundaries.sh
pnpm exec turbo run lint typecheck
```

## ci.yml

Triggers: `pull_request`, and `push` to `main`. Default permission: `contents: read`.

| Job | What it runs |
| --- | --- |
| `typescript is pinned at 6.0.3` | [assert-ts-version.sh](../../../../scripts/assert-ts-version.sh): every `package.json`, the pnpm override, the lockfile and `node_modules` all say 6.0.3 |
| `format:check` | `pnpm run format:check` (Prettier) |
| `lint` | `pnpm run lint` (ESLint through turbo) |
| `typecheck` | `pnpm run typecheck` (`tsc --noEmit` through turbo) |
| `apps compile separately` | [check-app-boundaries.sh](../../../../scripts/check-app-boundaries.sh): `tsc --listFiles` for each app; fails if web compiles a file of `apps/api`, or the reverse |
| `monitoring config` | [check-monitoring-config.sh](../../../../scripts/check-monitoring-config.sh): `promtool check config`, `promtool test rules`, `amtool check-config`, `caddy validate`, with the pinned images |
| `unit tests (api)` | The api `ci` stage: `prisma migrate deploy`, `test:cov`, `test:e2e` (Supertest), against Postgres and Redis service containers |
| `unit tests (web)` | The web `ci` stage: `test:cov` |
| `package tests` | `turbo run test:cov --filter="./packages/*"`, on the runner |
| `build` | `pnpm run build`, after `ts-version` and `unit-tests` |

The test container joins the runner's network, so `127.0.0.1` reaches the service containers:

[.github/workflows/ci.yml](../../../../.github/workflows/ci.yml#L158-L168)

```yaml
          # --network host: a `services:` container publishes on the RUNNER, and
          # a plain `docker run` sits on its own bridge network where 127.0.0.1
          # is the container itself.
          docker run --rm \
            --network host \
            -e DATABASE_URL="postgresql://ft:ft_local_dev@127.0.0.1:5432/verso?schema=public" \
            -e REDIS_URL="redis://127.0.0.1:6379" \
            -e SESSION_SECRET="ci-only-session-secret-at-least-32-characters-long" \
```

## e2e.yml

Matrix: `browser: [chromium, firefox, webkit]` x `part: [lesson, rest]`, `fail-fast: false`, 20
minutes per job. `lesson` runs the specs that play lessons, `rest` every other spec, and
`content`, on Chromium only, every French A1 lesson (`E2E_PART` in
[playwright.config.ts](../../../../e2e/playwright.config.ts)). The API's rate limits are raised, so
no test waits for the next minute. WebKit's `rest` runs as two jobs, `--shard=1/2` and `--shard=2/2`.

The steps of one job:

1. **Pull the Playwright image**, while step 2 builds: `./scripts/playwright-in-image.sh --version`.
   The image is `mcr.microsoft.com/playwright:v<version>-noble`, the version read from
   `e2e/package.json`.
2. **Start the production stack**: `$COMPOSE up -d --build --wait --wait-timeout 300`, with
   `COMPOSE: docker compose -f compose.yml -f compose.prod.yml -f .github/compose.e2e.yml`. The last file publishes Caddy on `127.0.0.1` only: some runners already use port 443 on another address.
   `lesson` and `content` start `caddy` and what it needs, not the monitoring. No `.env`: only `SESSION_SECRET`
   and the two Grafana keys are set, as `ci-only-...` values.
3. **Wait for the proxy**: `curl` on `https://localhost/healthz`, up to 30 tries, 2 s apart.
4. **Apply migrations**: `make db-ready` (migrate, then seed, from the tooling image built locally).
5. **Run the suite**: `./scripts/playwright-in-image.sh test --project=<browser>`.
6. **Chromium `rest` only** (`STACK_CHECKS`): `./scripts/check-monitoring.sh`, then the API restart
   run (`E2E_RESTART: "1"`).
7. **On failure**: container logs (`--tail 400`) and the Playwright report as an artifact.
8. **Always**: `$COMPOSE down -v --remove-orphans`.

Then the gate job `playwright (production stack)`: `needs: suite`, `if: always()`, and
`test "$RESULT" = success`.

## hygiene.yml

Triggers: `pull_request` (types `opened, synchronize, reopened, edited`), and `push` to `main`.
`edited` is there so a renamed PR is linted again.

| Job | What it checks |
| --- | --- |
| `gitleaks` | Secrets in the full history (`fetch-depth: 0`): a secret committed then removed is still in git |
| `commitlint` | Every commit from the PR's base to its head, with `pnpm dlx --package "@commitlint/cli@21.2.1"` |
| `pr title` | [pr-title.sh](../../../../scripts/pr-title.sh). The only job with `pull-requests: write` |
| `.env hygiene` | No `.env` variant tracked anywhere, then [check-env-example.sh](../../../../scripts/check-env-example.sh) |
| `prisma migration drift` | The migrations match `schema.prisma` (below) |

`check-env-example.sh` runs five checks: `.env` is not tracked; `.env` has exactly the template's
keys; every `${VAR}` in a compose file is in `.env.example` and the reverse; every `process.env.X`
in the source is documented or injected; every `${VAR:?}` of a deploy file is empty in the
template. It never prints a value.

### The Prisma drift job

[.github/workflows/hygiene.yml](../../../../.github/workflows/hygiene.yml#L149-L189)

```yaml
    services:
      shadow-db:
        image: pgvector/pgvector:0.8.7-pg18-trixie
        # ...
      - name: prisma migrate diff
        env:
          # ...
          DATABASE_URL: postgresql://shadow:shadow@127.0.0.1:5432/postgres
          SHADOW_DATABASE_URL: postgresql://shadow:shadow@127.0.0.1:5432/shadow
        run: |
          # ...
          cd apps/api
          pnpm exec prisma migrate diff \
            --from-migrations ./prisma/migrations \
            --to-schema ./prisma/schema.prisma \
            --exit-code
```

- `--from-migrations` needs a real database to replay the SQL into: the **shadow database**.
  `SHADOW_DATABASE_URL` points to it, and [prisma.config.ts](../../../../apps/api/prisma.config.ts#L17-L19)
  passes it to Prisma only when it is set.
- The service is `pgvector`, not plain Postgres, because the migrations need that extension.
- `DATABASE_URL` points to the built-in `postgres` database of the same Postgres server. Prisma
  refuses (P3025) a shadow that is also the main database, and nothing is written to `postgres`.
- `--exit-code`: 0 means they agree; 2 means drift, and the job prints "Run 'pnpm --filter @ft/api
  exec prisma migrate dev --create-only' and commit the SQL."
- `cd apps/api`, not `pnpm --filter @ft/api exec`: the filtered form reports the child's 2 as a 1.

Locally, `make ci` runs [check-prisma-drift.sh](../../../../scripts/check-prisma-drift.sh) (the same
diff, with a throwaway `ft_drift_shadow` database on the dev Postgres) and
[check-prisma-format.sh](../../../../scripts/check-prisma-format.sh) (formats a copy of
`schema.prisma` and diffs it, so the real file is never rewritten).

### The PR title script

[scripts/pr-title.sh](../../../../scripts/pr-title.sh#L46-L50)

```bash
if [ "$(printf '%s' "$subjects" | grep -c . || true)" = '1' ]; then
  derived="$subjects"
elif [[ "$BRANCH" =~ ^(${types})/(.+)$ ]]; then
  derived="${BASH_REMATCH[1]}: ${BASH_REMATCH[2]//[-_]/ }"
fi
```

A valid title is left alone. A bad one is replaced by the only commit's subject, or by the branch
name (`type/slug`). The accepted types are read from the commitlint config, so the two never
differ. Then `gh pr edit --title`, and the log prints `Renamed to: ...`.

## images.yml

Triggers: `push` to any branch (`"**"`) and to `v*` tags. Permissions: `contents: read`,
`packages: write`, `security-events: write`. `PUSH` is false on a fork, which builds but does not
push.

**Build job**, `build <image> (<arch>)`, 6 images x 2 runners, 45 minutes max:

1. Resolve the image name in lower case (GHCR refuses capitals): `ghcr.io/victorbro/ft_transcendence/<image>`.
2. `docker/metadata-action` makes the OCI labels, `org.opencontainers.image.revision` included.
3. `prod` images only: build into the local daemon, Trivy as a table (log), Trivy as SARIF (the
   scan format GitHub reads), upload to the Security tab (one category per image and arch).
4. Log in to `ghcr.io` with `GITHUB_TOKEN`, then push by digest:

[.github/workflows/images.yml](../../../../.github/workflows/images.yml#L198-L207)

```yaml
          outputs: type=image,name=${{ steps.image.outputs.ref }},push-by-digest=true,name-canonical=true,push=true

      # The digest is passed to the merge job as an empty file named after it:
      # artifacts move between jobs, job outputs from a matrix do not.
      - name: Record the digest
        if: env.PUSH == 'true'
        run: |
          mkdir -p "${{ runner.temp }}/digests"
          digest="${{ steps.push.outputs.digest }}"
          touch "${{ runner.temp }}/digests/${digest#sha256:}"
```

The Trivy step ([images.yml](../../../../.github/workflows/images.yml#L129-L138)):

```yaml
        uses: aquasecurity/trivy-action@ed142fd0673e97e23eac54620cfb913e5ce36c25 # v0.36.0
        with:
          version: v0.76.2
          image-ref: scan/${{ matrix.image.name }}:${{ github.sha }}
          format: table
          severity: CRITICAL,HIGH
          # A vulnerability with no released fix cannot be actioned by us.
          ignore-unfixed: true
          vuln-type: os,library
          exit-code: "0"
```

Trivy pulls its vulnerability database with the job's token (`TRIVY_USERNAME`, `TRIVY_PASSWORD`):
anonymous pulls are rate limited, and a rate-limit failure would look like a security finding.

**Manifest job**, `manifest <image>`, 6 jobs, after all builds: download `digests-<image>-*`,
compute the tags with `docker/metadata-action`, `docker buildx imagetools create`, then
`docker buildx imagetools inspect` on the new tag.

| Event | Tags |
| --- | --- |
| Push to a side branch | `<branch>-<shortsha>` |
| Push to `main` | `main-<shortsha>`, `latest` |
| Tag `vX.Y.Z` | `X.Y.Z`, `X.Y`, `X` |

## devcontainer.yml

Only on a PR that touches `.devcontainer/**`, `.nvmrc`, `package.json`, `compose.yml`,
`compose.override.yml`, `.env.example` or the workflow. One job, `devcontainer image`:

1. Build `.devcontainer/Dockerfile`.
2. `node -v` and `pnpm -v` in the image equal `.nvmrc` and `packageManager`.
3. Start the `workspace` service with compose, as root and as `node`, and reach Docker from it.
4. Run `.devcontainer/initialize.sh` under `dash` against a fake rootless daemon: it must write
   `WORKSPACE_USER=root` and the socket path, and a second run must change nothing.

## The 19 required checks

From `gh api repos/VictorBro/ft_transcendence/rulesets/20536130`:

- `ci`: `typescript is pinned at 6.0.3`, `format:check`, `lint`, `typecheck`,
  `apps compile separately`, `unit tests (api)`, `unit tests (web)`, `package tests`, `build`.
- `e2e`: `playwright (production stack)`.
- `hygiene`: `gitleaks`, `commitlint`, `pr title`, `.env hygiene`, `prisma migration drift`.
- `images`: `build api (amd64)`, `build api (arm64)`, `build web (amd64)`, `build web (arm64)`.

Same ruleset: `required_approving_review_count: 1`, `dismiss_stale_reviews_on_push: true`,
`required_review_thread_resolution: true`, `allowed_merge_methods: ["squash"]`,
`strict_required_status_checks_policy: true` (branch up to date), rules `deletion` and
`non_fast_forward`, `bypass_actors: []`.

## Dockerfile stages

| Stage | apps/api/Dockerfile | apps/web/Dockerfile |
| --- | --- | --- |
| `base` | `node:24.22.3-trixie-slim`, openssl, ca-certificates, procps, pnpm 11.28.11 | `node:24.22.3-trixie-slim`, pnpm 11.28.11 |
| `deps` | Manifests only, `pnpm install --frozen-lockfile --filter @ft/api...` | Same, `--filter @ft/web...` |
| `ci` | Source, `prisma generate`, builds `@ft/shared`. CI runs the tests here | Source, builds `@ft/shared`. CI runs the tests here |
| `build` | `prisma generate`, `pnpm --filter "@ft/api..." run build`. Published as `tooling` | `pnpm --filter "@ft/web..." run build` (Next standalone) |
| `prune` | `pnpm --filter @ft/api deploy --prod /out`: production dependencies only | (none) |
| `prod` | Plain node, tini, npm and corepack deleted, `USER node`, `HEALTHCHECK` on `/api/health` | Plain node, tini, npm and corepack deleted, `USER node`, `HEALTHCHECK` on `/healthz` |

Debian slim, not Alpine: "Prisma engines + native modules (argon2) on musl/arm64 is a bug class
we don't want during defence week" ([technical-plan.md §3](../../../architecture/technical-plan.md#3-docker)).
`pnpm install` and `prisma generate` run inside each target-arch stage, never copied across
architectures.
