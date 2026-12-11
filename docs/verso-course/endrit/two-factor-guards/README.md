# 2FA: the guards

> PRs involved: **#218** ("fix(web): #217 check the 2FA turn-off password in the browser", squash `5cb61e7`) and **#219** ("fix: #216 refuse 2FA setup and enable while 2FA is on", squash `46834f9`). All the commits in these two PRs are mine (`VYAntares`).
> **My changes**: the "2FA already on" checks in [two-factor.service.ts](../../../../apps/api/src/auth/two-factor.service.ts) and their unit tests; two lines of documentation in [auth.controller.ts](../../../../apps/api/src/auth/auth.controller.ts); the `twoFactor.alreadyEnabled` error code in [errors.ts](../../../../packages/shared/src/schemas/errors.ts) and its translations; three tests in [two-factor.e2e-spec.ts](../../../../apps/api/test/two-factor.e2e-spec.ts); the "loading" and "failed" states and the password check in [two-factor-panel.tsx](../../../../apps/web/app/[locale]/(main)/settings/2fa/two-factor-panel.tsx); two tests in [e2e/tests/auth.spec.ts](../../../../e2e/tests/auth.spec.ts).
> **Not mine**: the 2FA itself. **Victor** built it in his PR **#5**: the app codes, the QR code, the recovery codes, the two-step sign-in, these files and their first tests. `auth.controller.ts` was also touched by Luca, Bastian and Anaïs. `errors.ts` was created by Luca (#26). I only wrote the **fixes** described here.
> The whole 2FA module: [docs/modules/two-factor-auth.md](../../../../docs/modules/two-factor-auth.md). The error codes: [../error-codes/README.md](../error-codes/README.md). The limit on attempts per IP address: [../throttler/README.md](../throttler/README.md).

## 1. What it is for

### 1.1 First, how 2FA works (Victor's work)

**2FA** (two-factor authentication) adds a second proof on top of the password. This proof is a 6-digit code. An app on the phone (Google Authenticator, for example) shows this code. It changes every 30 seconds.

How does the server know the right code? At the start, the server and the app share a **secret** (a long string of letters). After that, each side computes the code from this secret and the time. They get the same result. That is **TOTP**.

2FA goes through four steps:

1. **Set up** (`POST /api/auth/2fa/setup`). The server creates a secret and stores it. It returns a QR code. The user scans it with their app. At this point, 2FA **is not yet required** at sign-in.
2. **Turn on** (`POST /api/auth/2fa/enable`). The user types a code from the app. If it's right, that proves the app is set up correctly. 2FA becomes required. The server gives **10 recovery codes** (for the day you lose your phone). You only see them once.
3. **Sign in**. Password first. Then a code from the app, or a recovery code.
4. **Turn off** (`DELETE /api/auth/2fa`). The **password** is asked for again. Then the secret and the recovery codes are erased.

In the database, two fields of the user matter:

- `totpSecret`: the secret (empty if there is no 2FA).
- `totpEnabledAt`: the date it was turned on. Empty = 2FA is not on.

**The important rule:** removing 2FA must cost the password. An open session alone (a computer left on) must not be enough.

### 1.2 Bug #216 (the serious one)

**What was happening.** The "Set up" step only requires a session. And it **reset the turn-on date to empty**. So clicking "Set up" on an account that was already protected **turned 2FA off**, with no password.

Picture someone at Alice's computer, still signed in:

1. They start "Set up": Alice's 2FA is turned off.
2. They scan the new QR with **their** phone and start "Turn on".
3. 2FA is now tied to **their** phone. And turning it on replaces Alice's recovery codes.
4. Alice can no longer sign in. She is locked out of her own account.

**Second part, in the settings page.** While the status was loading, the page showed "2FA off" and the "Set up" button. Same thing if loading failed. On a protected account, a click on that button did step 1 above.

