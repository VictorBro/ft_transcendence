# CI/CD: from a commit to the live site

> Defence row 16, CI/CD (custom Major, 2 points, 10 minutes, a live pull request): the git hooks,
> the five workflows, the branch rules, the multi-arch images and the pull-based deploy.

## In one minute

- **One path for every change.** Hooks on the laptop, a pull request, five workflows, one
  approval, a squash merge, images on `ghcr.io`, then the server updates itself. Nobody logs in.
- **Nobody can skip it.** The ruleset on `main` requires 19 checks, 1 approval and squash merge
  only. GitHub answers `current_user_can_bypass: never`, even for the repo owner.
- **Tests run where the app runs.** Lint and typecheck on the runner (fast). Unit and API tests in
  the Dockerfile's `ci` stage. Browser tests on the production build, in Chromium, Firefox, WebKit.
- **The subject's rejection rules are checked by a machine:** zero console errors or warnings,
  real `/privacy` and `/terms` pages, no committed `.env`.
- **Six images, two processor types, no emulation.** Each builds on a native `amd64` and a native
  `arm64` runner; a manifest job joins the two under one tag. On `main`: `main-<shortsha>` (the
  rollback pointer) and `latest` (what servers run).
- **The server pulls; GitHub never connects to it.** A systemd timer runs `deploy.sh` every
  5 minutes: pull, check that all images come from one commit, migrate, `up -d`, prune. No SSH
  key or password is stored in GitHub.

## Words to know

| Word | Simple meaning |
| --- | --- |
| CI / CD | Continuous integration: check every change automatically. Continuous delivery: ship every accepted change automatically. |
| Workflow, job, runner | A workflow is one YAML file in `.github/workflows/`. It has jobs. Each job runs on a runner, a fresh virtual machine from GitHub. |
| Ruleset | GitHub's rules for a branch: what must pass before a merge. |
| Stage | One `FROM ... AS name` block in a Dockerfile. `--target name` builds up to that block. |
| Digest | The content hash of an image (`sha256:...`). It never changes, unlike a tag. |
| Manifest list | One image name that points to one image per processor type. Docker pulls the right one. |
| Lockfile | `pnpm-lock.yaml`: the exact version of every package, direct or not. |
| systemd timer | Linux's built-in scheduler, like cron. It starts a service at set times. |

## How it works

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 400}}}%%
flowchart TD
    A["Laptop: git commit, git push"] -- "hooks: pre-commit,<br/>commit-msg, pre-push" --> B["Side branch on GitHub"]
    B -- "push" --> I1["images: 6 images x 2 arch, Trivy,<br/>tag branch-shortsha"]
    B -- "pull request" --> W["ci, e2e, hygiene (+ devcontainer)"]
    W --> G["gate job: playwright (production stack)"]
    G -- "19 required checks<br/>+ 1 approval" --> M["Squash merge to main"]
    I1 -.->|"4 required: build api/web"| M
    M --> R["ci, e2e, hygiene run again on main"]
    M --> I2["images: native amd64 + arm64 builds,<br/>merged into one tag: main-shortsha + latest"]
    I2 --> T["Server: ft-deploy.timer, every 5 min"]
    T --> D["deploy.sh: pull, check labels,<br/>migrate, up -d, prune"]
    D --> L["Live site"]
