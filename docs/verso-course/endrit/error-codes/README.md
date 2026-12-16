# Error codes: the foundation (`error-code.filter.ts`, `validation.pipe.ts`)

> PR involved: **#126** ("send an error code in every error message", ticket #108).
> To see where these pieces sit in the path of a request: [../lessons-api/request-lifecycle.md](../lessons-api/request-lifecycle.md).

## 1. What it is for

**The problem.** The API does not know the user's language. Only the browser knows it. If the API sends back an English sentence (`"Validation failed"`, `"Cannot GET /api/foo"`, `"Internal server error"`), a French learner sees English, or the generic message « Une erreur est survenue ».

**The rule (the "contract").** In every error response from the API, the `message` field holds **a code** from the `ERROR_CODES` list, never a sentence. Examples: `course.notFound`, `request.invalid`, `server.rateLimited`. The front end translates that code into the user's language (en, fr, de).

**The two pieces I wrote to keep this contract:**

| Piece | Nest type | What it does |
|---|---|---|
| `CodeValidationPipe` | **pipe** (customs for parameters) | When a body or a parameter does not match its Zod schema, it puts the **codes** in `message` (instead of `"Validation failed"`). |
| `ErrorCodeFilter` | **exception filter** (after-sales service) | Last safety net: any error whose `message` is not a code is rewritten with a fallback code. |

### Technical terms

| Term | Simple explanation |
|---|---|
| **Pipe** | A function Nest calls on a parameter **before** the controller. It validates (and can transform). If it throws an exception, the controller is never called. |
| **Exception filter** | A class Nest calls when an exception is not caught. It decides which HTTP response is sent. `@Catch()` with no argument = it catches **everything**. |
| **`HttpException`** | Nest's exception that carries an HTTP status (`NotFoundException` = 404, `ConflictException` = 409…). |
| **`BaseExceptionFilter`** | Nest's default filter. Ours extends it and calls `super.catch(...)` to keep the standard `{ statusCode, message }` format. |
| **Zod** | A schema library. Each rule has a message; in our code that message **is** a code (`.min(3, 'displayName.tooShort')`). |
| **`nestjs-zod`** | Connects Zod and Nest: `createZodDto` (a DTO from a schema) and `createZodValidationPipe` (a pipe factory). |
| **body-parser** | The Express middleware that reads the JSON body. Its default limit is 100 kB. |

## 2. The files