**My fixes (#219):**

- **Set up** is refused if 2FA is already on. Response: a 409 error `twoFactor.alreadyEnabled`.
- **Turn on** is refused too if 2FA is already on. The recovery codes can no longer be replaced with just a session.
- **Turning on only enables the secret that was just checked.** If two requests cross, nothing unexpected gets turned on.
- **The settings page** shows "Checking…" while loading, and "Could not check" + "Try again" on failure. Never "Set up" as long as we don't know.

**To change phones**, the path is now: turn off (with the password), then set up and turn on again.

### 1.3 Bug #217 (the small one)

The "Turn off" form sent the password without checking it, even when empty. It was the only 2FA form checked only by the server.

**My fix (#218).** The browser checks the password **with the same rule as the server**, before sending. Empty password: the message "Enter your password" is shown, and nothing is sent.

### Technical terms

| Term | Simple explanation |
|---|---|
| **TOTP** | A one-time code computed from a shared secret and the time. Here: 6 digits, a new one every 30 seconds. The previous code and the next one are also accepted, so a code typed right at the switch isn't missed. |
| **Secret** | A random string of letters and digits, shared between the server and the app. It is what the QR code contains. |
| **Recovery codes** | 10 backup codes, each usable only once. The server only keeps a fingerprint (a **hash**) of each one, not the code itself. |
| **Session** | The "wristband" the server gives you after sign-in. The browser shows it with every request (in a cookie). |
| **HTTP code 409** (Conflict) | "Your request doesn't fit the current state." Here: "2FA is already on". |
| **Race condition** | Two requests arrive almost at the same time. The result depends on which one goes first. Like two people grabbing the last seat on a bus. |
| **Check then act** (TOCTOU) | The classic trap: you check, then you act, and in between someone changed the situation. |
| **Prisma** | The library that talks to the database. |
| **Zod / schema** | A list of rules for a form ("the password must not be empty"). The same schema is used by the browser and the server. |

## 2. The files

| File | Role | Author |
|---|---|---|
| [two-factor.service.ts](../../../../apps/api/src/auth/two-factor.service.ts) | All the server-side 2FA logic. | Victor (#5), Luca; **me**: the guards in `beginEnrolment`, `confirmEnrolment` and `enable` (#219) |
| [two-factor.service.spec.ts](../../../../apps/api/src/auth/two-factor.service.spec.ts) | Unit tests for the service, with a fake database. | Victor (#5); **me**: the tests for the guards (#219) |
| [auth.controller.ts](../../../../apps/api/src/auth/auth.controller.ts) | The `/api/auth/2fa/...` routes. | Victor, Luca, Bastian, Anaïs; **me**: two lines of documentation (#219) |
| [two-factor.e2e-spec.ts](../../../../apps/api/test/two-factor.e2e-spec.ts) | API tests with a real database. | Victor (#5); **me**: 3 tests (#219) |
| [errors.ts](../../../../packages/shared/src/schemas/errors.ts) | The list of error codes, shared between the API and the site. | Luca (#26), team; **me**: `twoFactor.alreadyEnabled` (#219) |
| [two-factor.ts](../../../../packages/shared/src/schemas/two-factor.ts) | The rules for the 2FA forms (including `DisableTwoFactorSchema`). | Victor, Luca (not changed by me) |
| [two-factor-panel.tsx](../../../../apps/web/app/[locale]/(main)/settings/2fa/two-factor-panel.tsx) | The 2FA settings page. | Victor (#5), Luca, Bastian; **me**: password check (#218), loading / failed states and handling the 409 (#219) |
| [auth-client.ts](../../../../apps/web/lib/auth/auth-client.ts) | The browser's calls to the API. | Victor (not changed by me) |
| `apps/web/messages/en.json`, `fr.json`, `de.json` | The new texts ("already on" error, "Checking…", "Try again"). | team; **me** (#219) |
| [e2e/tests/auth.spec.ts](../../../../e2e/tests/auth.spec.ts) | Tests in a real browser. | Victor, Luca, Anaïs, Bastian; **me**: 2 tests (#218, #219) |

### Diagram of the files and dependencies

```mermaid
flowchart LR
  subgraph web["Site (apps/web)"]
    PANEL["two-factor-panel.tsx (settings page)"]
    AC["auth-client.ts (API calls)"]
  end
  subgraph shared["Shared (packages/shared)"]
    TF["two-factor.ts (form rules)"]
    ERR["errors.ts (error codes)"]
  end
  subgraph api["API (apps/api)"]
    CTRL["auth.controller.ts (/2fa routes)"]
    SVC["two-factor.service.ts (logic)"]
    DB["Database: totpSecret, totpEnabledAt, recovery codes"]
  end

  PANEL --> AC
  PANEL -->|"checks the password"| TF
  AC -->|"HTTP requests"| CTRL
  CTRL --> SVC
  SVC --> DB
  SVC -.->|"twoFactor.alreadyEnabled error"| ERR
  PANEL -.->|"recognizes the code"| ERR
```

## 3. The code, piece by piece

> The excerpts are shortened: `// ...` marks what was cut, and the explanatory comments were added here. The exact code is in the linked file.

### 3.1 Set up: refuse if 2FA is already on

**In simple words.** Before, the server wrote the new secret **and** emptied the turn-on date. Now, it writes the new secret **only if** the turn-on date is empty. And it never touches that date here any more.

The database answers how many rows it changed. Zero rows = 2FA was on. So we answer 409, without giving out a secret.

```ts
async beginEnrolment(userId: string, email: string) {
  const secret = new OTPAuth.Secret({ size: 20 }).base32;
  const { count } = await this.prisma.user.updateMany({
    where: { id: userId, totpEnabledAt: null },
    data: { totpSecret: secret },
  });
  if (count === 0) {
    throw new ConflictException('twoFactor.alreadyEnabled');
  }
  // ... builds the QR code and returns it
}
```

**Why is the condition in the query itself?** We could have read first ("is 2FA on?"), then written. But between the read and the write, another request can turn 2FA on. Here, the database checks and writes **in one go**. Nobody can slip in between the two.

(`updateMany` instead of `update`: with Prisma, it's the way to write "change this if the condition is true" and find out how many rows changed.)

### 3.2 Turn on: refuse if 2FA is already on

**In simple words.** We read the user. We check, in this order:

1. Already on? → 409. (Even with a right code: otherwise, we would replace the owner's recovery codes.)
2. Not set up yet? → 400 `twoFactor.setupFirst`.
3. Wrong code? → 401 `twoFactor.invalidCode`.

If all is well, we turn it on, then create the recovery codes.

```ts
async confirmEnrolment(userId: string, code: string): Promise<string[]> {
  const user = await this.prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, totpSecret: true, totpEnabledAt: true },
  });
  if (user?.totpEnabledAt != null) {
    throw new ConflictException('twoFactor.alreadyEnabled');
  }
  if (user?.totpSecret == null) {
    throw new BadRequestException('twoFactor.setupFirst');
  }
  if (!this.verifyCode(user.totpSecret, user.email, code)) {
    throw new UnauthorizedException('twoFactor.invalidCode');
  }

  await this.enable(userId, user.totpSecret);
  return this.issueRecoveryCodes(userId);
}
```

I added the first `if`, and I pass to `enable` **the secret that was used to check the code**.

### 3.3 Turning on only enables the checked secret

**In simple words.** Here too we read, then write. In between, two things can happen:

- **Another tab starts "Set up" again.** It stores a new secret. If we turned it on anyway, 2FA would be tied to a secret the user never scanned. They would be locked out.
- **The user clicks "Turn on" twice.** Two requests go out. The first one turns it on. The second must not create a second set of codes, which would wipe out the first set already shown.

The solution: write **only if** the secret is still the one we checked **and** 2FA is not already on. If zero rows change, we read again just to pick the right error message.

```ts
private async enable(userId: string, checkedSecret: string): Promise<void> {
  const { count } = await this.prisma.user.updateMany({
    where: { id: userId, totpSecret: checkedSecret, totpEnabledAt: null },
    data: { totpEnabledAt: new Date() },
  });
  if (count > 0) {
    return;
  }
  const now = await this.prisma.user.findUnique({ /* ... reads totpEnabledAt */ });
  throw now?.totpEnabledAt != null
    ? new ConflictException('twoFactor.alreadyEnabled')
    : new BadRequestException('twoFactor.setupFirst');
}
```

- Double click → 2FA was turned on by the other request → 409.
- Secret changed → 2FA is not on → 400 "set up first".

In both cases, the error goes out **before** the recovery codes are created. I also made this function **private**: only the service can call it.

### 3.4 The new error code

**In simple words.** The API doesn't send a sentence, it sends a code. The site translates it into the user's language. I added the code to the shared list, and its translation in English, French and German.

```ts
  'twoFactor.invalidCode',
  /** Setup or enable on an account whose 2FA is on: turn it off first, with the password. */
  'twoFactor.alreadyEnabled',
```

In English: "Two factor authentication is already on. To change your authenticator, turn it off first."

In the controller, I only added the documentation of the 409 response (`@ApiConflictResponse`) on `2fa/setup` and `2fa/enable`.

### 3.5 The settings page: "I don't know" is not "off"

**In simple words.** Before, the page had a single "empty" value for three situations: "loading", "loading failed" and, by accident, "off". In all three cases, it showed "Set up".

Now, the status has three clearly separate forms: the real status, `'loading'`, `'failed'`. The page checks the last two cases first.

```tsx
type Status = TwoFactorStatus | 'loading' | 'failed';
// ...
const [status, setStatus] = useState<Status>('loading');
// ...
if (status === 'loading') {
  return <p role="status">{t('loading')}</p>;
}
if (status === 'failed') {
  // ... error message and Try again button
}
if (status.enabled) {
  // ... Turn off form
}
// ... otherwise: "off" and the Set up button
```

**And if the server answers 409?** For example, 2FA was turned on in another tab. The page closes the setup form and reloads the real status.

```tsx
async function staleOnConflict(result: ApiResult<unknown>) {
  if (!result.ok && result.code === 'twoFactor.alreadyEnabled') {
    setSetup(null);
    setStatus(await loadStatus());
  }
}
```

### 3.6 #218: checking the password before sending it

**In simple words.** Before sending, we run the password through the same rule as the server (`DisableTwoFactorSchema`: not empty, at most 128 characters). If the rule isn't met, we show the translated message and stop there. The "Turn on" form already did the same with the code.

```tsx
const parsed = DisableTwoFactorSchema.safeParse({ password });
if (!parsed.success) {
  setError(errorMessage(parsed.error.issues[0].message));
  return;
}
const result = await disableTwoFactor(parsed.data.password);
```

The server still checks on its side: we never trust the browser. The browser just avoids a useless request, and answers right away.

## 4. The execution path

### 4.1 The #216 attack, today

```mermaid
sequenceDiagram
  autonumber
  participant A as Intruder (Alice's session)
  participant API as API (controller + service)
  participant DB as Database

  Note over DB: Alice has 2FA on (totpEnabledAt set)
  A->>API: POST /api/auth/2fa/setup
  API->>DB: write a new secret IF totpEnabledAt is empty
  DB-->>API: 0 rows changed
  API-->>A: 409 twoFactor.alreadyEnabled, no secret
  A->>API: POST /api/auth/2fa/enable with a code
  API->>DB: read the user
  DB-->>API: totpEnabledAt set
  API-->>A: 409 twoFactor.alreadyEnabled
  Note over A,DB: Alice's 2FA and recovery codes have not changed
```

Before #219: the "setup" step emptied `totpEnabledAt` (2FA turned off), then "enable" turned on the intruder's secret and replaced Alice's codes.

### 4.2 Set up (POST /2fa/setup)

```mermaid
flowchart TD
  A["POST /api/auth/2fa/setup"] --> G{"Signed in?"}
  G -->|"no"| E401["401 auth.sessionRequired"]
  G -->|"yes"| U["Write the secret IF 2FA is not on"]
  U --> C{"One row changed?"}
  C -->|"no, already on"| E409["409 twoFactor.alreadyEnabled"]
  C -->|"yes"| OK["200: secret and QR code"]
```

### 4.3 Turn on (POST /2fa/enable)

```mermaid
flowchart TD
  A["POST /api/auth/2fa/enable with a code"] --> TH{"More than 20 attempts per minute from this address?"}
  TH -->|"yes"| E429["429 server.rateLimited"]
  TH -->|"no"| EN{"2FA already on?"}
  EN -->|"yes"| E409a["409 twoFactor.alreadyEnabled"]
  EN -->|"no"| SF{"Secret present?"}
  SF -->|"no"| E400a["400 twoFactor.setupFirst"]
  SF -->|"yes"| VC{"Code correct?"}
  VC -->|"no"| E401["401 twoFactor.invalidCode"]
  VC -->|"yes"| UM["Turn on IF the secret is the same and 2FA not on"]
  UM --> CNT{"One row changed?"}
  CNT -->|"yes"| RC["200: 10 recovery codes"]
  CNT -->|"no"| W{"Turned on in the meantime?"}
  W -->|"yes (double click)"| E409b["409 twoFactor.alreadyEnabled"]
  W -->|"no (secret changed)"| E400b["400 twoFactor.setupFirst"]
```

### 4.4 What the settings page shows

```mermaid
flowchart TD
  A["2FA settings page"] --> RC{"Recovery codes to show?"}
  RC -->|"yes"| SHOW["The 10 codes, only once"]
  RC -->|"no"| SU{"Setup in progress?"}
  SU -->|"yes"| QR["QR code, code field, Turn on"]
  SU -->|"no"| L{"Status?"}
  L -->|"loading"| LD["Checking..."]
  L -->|"failed"| ER["Could not check + Try again (no Set up)"]
  L -->|"on"| OFF["Password + Turn off"]
  L -->|"off"| ON["Set up button"]
```

### 4.5 The "Turn off" form (#218)

```mermaid
flowchart TD
  A["Click on Turn off"] --> P{"Password valid under the shared rule?"}
  P -->|"no (empty)"| MSG["Enter your password, nothing is sent"]
  P -->|"yes"| DEL["DELETE /api/auth/2fa"]
  DEL --> PW{"Password correct?"}
  PW -->|"no"| E401["401 auth.incorrectPassword"]
  PW -->|"yes"| D["2FA erased, the page reloads the status"]
```

## 5. A concrete example, step by step

**Alice** turned on her 2FA on November 20. She has 10 recovery codes. She leaves a shared computer without signing out.

1. Someone opens `/fr/settings/2fa`. The page first shows "Vérification de l'authentification à deux facteurs…" (Checking two factor authentication…). No "Set up" button.
2. The status arrives: 2FA on, 10 codes left. The page shows the password field and "Turn off".
3. They click "Turn off" with no password. The page shows "Saisis ton mot de passe" (Enter your password). Nothing is sent (#218).
4. They try the API directly: `POST /api/auth/2fa/setup`. The database changes nothing, because 2FA is on. Response: **409** `twoFactor.alreadyEnabled`. Alice's secret hasn't changed.
5. They try `POST /api/auth/2fa/enable` with a code. Response: **409**. Alice's recovery codes are intact.
6. The next day, Alice signs in normally, with her password and then the code from her app.

**Bob changes phones.**

1. He types his password and clicks "Turn off". 2FA is erased.
2. He clicks "Set up". 2FA is not on, so the new secret is written. He gets a QR code.
3. He scans it with his new phone, types the code, clicks "Turn on". The secret is indeed the one he scanned. 2FA is on, and he gets 10 new codes.

**Bob double-clicks "Turn on".** Both requests check the code. The first turns 2FA on and creates the codes. The second changes nothing (2FA is already on): it gets a 409. Only one set of codes exists.

## 6. The tests

### 6.1 Unit tests: [two-factor.service.spec.ts](../../../../apps/api/src/auth/two-factor.service.spec.ts)

The database is replaced by a **fake database**: we choose what it answers (for example "0 rows changed"). This lets us play out the races, which are hard to trigger for real.

| Test | What it proves |
|---|---|
| `stores a secret without enabling anything` | Setup writes the secret **only if** 2FA is not on, and doesn't touch the date. |
| `refuses setup once 2FA is on, and returns no secret (#216)` | 0 rows changed → 409 error. |
| `refuses to confirm once 2FA is on, and keeps the recovery codes (#216)` | Even with a real code: 409, and the recovery codes are not touched. |
| `enables the secret the code was checked against, and issues recovery codes` | Turning on targets the checked secret; 10 different codes are created. |
| `turns nothing on when another setup replaced the secret after the check` | Secret changed in the meantime → 400, no new codes. |
| `issues one set of codes when two confirmations race` | Double turn-on → 409 for the second one, no second set of codes. |

### 6.2 API tests: [two-factor.e2e-spec.ts](../../../../apps/api/test/two-factor.e2e-spec.ts)

The whole API starts, with a real database. My three tests:

| Test | What it proves |
|---|---|
| `refuses setup while 2FA is on, and the factor stays on` | 409, no secret returned, 2FA is still on, the old app still works. |
| `refuses enable while 2FA is on, and the recovery codes still work` | 409, no new codes, an old recovery code still works. |
| `sets up a new authenticator once 2FA was turned off` | After turning off with the password: a new app can be set up and turned on. |

### 6.3 Browser tests: [e2e/tests/auth.spec.ts](../../../../e2e/tests/auth.spec.ts)

| Test | What it proves |
|---|---|
| `checks the turn-off password in the browser before sending it` (#218) | With 2FA on, "Turn off" with no password shows "Enter your password", and **no** request is sent. |
| `offers no setup when the 2FA status cannot be read` (#219) | The test makes the status load fail: the page shows the error and **no** "Set up" button. After "Try again", the real status is shown. |

### 6.4 Commands

```bash
# Unit tests (no database needed)
pnpm --filter @ft/api exec vitest run src/auth/two-factor.service.spec.ts
make test                                   # all unit tests

# API tests: Postgres and Redis are needed
make stores-up
pnpm --filter @ft/api exec prisma migrate deploy
pnpm --filter @ft/api run test:e2e

# Browser tests
make test-e2e                               # starts the application then runs Playwright
pnpm --filter @ft/e2e run test:e2e tests/auth.spec.ts   # a single file, application already running
```

## 7. The concepts I need to be able to explain

- **TOTP**: a shared secret plus the time give the same code on both sides.
- **The 2FA steps**: set up (not required yet), turn on (a code proves the app works), sign in in two steps, turn off (with the password).
- **Why "not required yet" after setup**: a badly scanned QR must not lock the account.
- **The security rule**: removing or replacing 2FA costs the password, not just a session.
- **Checking and writing in one go**: the condition in the query, then we look at how many rows changed. Nobody can slip in between the two.
- **"Write only if nothing changed"**: turning on targets the exact secret we checked.
- **HTTP codes**: 409 (contradicts the state), 400 (missing step), 401 (wrong code or password), 429 (too many attempts).
- **"I don't know" is not "no"**: clear "loading" and "failed" states.
- **The same rule on both sides**: the browser for comfort, the server for security.

## 8. Possible questions at the oral defence

**Q: Who built the 2FA?**

A: Victor, in PR #5. I fixed two bugs: #216 (setup and turn-on accepted while 2FA is on) and #217 (turn-off password not checked in the browser).

**Q: What was the risk with #216?**

A: "Set up" only requires a session, and it turned 2FA off. Someone at a computer left signed in could turn 2FA off, put their own phone in, and replace the recovery codes. The real owner was locked out.

**Q: Why the condition in the query, and not an `if` after a read?**

A: Between the read and the write, another request can change the state. In the query, the database checks and writes in one go.

**Q: Why 409 and not 403?**

A: The user has the right to manage their 2FA. The problem isn't a permission, it's the state: it's already on. That's what 409 means. The message says what to do: turn it off first.

**Q: Why does `enable` receive the checked secret?**

A: Another tab can store a new secret right after the check. Without that, we would turn on a secret the user didn't scan.

**Q: And a double click on "Turn on"?**

A: The first request turns it on. The second changes nothing and gets a 409, before creating any codes. There is only one set of codes.

**Q: How do you change phones now?**

A: You turn it off with the password, then set up and turn on again. A test checks this path.

**Q: Why also fix the page, if the API already refuses?**

A: Showing "off" when we don't know is wrong. Before the API fix, that button really turned 2FA off. Now, the page only offers "Set up" if it knows 2FA is off.

**Q: If the browser checks the password, does the server still need to check it?**

A: Yes. You can bypass the browser (with curl, for example). The server applies the same rule. The browser just avoids a useless request.

**Q: Why the same rule on both sides?**

A: It's in the shared package. Both sides have exactly the same rules and the same error codes. They can't disagree.

**Q: Can an intruder guess codes on "Turn on"?**

A: The route is limited to 20 attempts per minute per IP address (`LOGIN_LIMIT_PER_MINUTE`), then 429. And if 2FA is on, it answers 409 without even looking at the code.

**Q: How did you test the races?**

A: With a fake database. I make it answer "0 rows changed", then either "not on" (secret changed) or "on" (double click). I check the error, and that no recovery code is created.