```

### 1. On the laptop: three git hooks

`pnpm install` installs them (husky, a git hooks tool). They run the same scripts as CI, and stay
fast on purpose: "Anything slower than a few seconds gets bypassed with --no-verify"
([pre-push](../../../../.husky/pre-push#L1-L2)). CI runs every check again anyway.

| Hook | What it blocks |
| --- | --- |
| `pre-commit` | A commit on `main` (`Commits go on a branch, not on main.`). Then Prettier formats the staged files. |
| `commit-msg` | A message that is not Conventional Commits (`type(scope): subject`), via commitlint (a commit message linter) and the config CI uses. |
| `pre-push` | TypeScript other than 6.0.3, `.env.example` drift, web importing api code (or the reverse), lint and type errors. About 4 s warm. |

### 2. The pull request: five workflows

Each workflow has a `concurrency` group per PR or branch: a new push cancels the older run. `ci`,
`e2e` and `hygiene` run on `pull_request` and on `push` to `main` only, so a PR commit is not
checked twice.

- **[`ci.yml`](../../../../.github/workflows/ci.yml).** On the runner: format, lint, typecheck,
  the TypeScript pin, "apps compile separately", the monitoring config. In the Docker `ci` stage:
  unit tests with coverage (below the 60% lines or functions threshold, the job fails), and the
  API Supertest suite (HTTP requests to the whole Nest app) on real Postgres and Redis. Then
  package tests and `build`.
- **[`e2e.yml`](../../../../.github/workflows/e2e.yml).** 3 browsers x 2 parts (`lesson`, `rest`),
  plus `content` on Chromium and a second `rest` on WebKit = 8 jobs. Each starts the production stack, waits for Caddy on `/healthz`, runs
  `make db-ready`, then Playwright in its own image. Then the gate job (section 3).
- **[`hygiene.yml`](../../../../.github/workflows/hygiene.yml).** What a reviewer cannot see in a
  diff: gitleaks (a secret scanner) over the full history, commitlint on every commit, the PR
  title, no tracked `.env` plus `check-env-example.sh`, and the Prisma migration drift check.
- **[`images.yml`](../../../../.github/workflows/images.yml).** On every push to any branch and
  `v*` tag: 12 build jobs plus 6 manifest jobs (section 4). Push only: a PR branch is already a
  push, so a `pull_request` trigger would build twice. A broken Dockerfile shows on the PR.
- **[`devcontainer.yml`](../../../../.github/workflows/devcontainer.yml).** Only when its files
  change: builds the dev container, checks the Node and pnpm pins, starts it as root and `node`.

About 40 jobs per pull request: `ci` 10, `e2e` 7, `hygiene` 5, `images` 18.

**`--frozen-lockfile`.** Every job that needs Node uses one
[setup action](../../../../.github/actions/setup/action.yml#L27-L31), which ends with
`pnpm install --frozen-lockfile`. It means: install exactly what `pnpm-lock.yaml` says, and fail
if `package.json` and the lockfile disagree. Its comment says why: "A CI run that is allowed to
update the lockfile is testing a dependency tree that does not exist on anyone's machine." The
Dockerfiles' `deps` stage uses it too.

**The drift job and `SHADOW_DATABASE_URL`.** `prisma migrate diff --from-migrations` replays every
migration into an empty throwaway database (the *shadow database*), then compares the result with
`schema.prisma`. `SHADOW_DATABASE_URL` says where it is: a `pgvector` service container, as our
migrations need that extension. Exit 2 means drift: the job fails ([more](pipeline.md#the-prisma-drift-job)).

### 3. The gate job and the branch rules

The ruleset requires one gate job, not the 8 browser jobs by name, so the matrix can change
freely. A failed browser job would make GitHub skip a plain `needs:` job, and a skipped job counts
as passed. So the gate has `if: always()`: it always runs, and fails unless all 6 passed:

[.github/workflows/e2e.yml](../../../../.github/workflows/e2e.yml#L158-L170)

```yaml
  playwright:
    name: playwright (production stack)
    needs: suite
    if: always()
    # ...
          RESULT: ${{ needs.suite.result }}
        run: |
          echo "suite jobs: $RESULT"
          test "$RESULT" = success
