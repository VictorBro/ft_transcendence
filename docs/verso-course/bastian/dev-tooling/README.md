# The developer tooling

> PR **#31** (a pre-commit guard against commits on `main`, and a Makefile guard against running
> `make` outside the devcontainer), PR **#62** (shell commands to browse merged PRs), the `croot`
> alias (**#57**), a commitlint rule (**#114**) and the Gemini CLI folder in the devcontainer (**#71**).
> Small pieces that protect the team's workflow. None of it runs in the app.

---

## 1. What it is for

We are five people on one repository, everyone works in the same devcontainer, and `main` is
protected. #31 makes two easy mistakes fail at once, with a clear message:

1. **Committing on `main` by accident.** The push is refused later (branch protection), and by then the
   fix is a history rewrite. The hook fails at `git commit`, where the fix is one `git switch -c`.
2. **Running `make` on the host** instead of inside the devcontainer: wrong Node version, wrong pnpm
   store, a bind mount. The Makefile now refuses most targets outside the container.

#62 adds commands to read the project history quickly: what was merged recently, which commits each PR
had, and a safe way to check out the code as it was after a given merge. The PR's aim: "help you review
already merged PRs".

### Technical words

| Word | Plain meaning |
| --- | --- |
| **Devcontainer** | A Docker container with all the tools (Node, pnpm, gh...), opened by VS Code. Everyone has the same environment. |
| **Git hook** | A script Git runs at a moment like `commit`. `pre-commit` runs before the commit is made; exit code 1 stops it. |
| **husky** | A tool that installs the hooks from the `.husky/` folder of the repository, so every clone gets them. |
| **lint-staged** | Runs the formatter on the staged files only (Victor's part of the hook). |
| **Prerequisite** | In a Makefile, a target that must run before another one. |
| **`.EXTRA_PREREQS`** | A GNU Make 4.3 variable: targets listed there run before **every** target, without being written in each rule. |
| **Target-specific variable** | `target: VAR := value` sets a variable for one target only. Used to switch the guard off for some targets. |
| **Detached HEAD** | Git is on a commit, not on a branch. Good for looking; commits made there belong to no branch. |
| **`gh`** | The GitHub command line tool. |
| **commitlint** | Checks that commit messages follow Conventional Commits (`feat(api): ...`). It runs in CI. |

---

## 2. The files

| File | Role | Author |
| --- | --- | --- |
| [.husky/pre-commit](../../../../.husky/pre-commit) | The pre-commit hook. | **created by Victor** (#23, the `lint-staged` part). **Mine (#31):** the check that refuses a commit on `main`. Its wording and comments were rewritten by Victor in #29. |
| [Makefile](../../../../Makefile) | All the `make` targets. | team file. **Mine (#31):** `check-devcontainer`, `.EXTRA_PREREQS = check-devcontainer`, and the first exemptions (`check-devcontainer`, `clean`, `help`, `doctor`, `down`, `migrate`, `tooling-image`). **Not mine:** the messages and comments (Victor, #29), the `logs`, `ps`, `shell` exemptions (#29), `seed` and `db-ready` (Endrit). |
| [compose.override.yml](../../../../compose.override.yml) | The dev stack. | team file. **Mine (#31):** `FT_DEVCONTAINER: "true"` on the workspace service. Mine (#71): the `gemini-state` volume. |
| [.devcontainer/pr-history.sh](../../../../.devcontainer/pr-history.sh) | `prs`: the last 30 merged PRs. | **mine** (#62), unchanged since |
| [.devcontainer/pr-commit-history.sh](../../../../.devcontainer/pr-commit-history.sh) | `prc [n]`: merged PRs with their branch and commits. | **mine** (#62), unchanged since |
| [.devcontainer/zshrc](../../../../.devcontainer/zshrc) | The shell setup of the container. | **created by Victor** (#2). **Mine:** `croot` (#57), `prs`, `prc` and the `switch` function (#62). |
| [docs/operations/development.md](../../../../docs/operations/development.md) | Developer docs. | **Mine (#62):** the "Shell aliases and functions" section (it was `docs/DEVELOPMENT.md`). The rest is Victor's. |
| [.github/commitlint.config.mjs](../../../../.github/commitlint.config.mjs) | The commit message rules. | **created by Victor** (#2). The `ignores` rule was added in my PR #114 by **GitHub's Copilot coding agent** (commit "chore(ci): ignore legacy copilot autofix commit subjects"); I only ran Prettier on it. By the counting rules of code-ownership.md it is counted for me, but I did not write it by hand. |
| [.devcontainer/Dockerfile](../../../../.devcontainer/Dockerfile) | The devcontainer image. | Victor's file. Mine (#71): `/home/node/.gemini` in the list of folders created for the `node` user. The browser libraries (#169) are in [e2e-browsers/](../e2e-browsers/README.md). |
| [.gitignore](../../../../.gitignore) | | team file; mine (#71): `AGENTS.md` |

**A side change in #31:** it also raised the sign-up limit from 10 to 30 a minute
(`@ThrottleByIp(30)` in `auth.controller.ts`), so the end-to-end tests stopped hitting it. I restored
10 in #172 and gave the tests their own budget instead: see [e2e-browsers/](../e2e-browsers/README.md).

---

## 3. The code, piece by piece

### 3.1 No commit on `main` (#31)

The hook today:

```sh
# main is protected, so a commit made there can only ever be moved off it again.
# Failing now keeps the fix at `git switch -c` instead of a history rewrite.
if [ "$(git branch --show-current)" = "main" ]; then
  printf 'Commits go on a branch, not on main. Start one:\n' >&2
  printf '  git switch -c feat/your-change\n' >&2
  exit 1
fi

# Formats what you are about to commit, nothing else. ...
pnpm exec lint-staged
```

- `git branch --show-current` prints the branch name, or nothing in detached HEAD.
- `exit 1` before `lint-staged`: Git stops the commit, nothing is formatted, nothing is written.
- Messages go to stderr (`>&2`), like any error.

My first version (#31) was the same test with an `echo` and a green "✔ You are not on main branch" on
every commit. Victor rewrote the messages in #29 and removed the tick. The **check** is still mine.

It is a guard for us, not a security measure: `git commit --no-verify` skips it, and the real
protection is GitHub's branch protection on `main`.

### 3.2 No `make` outside the devcontainer (#31)

```makefile
check-devcontainer:
	@if [ "$${FT_DEVCONTAINER:-}" != "true" ]; then \
	  printf 'This target has to run inside the devcontainer.\n' >&2; \
	  printf '  In VS Code: Reopen in Container, then try again.\n' >&2; \
	  printf '  Already inside? The container predates FT_DEVCONTAINER, so rebuild it.\n' >&2; \
	  exit 1; \
	fi

.EXTRA_PREREQS = check-devcontainer

check-devcontainer: .EXTRA_PREREQS :=
clean: .EXTRA_PREREQS :=
help: .EXTRA_PREREQS :=
doctor: .EXTRA_PREREQS :=
down: .EXTRA_PREREQS :=
# ... (logs, ps, shell, tooling-image, migrate, seed, db-ready)
```

How it works:

1. **The signal.** `compose.override.yml` sets `FT_DEVCONTAINER: "true"` on the workspace service,
   the container VS Code opens. On the host the variable does not exist.
2. **`$${FT_DEVCONTAINER:-}`**: `$$` is how a Makefile writes a `$` for the shell; `:-` gives an empty
   string when the variable is not set, so the test never fails on an unset variable.
3. **`.EXTRA_PREREQS = check-devcontainer`** adds the guard before **every** target at once. Without
   it, I would have had to add `check-devcontainer` by hand to each of the 36 targets listed in
   `.PHONY`, and a new target would be unguarded by default.
4. **The exemptions**: `target: .EXTRA_PREREQS :=` empties the list for that target only.
   - `check-devcontainer` itself, or it would depend on itself.
   - `help`, `doctor`, `clean`, `down`: what you run **from the host** when the container is the
     thing that is broken.
   - `migrate` (and later `seed`, `db-ready`, Endrit): the e2e workflow in GitHub Actions brings the
     stack up on a plain Ubuntu runner without the variable. In #31 it ran `make migrate`, and my first
     version broke CI exactly there (commit "prevent crash of ci/cd on make migrate"), so I exempted
     it. Today it runs `make db-ready`, which calls `migrate` and `seed`.
   - `tooling-image`: `migrate` calls it.

**Limit:** `.EXTRA_PREREQS` exists since GNU Make 4.3. macOS ships Make 3.81, where it is just an
unused variable, so the guard does nothing there. The comment (Victor's wording) says it: "A guard
rail, not a boundary".

### 3.3 `prs`: the last merged PRs (#62)

```bash
while IFS=$'\x1f' read -r date hash pr issues title; do
  # ... "(#12, #13)" or "", and remember the widest one
done < <(
  gh pr list --base main --state merged --limit 1000000 \
    --json number,title,mergedAt,mergeCommit,closingIssuesReferences \
    --jq 'sort_by(.mergedAt) | reverse | .[0:30][] | [
      .mergedAt, ((.mergeCommit.oid // "")[0:7]), "#\(.number)",
      ([.closingIssuesReferences[].number] | map("#\(.)") | join(", ")),
      .title
    ] | join("\u001f")'
)

for row in "${rows[@]}"; do
  # ...
  printf "[%s]  %s  %-5s  %-*s  %s\n" \
    "$(TZ=Europe/Zurich date -d "$date" '+%m-%d %H:%M')" "$hash" "$pr" "$max_issue_width" "$issue_part" "$title"
done
```

- `gh pr list` returns JSON; `--jq` keeps the 30 newest merges and turns each into one line.
- **`\x1f` (unit separator)** joins the fields, not a space or a tab, because a PR title can contain
  both. `IFS=$'\x1f' read` splits them back.
- Two passes: first read every row and measure the widest issue column, then print with `%-*s`
  (a width given as an argument), so the titles line up.
- `set -euo pipefail` at the top: stop on any error, unset variable or failed pipe.
- `--limit 1000000` then `sort_by(.mergedAt)`: `gh` lists by PR number, not merge date, so it takes
  them all and sorts by merge time.

`prc [count]` (`pr-commit-history.sh`) is the same table with the branch name instead of the title, and
under each PR its commits (`gh pr view N --json commits`). The count is checked with a regex first
(`^[0-9]+$`, else a usage message and exit 1); `0` means all merged PRs. Because we squash merge,
`main` keeps one commit per PR, and `prc` is the way to see the original commits.

### 3.4 `switch`: look at the code after a merge (#62)

```zsh
switch() {
  # ...
  current_branch="$(git branch --show-current)"
  # ...
  if [[ "$current_branch" != "main" ]]; then
    echo "Error: 'switch <commit-hash>' is only allowed from branch main."
    return 1
  fi
  if ! git rev-parse --verify --quiet "$1^{commit}" >/dev/null; then
    echo "Error: '$1' is not a valid commit in local history. ..."
    return 1
  fi
  if ! git merge-base --is-ancestor "$1" main 2>/dev/null && ! git merge-base --is-ancestor "$1" "$target_main" 2>/dev/null; then
    echo "Error: Commit '$1' does not belong to main's history."
    return 1
  fi
  git switch --detach "$1" &&
    echo "You switched to $1 in detached HEAD mode. Switch back to main with 'switch main'."
}
```

With the hash from `prs`, `switch 1ce7329` shows the code right after #57. The guards keep it safe:

- only **from `main`**, so you never leave a feature branch with work in it by mistake;
- `rev-parse --verify "$1^{commit}"`: the argument must be a real commit;
- `merge-base --is-ancestor`: the commit must be **in main's history** (`main` or `origin/main`),
  not some branch commit;
- `switch main` brings you back, and is only allowed from `main` or from a detached HEAD on main's
  history.

It is a function, not an alias, because it needs arguments, `if` and `return`.

### 3.5 `croot` (#57)

```zsh
alias croot='cd /workspace'
```

Back to the repository root from any folder. One line, added in #57 (the API client PR) and documented
with the others in #62.

### 3.6 The commitlint rule (#114)

```js
ignores: [
  // Copilot Autofix appends this trailer to agent-generated commits. Keep
  // linting those commits when they already follow Conventional Commits, but
  // skip the legacy sentence-style subjects from the agent.
  (message) =>
    message.includes('Co-authored-by: Copilot Autofix powered by AI <175728472+Copilot@users.noreply.github.com>')
    && !/^[a-z]+(?:\([^)]+\))?!?: .+/.test((message.split('\n', 1)[0] ?? '').trim()),
],
```

What happened: #114 got a Copilot Autofix commit (it carries the trailer above) with the subject
"Clarify lesson draft file description". It has no type, so commitlint's `type-empty` rule rejects it.
Copilot's coding agent then added this rule in the same PR. A message is
skipped only if it has the Copilot Autofix trailer **and** its first line does not look like
`type(scope): subject`. Every other commit is still linted.

I can explain it, but the honest answer to "did you write it" is: Copilot's agent wrote it in my PR, I
reviewed and formatted it.

### 3.7 The Gemini CLI folder (#71)

In #71 (the placement exam API, which calls Gemini) I added `/home/node/.gemini` to the folders the
Dockerfile creates for the `node` user, a `gemini-state` volume in `compose.override.yml`, and
`AGENTS.md` to `.gitignore`. On main the volume is **declared but no service mounts it** (the
`claude-state` volume next to it is mounted on `/home/node/.claude`). To check whether the mount was
lost or never added; today it has no effect.

---

## 4. Diagrams

### What happens on `make lint`

```mermaid
flowchart TD
  M[make lint] --> X{.EXTRA_PREREQS for lint?}
  X -->|check-devcontainer| C{FT_DEVCONTAINER = true?}
  C -->|yes, inside the container| L[run lint]
  C -->|no, host shell| E[print how to reopen in container, exit 1]
  H[make help / doctor / down / migrate] --> X2{.EXTRA_PREREQS emptied}
  X2 --> R[run, host or container]
```

### What happens on `git commit`

```mermaid
flowchart LR
  G[git commit] --> B{branch = main?}
  B -->|yes| F[print: git switch -c feat/your-change, exit 1, no commit]
  B -->|no| S[lint-staged formats the staged files] --> OK[commit made]
```

### Reading the history

```mermaid
sequenceDiagram
  participant Dev
  participant zsh
  participant gh as gh (GitHub API)
  participant git
  Dev->>zsh: prs
  zsh->>gh: pr list --state merged --json ...
  gh-->>zsh: JSON, sorted and cut to 30 by --jq
  zsh-->>Dev: [09-18 16:56]  e71138a  #62  ...
  Dev->>zsh: switch e71138a
  zsh->>git: on main? commit exists? ancestor of main?
  git-->>zsh: yes
  zsh->>git: switch --detach e71138a
  Dev->>zsh: switch main
```

---

## 5. A concrete example

**Monday morning, a teammate forgets to branch.**

1. On `main`, they edit `apps/web/lib/api/api.ts`, `git add -A`, `git commit -m "fix: ..."`.
2. husky runs `.husky/pre-commit`. `git branch --show-current` prints `main`.
3. They see "Commits go on a branch, not on main. Start one: git switch -c feat/your-change". Exit 1:
   no commit was made, and their changes are still staged.
4. `git switch -c fix/42-api-timeout` keeps the staged changes, and the next `git commit` passes:
   `lint-staged` formats the files, the commit is made.

**Then they run `make` in a host terminal by mistake.**

5. `make` → `all` → before anything, `check-devcontainer`: `FT_DEVCONTAINER` is unset on the host.
6. The three-line message, exit 1. Nothing was built, no `node_modules` written with the host's Node.
7. `make down` still works from the host (exempt), to stop a stuck stack.

I ran both checks: the hook's `main` test in a scratch repository (exit 1 on `main`, 0 on a branch),
and `env -u FT_DEVCONTAINER make lint` (the message above, `Error 1`).

---

## 6. Tests

There are no automated tests for these: they are shell and Makefile glue. How to check them by hand:

```bash
# The make guard (outside the devcontainer, or by hiding the variable)
env -u FT_DEVCONTAINER make lint      # fails: "This target has to run inside the devcontainer."
env -u FT_DEVCONTAINER make help      # works: help is exempt

# The hook (on main, with something staged)
git switch main && git commit -m "test: x"   # fails before any commit

# The scripts (need gh logged in, inside the devcontainer)
prs
prc 5
.devcontainer/pr-commit-history.sh abc   # usage message, exit 1
bash -n .devcontainer/pr-history.sh .devcontainer/pr-commit-history.sh   # syntax only

# commitlint on the last commit, as CI runs it
pnpm dlx --package "@commitlint/cli@21.2.1" commitlint --config .github/commitlint.config.mjs --last --verbose
```

---

## 7. Concepts to be able to explain

- **Git hooks**, and why a hook is a convenience and branch protection is the rule.
- **Fail early**: the cheapest moment to stop a mistake (before the commit, before the build).
- **Make**: targets, prerequisites, `.EXTRA_PREREQS`, target-specific variables, `$$` in recipes.
- **Environment variables** as a signal ("am I in the container?") set by Docker Compose.
- **Bash**: `set -euo pipefail`, `IFS` and `read`, process substitution `< <(...)`, `printf` with
  `%-*s`.
- **`gh` and `jq`**: JSON from the GitHub API, filtered on the command line.
- **Squash merges**: why `main` has one commit per PR, and how `prc` shows the original ones.
- **Detached HEAD**, `merge-base --is-ancestor`.
- **Conventional Commits** and commitlint.

---

## 8. Possible questions at the defence

**Q1. Why a pre-commit hook if `main` is already protected on GitHub?**
GitHub refuses the push, but only after the commit exists, maybe several commits later. Moving them
off `main` is a reset or a rebase. The hook stops the first commit, and the fix is one `git switch -c`.

**Q2. Can someone bypass it?**
Yes, `git commit --no-verify`. It protects us from accidents, not from a decision. The real rule is the
branch protection on GitHub.

**Q3. Why stop `make` outside the devcontainer?**
On the host, `make` uses another Node version and another pnpm store, and writes files as another user.
The result is errors that look like project bugs. A clear message at the start saves that time.

**Q4. How does the Makefile know it is inside the container?**
`compose.override.yml` sets `FT_DEVCONTAINER=true` on the workspace service. The guard checks that
variable. The message says to rebuild because a container created before #31 does not have it.

**Q5. Why `.EXTRA_PREREQS` and not a prerequisite on each target?**
One line guards every target, including the ones added later. Writing the prerequisite on 36 rules
by hand would be forgotten on the next new target.

**Q6. Why are `help`, `doctor`, `down` exempt? And `migrate`?**
You run those from the host precisely when the container is broken. `migrate` (and later `seed` and
`db-ready`): the e2e workflow in GitHub Actions runs them on a plain runner without the variable. My
first version broke CI there, and I fixed it in the same PR.

**Q7. Does the guard work on macOS?**
No. macOS ships GNU Make 3.81, and `.EXTRA_PREREQS` needs 4.3, so there it does nothing. The
devcontainer has a recent Make; the guard is a help, not a lock.

**Q8. Why `\x1f` in the scripts?**
It is the ASCII "unit separator", a character no PR title contains. A space or a tab could be inside a
title and would split it into two fields.

**Q9. Why may `switch` only start from `main`?**
So you never leave a feature branch with unfinished work by accident, and the commit must be in main's
history, which is what the command is for: looking at the project after a given merge.

**Q10. Who wrote the commitlint rule?**
GitHub's Copilot coding agent, in my PR #114, after a Copilot Autofix commit with a non-conventional
subject failed commitlint. I reviewed it and ran Prettier. It skips only commits that have the Autofix
trailer and a non-conventional first line.

**Q11. Why are there no tests for this?**
It is small glue code, and testing the Makefile would need a second Make and a fake container. I
checked each guard by hand (section 5), and CI exercises the exemptions on every PR: the e2e workflow
runs `make db-ready` outside the container.