| File | Role | Author |
|---|---|---|
| [error-code.filter.ts](../../../../apps/api/src/error-code.filter.ts) | `ErrorCodeFilter` + the functions `messageOf`, `isCoded`, `statusOf`, `fallbackCode`. | me (#126) |
| [validation.pipe.ts](../../../../apps/api/src/validation.pipe.ts) | `CodeValidationPipe` (#126), `LangParam`. `LangParam` was created by ninisse in `courses.controller.ts` (#60); I switched it to `CodeValidationPipe` (#126), then moved it here to share it (#128). `UserIdParam` was added later by VictorBro (#189, friends, ticket #155). | me + VictorBro |
| [app.setup.ts](../../../../apps/api/src/app.setup.ts) | **Wires** the pipe and the filter for the whole app: `app.useGlobalPipes(new CodeValidationPipe())` and `app.useGlobalFilters(new ErrorCodeFilter(app.getHttpAdapter()))`. | team |
| [app.module.ts](../../../../apps/api/src/app.module.ts) | `ThrottlerModule.forRoot({ …, errorMessage: 'server.rateLimited' })`: the throttler sends a code too (#126). | team |
| [main.ts](../../../../apps/api/src/main.ts) | Creates the app and calls `configureApp(app)` (in `app.setup.ts`). | team |
| [packages/shared/src/schemas/errors.ts](../../../../packages/shared/src/schemas/errors.ts) | `ERROR_CODES` (the list), the `ErrorCode` type, `isErrorCode()`. **The shared contract** between the API and the front end. | team |
| [packages/shared/src/schemas/language.ts](../../../../packages/shared/src/schemas/language.ts) | `LanguageSchema = z.enum(LEARNABLE_LANGUAGES, 'course.unknownLanguage')`: used by `LangParam`. | me (created in my PR #32, merged into #29; the error code in #126) |
| [apps/web/lib/api/api-client.ts](../../../../apps/web/lib/api/api-client.ts) | `readCode(body)`: reads `message` (or `message[0]` if it is an array). No JSON body → `server.unexpected`. Network down → `network.unreachable`. | front end |
| [apps/web/lib/i18n/error-message.ts](../../../../apps/web/lib/i18n/error-message.ts) | `useErrorMessage()`: turns a code into a translated sentence (`Errors.<code>`). Unknown code → `unknown`. | front end |
| [apps/web/messages/fr.json](../../../../apps/web/messages/fr.json) (and `en.json`, `de.json`) | The translations, `Errors` section. | team |
| [apps/web/lib/i18n/messages.test.ts](../../../../apps/web/lib/i18n/messages.test.ts) | Checks that `Errors` holds **exactly** the keys of `ERROR_CODES`, in all 3 languages. | team |
| [apps/api/test/error-codes.e2e-spec.ts](../../../../apps/api/test/error-codes.e2e-spec.ts) | E2e test: one request per error source, and checks that `message` is a code. | me (#126, for the most part) |

Where `LangParam` is used: `lessons.controller.ts`, `attempts.controller.ts`, `courses.controller.ts`, `discussion.controller.ts`. (`UserIdParam`: `users.controller.ts`, `friends.controller.ts`, `messages.controller.ts`.)

### Diagram of files and dependencies

```mermaid
flowchart LR
  subgraph shared["packages/shared"]
    EC["schemas/errors.ts (ERROR_CODES, isErrorCode)"]
    LS["schemas/language.ts (LanguageSchema)"]
    US["schemas/user.ts, course.ts... (Zod rules with codes)"]
  end
  subgraph api["apps/api/src"]
    MAIN["main.ts"]
    SETUP["app.setup.ts (configureApp)"]
    MODULE["app.module.ts (ThrottlerModule errorMessage)"]
    PIPE["validation.pipe.ts (CodeValidationPipe, LangParam)"]
    FILTER["error-code.filter.ts (ErrorCodeFilter)"]
    CTRLS["controllers (lessons, courses, attempts...)"]
  end
  subgraph web["apps/web"]
    CLIENT["lib/api/api-client.ts (readCode)"]
    MSG["lib/i18n/error-message.ts (useErrorMessage)"]
    JSON["messages/en, fr, de .json (Errors)"]
    MTEST["lib/i18n/messages.test.ts"]
  end

  MAIN --> SETUP
  SETUP -->|"useGlobalPipes"| PIPE
  SETUP -->|"useGlobalFilters"| FILTER
  CTRLS -->|"@Param lang"| PIPE
  PIPE --> EC
  PIPE --> LS
  FILTER --> EC
  US --> EC
  CLIENT -->|"reads message"| MSG
  MSG --> EC
  MSG --> JSON
  MTEST --> EC
  MTEST --> JSON
```

## 3. The `ERROR_CODES` contract

- Defined only once: `packages/shared/src/schemas/errors.ts`, an `as const` array.
- `type ErrorCode = (typeof ERROR_CODES)[number]`: TypeScript knows the exact list.
- `isErrorCode(value)`: true if `value` is in the list.
- The shared Zod schemas use these codes as messages. The **same** schema runs in the browser (form validation) and in the API (body validation).
- The WebSocket too: `packages/shared/src/events/socket.ts` has `code: z.enum(ERROR_CODES)`.
- Safeguard against forgetting: `messages.test.ts` fails if a code does not have its 3 translations.

Codes tied to this foundation:

| Code | Status | Who sends it | fr translation |
|---|---|---|---|
| `request.invalid` | 400 | the filter (broken JSON) or the pipe (rule without a code) | « La requête est illisible » |
| `request.tooLarge` | 413 | the filter (body > 100 kB) | « La requête est trop volumineuse » |
| `server.unexpected` | 404, 500, other | the filter (unknown route, crash) | « Le serveur a répondu HTTP {status} » |
| `server.rateLimited` | 429 | the throttler | « Trop de tentatives. Nouvel essai possible dans une minute » |
| `course.unknownLanguage` | 400 | `LangParam` | « Cette langue n'est pas proposée » |
| `auth.sessionRequired` | 401 | `AuthGuard` | « Connexion requise pour continuer » |

## 4. `CodeValidationPipe` in detail

```ts
export const CodeValidationPipe = createZodValidationPipe({
  // nestjs-zod types the error as unknown, so check it is Zod's before reading issues.
  createValidationException: (error: unknown) =>
    new BadRequestException(
      error instanceof ZodError
        ? [
            // A Set keeps one copy of each code: three mistyped fields give one
            // `request.invalid`, not three. Spread back into an array, which is
            // what BadRequestException puts in `message`.
            ...new Set(
              error.issues.map((issue) =>
                // An issue no rule names (the body is not an object, a key holds
                // the wrong type) carries Zod's English default instead of a code.
                isErrorCode(issue.message) ? issue.message : 'request.invalid',
              ),
            ),
          ]
        : // Never happens with nestjs-zod, which always passes a ZodError: a
          // code anyway, so even this branch keeps the contract.
          'request.invalid',
    ),
});
```

In simple words:

1. `createZodValidationPipe` (from `nestjs-zod`) builds a pipe **class**. We change only one thing: the exception thrown on failure.
2. Zod returns a list of problems (`issues`). Each problem has a `message`.
3. If that message is a known code, we keep it. Otherwise (for example the body is not an object, or a field has the wrong type), Zod put a default English sentence there: we replace it with `request.invalid`.
4. `new Set(...)` removes duplicates: three mistyped fields give **one** `request.invalid`, not three.
5. `BadRequestException([...])` → status 400, and `message` is the array of codes.

Result:

```json
{ "statusCode": 400, "message": ["email.invalid", "password.tooShort"], "error": "Bad Request" }
```

**Two uses:**

- **Global**: `app.useGlobalPipes(new CodeValidationPipe())`. It validates any parameter whose type is a DTO created with `createZodDto` (body, query). Example: `LessonQueryDto` on `GET lessons`.
- **Per parameter**: `LangParam = new CodeValidationPipe(LanguageSchema)`. A single shared instance. Used like this: `@Param('lang', LangParam) lang: Language`. `/api/courses/klingon/...` → `400 ["course.unknownLanguage"]`, and the service never receives `'klingon'`.

## 5. `ErrorCodeFilter` in detail

```ts
// No argument: catches every exception, not only one class of them.
@Catch()
export class ErrorCodeFilter extends BaseExceptionFilter {
  // Nest's own name for its handler, so these lines read like the ones it logs.
  private readonly logger = new Logger('ExceptionsHandler');

  override catch(exception: unknown, host: ArgumentsHost): void {
    // Almost every error lands here: already coded, so Nest replies as usual.
    if (exception instanceof HttpException && isCoded(messageOf(exception.getResponse()))) {
      super.catch(exception, host);
      return;
    }

    const status = statusOf(exception);
    // A 500 is a bug: keep the stack in the log, as Nest's own handler does.
    // A 4xx is the caller's mistake and needs no log.
    if (status >= 500) {
      this.logger.error(exception);
    }
    // Same status, coded message: the reply keeps Nest's { statusCode, message } shape.
    super.catch(new HttpException(fallbackCode(status), status), host);
  }
}
```

The helper functions:

| Function | Role |
|---|---|
| `messageOf(response)` | The response of an `HttpException` is either a string or an object `{ message, … }`. We get `message`. |
| `isCoded(message)` | True if it is **one** valid code, or a **non-empty** array whose elements are **all** codes. |
| `statusOf(exception)` | `HttpException` → its status. body-parser error (`http-errors`) → its `statusCode` (e.g. 413). Otherwise → 500. |
| `fallbackCode(status)` | 400 → `request.invalid`; 413 → `request.tooLarge`; everything else → `server.unexpected`. |

What the filter catches (things that never go through our code):

- **Broken JSON**: Nest turns the parser error into a `BadRequestException` with an English sentence → 400 `request.invalid`.
- **Body > 100 kB**: body-parser throws an `http-errors` error with `statusCode: 413` (it is **not** an `HttpException`) → 413 `request.tooLarge`.
- **Unknown route**: Nest throws `NotFoundException("Cannot GET /api/…")` → 404 `server.unexpected`.
- **Crash** (`throw new Error('boom')` in a handler) → 500 `server.unexpected`, and the stack is logged under the name `ExceptionsHandler` (as Nest does).

A filter set on a route (`@UseFilters(AvatarTooLargeFilter)` in `users.controller.ts`) runs **before** the global filter, so it keeps its own response.

### Filter decision diagram

```mermaid
flowchart TD
  E["Exception caught (any kind)"] --> H{"Is it an HttpException?"}
  H -->|"yes"| C{"Is its message a code, or a list of codes?"}
  C -->|"yes"| PASS["super.catch: Nest replies as is"]
  C -->|"no"| ST1["status = exception.getStatus()"]
  H -->|"no"| SC{"Has a numeric statusCode? (http-errors)"}
  SC -->|"yes"| ST2["status = statusCode (e.g. 413)"]
  SC -->|"no"| ST3["status = 500"]
  ST1 --> LOG{"status >= 500?"}
  ST2 --> LOG
  ST3 --> LOG
  LOG -->|"yes"| L["logger.error(exception): the stack is kept"]
  LOG -->|"no"| FB
  L --> FB{"Which status?"}
  FB -->|"400"| R400["message = request.invalid"]
  FB -->|"413"| R413["message = request.tooLarge"]
  FB -->|"other (404, 500...)"| RX["message = server.unexpected"]
  R400 --> OUT["super.catch(new HttpException(code, status))"]
  R413 --> OUT
  RX --> OUT
```

### Sequence diagram: a broken JSON body

```mermaid
sequenceDiagram
  autonumber
  participant C as Client
  participant BP as body-parser (Express)
  participant N as Nest
  participant F as ErrorCodeFilter
  participant B as BaseExceptionFilter (super)

  C->>BP: POST /api/auth/login, body that is not JSON
  BP-->>N: parsing error (English sentence)
  N->>F: BadRequestException, message in English
  F->>F: isCoded(message)? no
  F->>F: statusOf = 400, fallbackCode(400) = request.invalid
  F->>B: super.catch(new HttpException(request.invalid, 400))
  B-->>C: 400 JSON statusCode 400, message request.invalid
```

### Sequence diagram: an invalid parameter (pipe), then the front end

```mermaid
sequenceDiagram
  autonumber
  participant U as User
  participant W as Front end (api-client.ts, error-message.ts)
  participant G as Guards (throttler, auth)
  participant P as LangParam (CodeValidationPipe)
  participant CT as LessonsController
  participant F as ErrorCodeFilter

  U->>W: action that calls the API with lang = klingon
  W->>G: GET /api/courses/klingon/today
  G->>P: session OK, quota OK
  P->>P: LanguageSchema.safeParse(klingon) fails
  P->>P: issue.message = course.unknownLanguage (known code)
  P-->>F: BadRequestException([course.unknownLanguage])
  Note over CT: never called
  F->>F: isCoded = yes, nothing is changed
  F-->>W: 400, message = [course.unknownLanguage]
  W->>W: readCode takes message[0]
  W->>W: t(course.unknownLanguage) in French
  W-->>U: « Cette langue n'est pas proposée »
```

## 6. What actually happens?

### Case 1: a handler crashes

In the e2e test, a test route does `throw new Error('boom')`.

1. The request passes the guards (the test uses an agent with a session, otherwise `AuthGuard` would answer 401 first).
2. The handler throws `Error('boom')`. It is not an `HttpException`.
3. `ErrorCodeFilter.catch`: the first `if` is false.
4. `statusOf`: no `statusCode` → 500.
5. `500 >= 500` → `logger.error(exception)`: the "boom" stack goes to the logs.
6. `fallbackCode(500)` → `server.unexpected`.
7. `super.catch(new HttpException('server.unexpected', 500))` → response:

```json
{ "statusCode": 500, "message": "server.unexpected" }
```

8. The front end shows « Le serveur a répondu HTTP 500 » (it reads the status from the response).

### Case 2: a body that is too large

`POST /api/auth/login` with a 200,000-character email.

1. body-parser reads the body and stops at 100 kB: it throws an `http-errors` error with `statusCode: 413`.
2. The filter: not an `HttpException` → `statusOf` reads `statusCode` = 413.
3. 413 < 500 → no log (it is the client's mistake, not a bug).
4. `fallbackCode(413)` → `request.tooLarge`.

```json
{ "statusCode": 413, "message": "request.tooLarge" }
```

## 7. The e2e test (`error-codes.e2e-spec.ts`)

It starts the real app with `configureApp(app)` (like `main.ts`) and adds a test `CrashController`. One case per error source:

| Case | Status | Expected `message` |
|---|---|---|
| Invalid sign-up body | 400 | array containing `email.invalid`, only codes |
| `PATCH /api/courses/klingon` | 400 | `["course.unknownLanguage"]` |
| `GET /api/courses` without a session | 401 | `auth.sessionRequired` |
| Body `{not json` | 400 | `request.invalid` |
| JSON body `[1]` (not an object) | 400 | `["request.invalid"]` (comes from the **pipe**, hence the array) |
| Body > 100 kB | 413 | `request.tooLarge` |
| Unknown route | 404 | `server.unexpected` |
| Crash | 500 | `server.unexpected` + `Logger.error` called with `boom` |
| 21st login in one minute from the same IP | 429 | `server.rateLimited` |
| 21st sign-up in one minute from the same IP | 429 | `server.rateLimited` |

Test trick: each login or sign-up case uses its own `X-Forwarded-For` address (`198.51.100.x`, a range reserved for documentation) so it does not use up the quota of the other cases. The cases with a session go through one shared `agent`, which has a single address.

## 8. Possible oral questions

**Q: Why send codes and not sentences?**

A: The API does not know the reader's language. The browser does. The code is translated on the front end in `messages/{en,fr,de}.json`.

**Q: What is the difference between a pipe and a filter?**

A: The pipe acts **before** the controller, on the parameters: it validates and can refuse. The filter acts **after** an exception: it builds the error response.

**Q: Why a filter on top of the pipe?**

A: Some errors never go through our code: broken JSON, a body that is too large (body-parser), an unknown route (Nest router), an unexpected crash. The filter is the last safety net.

**Q: Why `@Catch()` with no argument?**

A: To catch **all** exceptions, not only one class.

**Q: Why extend `BaseExceptionFilter`?**

A: To keep Nest's standard response format (`{ statusCode, message }`) and its handling of special cases. We only change the message.

**Q: Why log only the 500s?**

A: A 500 is a bug: we want the stack. A 4xx is the client's mistake: no need to fill the logs.

**Q: Why the `Set` in the pipe?**

A: To avoid repeating the same code. Three mistyped fields give a single `request.invalid`.

**Q: What does `isCoded` do with `["email.invalid", "Some sentence"]`?**

A: It returns false: **all** the elements must be codes, because the front end could read any of them (it reads the first one). The filter then replaces it with the fallback code.

**Q: Where are the pipe and the filter wired in?**

A: In `configureApp()` (`app.setup.ts`): `useGlobalPipes` and `useGlobalFilters`. `main.ts` and the e2e tests both call `configureApp`.

**Q: How do you make sure no code is missing a translation?**

A: `apps/web/lib/i18n/messages.test.ts` compares the `Errors` keys of the 3 language files with `ERROR_CODES`. If one is missing, the test fails.

**Q: What happens if the front end receives an unknown code?**

A: `useErrorMessage` uses `unknown`: « Une erreur est survenue. Réessaie. » Never raw English text.