```

The ruleset `ci` on `main` (id 20536130): no direct push, no force push, no deletion; squash
merge only; 1 approving review; approvals dismissed on a new push; every review thread resolved;
19 required checks ([list](pipeline.md#the-19-required-checks)); the branch up to date with
`main`. [CODEOWNERS](../../../../.github/CODEOWNERS) lists the whole team on `*`, so GitHub asks
everyone for review.

**Squash merge** makes one commit on `main` per PR. With several commits, its subject is the PR
title. So the `pr title` job lints the title and renames a bad one, from the only commit's subject
or a `type/slug` branch name (`ci/lint-pr-title` gives `ci: lint pr title`). The title goes
through an environment variable, never into the script text: no shell injection.

### 4. The images

**Dockerfile stages.** `base` → `deps` (`pnpm install --frozen-lockfile`) → `dev` / `ci` /
`build` → `prod`. The api adds `prune` before `prod` (`pnpm deploy --prod`: production
dependencies only). Three stages matter here:

- `ci`: dependencies plus source. `ci.yml` builds it and runs the tests in it.
- `build`: compiles the app. For the api, this stage is published as the **`tooling`** image: it
  has the Prisma CLI, the migrations and `content/`, so it runs `migrate deploy` and the seed.
- `prod`: what runs live. Plain `node:24.22.3-trixie-slim`, `tini`, user `node`, a `HEALTHCHECK`,
  npm and corepack deleted. No Prisma CLI, no migrations.

**Six images:** `api`, `web`, `tooling`, `prometheus`, `alertmanager`, `grafana` (the last three
are upstream images with our config baked in). Each builds on two native runners:

[.github/workflows/images.yml](../../../../.github/workflows/images.yml#L71-L73)

```yaml
        platform:
          - { arch: amd64, name: linux/amd64, runner: ubuntu-24.04 }
          - { arch: arm64, name: linux/arm64, runner: ubuntu-24.04-arm }
```

**A build job** (12 of them) pushes its image to `ghcr.io` (GitHub's container registry) **by
digest, with no tag**, and hands the digest to the next job as an artifact. Before that, a `prod`
image is built locally and scanned by **Trivy** (a vulnerability scanner): known CRITICAL and HIGH
vulnerabilities that have a fix, as a table in the log and in the Security tab. It reports
(`exit-code: "0"`) on purpose: a new advisory can appear with no change in our code, and a
blocking scan would turn a green PR red and stop the image push.

**A manifest job** (6, one per image) downloads the two digests, joins them into one manifest list
and puts the tags on it, once:

[.github/workflows/images.yml](../../../../.github/workflows/images.yml#L267-L279)

```yaml
          tags: |
            type=ref,event=branch,suffix=-{{sha}}
            type=raw,value=latest,enable={{is_default_branch}}
            # ...
      - name: Create the manifest list
        working-directory: ${{ runner.temp }}/digests
        run: |
          docker buildx imagetools create \
            $(jq -cr '.tags | map("-t " + .) | join(" ")' <<< "$DOCKER_METADATA_OUTPUT_JSON") \
            $(printf '${{ steps.image.outputs.ref }}@sha256:%s ' *)
```

**Tags:** a side branch gets `<branch>-<shortsha>` (`docs/defence-demo` gives
`docs-defence-demo-<shortsha>`). `main` gets `main-<shortsha>` and `latest`. A `vX.Y.Z` git tag
gets `X.Y.Z`, `X.Y` and `X`. Every image also carries the label
`org.opencontainers.image.revision`: the commit it was built from. The deploy reads it.

### 5. The server: timer, service, `deploy.sh`

The server runs [compose.deploy.yml](../../../../compose.deploy.yml). It never builds, only pulls.
Our images use `ghcr.io/victorbro/ft_transcendence/api:${IMAGE_TAG:-latest}`, so by default the
server follows `main`.

[ft-deploy.timer](../../../../infra/deploy/ft-deploy.timer#L7-L10) starts
[ft-deploy.service](../../../../infra/deploy/ft-deploy.service) 3 minutes after boot
(`OnBootSec=3min`), then every 5 minutes (`OnUnitActiveSec=5min`), with up to 60 s of random
delay (`RandomizedDelaySec=60`). The service is `Type=oneshot`, runs `deploy.sh` as `ubuntu`, with
`TimeoutStartSec=30min`: a first pull is about 2.4 GB, and systemd's default is 90 s.

[infra/deploy/deploy.sh](../../../../infra/deploy/deploy.sh), step by step:

1. **Refuse a published secret** (lines 15-20). It stops if `SESSION_SECRET`, `POSTGRES_PASSWORD`,
   `GRAFANA_ADMIN_PASSWORD` or `GRAFANA_SECRET_KEY` starts with a value this repo publishes
   (`ft_local_dev`, `dev-only-`, `ci-only-`). compose's `:?` only stops an empty one.
2. **Pick the compose files** (lines 25-27): `compose.deploy.yml`, plus the monitoring and proxy
   overlays when they sit next to the script.
3. **Prune, then pull** (lines 54-56). The prune runs every tick, so retries never fill the disk.
   It removes only dangling images.
4. **Wait for a whole release** (lines 61-65). The 6 manifest jobs run in parallel, so a pull can
   get a new `api` next to an old `tooling`. All our images must name the same commit (`dc` is
   `docker compose` with those files and `--profile migrate`; `revision` reads the label):
   ```bash
   revisions=$(dc config --images | grep "^$OURS" | while read -r ref; do revision "$ref"; done | sort -u)
   if [ -z "$revisions" ] || [ "$(echo "$revisions" | wc -l)" -ne 1 ]; then
     echo "release still publishing, waiting: $(echo "$revisions" | tr '\n' ' ')"
     exit 0
   fi
   ```
5. **Anything new?** (lines 67-71). Compare the local image ids with `.deployed`, the ids of the
   last *successful* deploy. Same: print `no change` and stop. Most ticks end here.
6. **Migrate, start, save, clean** (lines 73-87):
   ```bash
   echo "deploying $revisions"
   # ...
   dc run --rm migrate
   # ...
   docker compose "${COMPOSE[@]}" up -d
   # ...
   echo "$current" >"$STATE"
   # ...
   docker image prune -f
   ```
   `migrate` is a one-shot service from the `tooling` image: `prisma migrate deploy`, then the
   seed (both safe to run again). If it fails, `set -e` stops the script: the old stack keeps
   running, `.deployed` is not written, and the next tick tries again.

**Rollback.** In the server's `.env`, set `IMAGE_TAG=main-<shortsha>` instead of `latest`, then
`sudo systemctl start ft-deploy.service` (or wait for the timer): `deploy.sh` pulls and deploys
that tag. While the pin stays, every tick finds `no change`, so this also freezes deploys.
`GET /api/health` shows the tag as `version` (`APP_VERSION: ${IMAGE_TAG:-latest}` in
`compose.deploy.yml`). Migrations only go forward: a rollback changes the code, not the data.

## Why we built it this way

**Why native arm64 runners and not QEMU emulation?** Native: `ubuntu-24.04` for amd64,
`ubuntu-24.04-arm` for arm64 (free on public repos). `images.yml` says why: "Emulated arm64 Node
builds take tens of minutes and occasionally miscompile native addons", and the api uses `argon2`,
a native addon. See [images.yml](../../../../.github/workflows/images.yml#L37-L41).

**Why push by digest and tag in a separate job?** If each build job tagged, the last one to
finish would own the tag, and half the machines would pull the wrong processor type. Matrix jobs
cannot pass outputs, so digests travel as artifacts, and one job tags once.
See [images.yml](../../../../.github/workflows/images.yml#L184-L207).

**Why two processor types?** One image name serves both, so the server can be either kind with
no change: the Oracle runbook takes `arch=amd64` or `arm64` to match the shape picked. See
[custom-cloud-deploy.md](../../../modules/custom-cloud-deploy.md#the-technical-challenges).

**Why a pull-based deploy and not GitHub Actions over SSH?** With SSH, GitHub would hold a key
that can run anything on the server. Here the server pulls public images: no deploy key, no
registry login, nothing inbound to open. We accept up to 5 minutes of wait for that.
See [deploy.sh](../../../../infra/deploy/deploy.sh#L1-L5).

**Why migrate before `up -d`, and save `.deployed` only after?** New code must not start on an old
schema: that fails in ways harder to read than a failed migration. Saving the state only after a
good `up -d` means a failed deploy is retried, not marked as done.
See [deploy.sh](../../../../infra/deploy/deploy.sh#L75-L84).

**Why a `tooling` image and not the Prisma CLI in `prod`?** The runtime only runs
`node dist/main.js`. The `prune` stage keeps eslint, typescript and the Prisma CLI out: the api
image went from 842 MB to 409 MB. Deleting npm and corepack removes their CVE findings.
See [apps/api/Dockerfile](../../../../apps/api/Dockerfile#L89-L119).

**Why tests in the Docker `ci` stage, but lint on the runner?** Code that runs gets the image's
Node and system libraries, so a test passes for the same reason it passes in production. Checks
that only read files are faster on the runner. See [ci.yml](../../../../.github/workflows/ci.yml#L3-L6).

**Why does Trivy report and not block, and why pin it by commit?** An advisory published tomorrow
would turn yesterday's green PR red with no change, and stop the image push. In March 2026, 76 of
the 77 tags of `trivy-action` were force-pushed to malicious commits; a commit hash cannot move.
See [versions.md](../../../operations/versions.md).

## Show it at the defence

You need a teammate who can approve, and SSH to a server: the primary (files in
`~/ft_transcendence`) or the Oracle copy (`ssh ubuntu@140.238.209.2`, files in `/home/ubuntu`).

1. **Hooks.** A commit on `main` is refused, then the same change goes on a branch:
   ```bash
   git switch main && git pull
   # change one line in a doc
   git commit -am "docs: defence demo"    # refused: Commits go on a branch, not on main.
   git switch -c docs/defence-demo        # the change comes along
   git commit -am "docs: defence demo"    # pre-commit and commit-msg run
   git push -u origin docs/defence-demo   # pre-push runs
   ```
2. **PR title.** `gh pr create --title "Defence demo" --body "Defence demo"`. The `pr title` job
   renames it. Its log ends with `Renamed to: docs: defence demo`.
3. **The checks.** The **Checks** tab, or `gh pr checks <number>`: about 40 jobs in parallel.
4. **The lock.** The merge button is locked. `gh api repos/VictorBro/ft_transcendence/rulesets/20536130`
   shows 19 `required_status_checks`, `"required_approving_review_count":1`,
   `"allowed_merge_methods":["squash"]` and `"current_user_can_bypass":"never"`.
5. **Images.** The branch's `images` run: 12 `build ... (amd64/arm64)` jobs and 6 `manifest ...`
   jobs. In `build api (amd64)`, open the **Trivy scan (log)** step: the table of findings.
6. **Both architectures.**
   `docker buildx imagetools inspect ghcr.io/victorbro/ft_transcendence/api:docs-defence-demo-<shortsha>`
   lists `linux/amd64` and `linux/arm64`. The two `unknown/unknown` entries are the build
   attestations (`attestation-manifest`), one per architecture: not images.
7. **A browser job.** Open one `playwright (...)` job: start the production stack, wait for the
   proxy, apply migrations, run the suite.
8. **Merge.** The teammate approves, then **Squash and merge**. The workflows start again on
   `main`; `images` adds `main-<shortsha>` and `latest`.
9. **The server**, a few minutes later: `journalctl -u ft-deploy.service -n 50` shows
   `deploying <sha>`. Or force it with `sudo systemctl start ft-deploy.service`. Then:
   ```bash
   docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' \
     ghcr.io/victorbro/ft_transcendence/api:latest
   ```
10. **Same commit.** On the laptop, `git fetch && git rev-parse origin/main` prints the same sha.
    To see it in the browser too, change a visible text in step 1 instead of a doc.

No time to wait? Show the last merged PR's runs on `main` (**Actions** tab). Delete the demo branch.

## Tests

Every pull request runs the pipeline. These checks prove it does its job:

| File | What it proves |
| --- | --- |
| [console.spec.ts](../../../../e2e/tests/console.spec.ts) | Production build: no console error, warning, uncaught exception or failed request on any route |
| [legal.spec.ts](../../../../e2e/tests/legal.spec.ts) | `/privacy` and `/terms` answer 200 with real content |
| [smoke.spec.ts](../../../../e2e/tests/smoke.spec.ts) | The stack serves the app through Caddy, and the JSON routes answer 200 |
| [restart.spec.ts](../../../../e2e/tests/restart.spec.ts) | A real API restart under an open page |
| [check-monitoring.sh](../../../../scripts/check-monitoring.sh) | Prometheus scrapes every target, every rule evaluates, Alertmanager is found |
| Gate job in [e2e.yml](../../../../.github/workflows/e2e.yml) | Fails unless all 8 browser jobs passed |
| "Inspect the published manifest" in [images.yml](../../../../.github/workflows/images.yml) | The multi-arch image exists under its new tag |

```sh
make ci              # everything the ci workflow runs, natively, plus Prisma format and drift
make all             # make ci, then the production stack, monitoring check, Playwright on Chromium
make playwright-all  # the browser suite on Chromium, Firefox and WebKit, as CI runs it
```

## Questions an evaluator may ask

**How long from merge to live?** About 4 minutes of `images`, then the next timer tick: at most
5 minutes, plus up to 60 s of random delay.

**What does `--frozen-lockfile` mean?** pnpm installs exactly the versions in `pnpm-lock.yaml`,
and fails if `package.json` disagrees instead of updating the lockfile. So CI and the images test
the exact dependency tree that is committed.

**What is `SHADOW_DATABASE_URL` in the drift job?** The address of a throwaway database. Prisma
replays all migrations into it, then compares the result with `schema.prisma`.

**Can anyone push straight to `main` or skip a check?** No. The ruleset blocks direct and force
pushes, and `current_user_can_bypass` is `never`. `--no-verify` skips the hooks, but CI runs the
same scripts again.

**Which secrets does the pipeline hold?** None stored: `gh secret list` is empty. Jobs use GitHub's
built-in `GITHUB_TOKEN` (for `ghcr.io`, the Security tab, the PR rename). The e2e jobs use
`ci-only-...` values, and `deploy.sh` refuses those on a server.

**What if a migration fails on the server?** `set -e` stops `deploy.sh` before `up -d`. The old
stack keeps running, `.deployed` is not updated, and the next tick retries.

**How does a change to `Caddyfile.prod` or `compose.deploy.yml` reach a server?** The timer moves
images, and the server has no checkout. Those host files are copied with `scp`, then `up -d`, and
Caddy is restarted for a new Caddyfile ([deployment.md](../../../operations/deployment.md#automatic-deploys)).

**Why is this a Major module?** It is a pipeline from the laptop to the live server: 5 workflows
and a shared action, 3 hooks, about 40 jobs per PR, the production stack started 6 times per run,
18 image jobs per push, and a deploy agent that waits for a whole release and retries a failed one.

## Go deeper

- [pipeline.md](pipeline.md): every job, the hooks, the drift job, the 19 required checks, Trivy.
- [custom-ci-cd.md](../../../modules/custom-ci-cd.md#the-technical-challenges): the module page,
  its nine technical challenges, and the full demo.
- [technical-plan.md §5](../../../architecture/technical-plan.md#5-ci-five-workflows): the
  workflows table, the multi-arch matrix, the tag table, the PR policy.
- [deployment.md](../../../operations/deployment.md#automatic-deploys): installing the timer.
- [CONTRIBUTING.md](../../../../CONTRIBUTING.md#the-hooks): the hooks and the PR steps.
