# Lifecycle of a request in our NestJS API

This document ties three modules together:

- [the throttler](../throttler/README.md) (`IdentityThrottlerGuard`): **who** we count for the request limit;
- [the error codes](../error-codes/README.md) (`CodeValidationPipe`, `LangParam`, `ErrorCodeFilter`): **how** an error becomes a code;
- [the lessons API](README.md): an example of a "business" route.

## 1. The steps, in order

NestJS sends every HTTP request through a chain of steps. The order is fixed:

1. **Middlewares** (Express): code that sees the raw request, before Nest.
2. **Guards** (bouncers): "are you allowed through?" They return `true` or throw an exception.
3. **Interceptors**: code around the handler (before/after). We have no global one; only the avatar upload uses `FileInterceptor`.
4. **Pipes** (customs): check and transform the parameters (`@Param`, `@Query`, `@Body`).
5. **Handler**: the controller method, which calls the service.
6. **Exception filters** (customer service): if a step throws an exception, it jumps straight here. The filter builds the error response.

## 2. Where each piece is plugged in in our project

| Piece | Nest type | Plugged in where | Scope |
|---|---|---|---|
| `httpMetrics` | middleware | `app.use(httpMetrics)` in [app.setup.ts](../../../../apps/api/src/app.setup.ts) | every request |
| `express-session` (+ Redis) | middleware | `app.use(sessionMiddleware)` in [app.setup.ts](../../../../apps/api/src/app.setup.ts) | all |
| JSON parser (body-parser, 100 kB limit) | middleware | added by Nest itself at startup (`app.init()`) | all |
| `IdentityThrottlerGuard` | global guard | `{ provide: APP_GUARD, useClass: IdentityThrottlerGuard }` in [app.module.ts](../../../../apps/api/src/app.module.ts) | every route |
| `AuthGuard` | global guard | `{ provide: APP_GUARD, useClass: AuthGuard }` in [auth.module.ts](../../../../apps/api/src/auth/auth.module.ts) | all, except `@Public()` |
| `CodeValidationPipe` | global pipe | `app.useGlobalPipes(new CodeValidationPipe())` in [app.setup.ts](../../../../apps/api/src/app.setup.ts) | any parameter typed by a Zod DTO (`@Body`, `@Query`) |
| `LangParam` | parameter pipe | `@Param('lang', LangParam)` in the controllers | the `:lang` in URLs |
| `ErrorCodeFilter` | global filter | `app.useGlobalFilters(new ErrorCodeFilter(...))` in [app.setup.ts](../../../../apps/api/src/app.setup.ts) | every exception |
| `AvatarTooLargeFilter` | local filter | `@UseFilters(...)` in `users.controller.ts` | avatar upload only (runs before the global filter) |

`configureApp()` is called by [main.ts](../../../../apps/api/src/main.ts) **and** by the e2e tests. So the tests go through exactly the same chain as production.

## 3. The overall sequence diagram

```mermaid
sequenceDiagram
  autonumber
  participant C as Client (browser via Caddy, or Next.js)
  participant M as Middlewares (httpMetrics, session, body-parser)
  participant N as Nest router
  participant T as IdentityThrottlerGuard
  participant A as AuthGuard
  participant P as Pipes (CodeValidationPipe, LangParam)
  participant H as Controller then Service
  participant D as Prisma / PostgreSQL
  participant F as ErrorCodeFilter

  C->>M: HTTP request
  M->>M: timer started, session loaded from Redis
  alt unreadable JSON body or over 100 kB
    M-->>F: parser error (400 or 413)
  end
  M->>N: known route?
  alt unknown route
    N-->>F: NotFoundException (Nest's English sentence)
  end
  N->>T: canActivate
  T->>T: key = user:id, or ip:address
  alt quota exceeded
    T-->>F: ThrottlerException 429 server.rateLimited
  end
  T->>A: canActivate
  alt no valid session
    A-->>F: UnauthorizedException 401 auth.sessionRequired
  end
  A->>P: request.user filled in
  alt invalid parameter or body
    P-->>F: BadRequestException 400 with a list of codes
  end
  P->>H: clean, typed parameters
  H->>D: queries with explicit select
  D-->>H: rows
  alt business error
    H-->>F: NotFoundException or ConflictException with a code
  else bug (unexpected exception)
    H-->>F: any Error
  end
  H-->>C: 200 JSON
  F->>F: message already a code? otherwise replace it
  F-->>C: JSON statusCode + message (always an ERROR_CODES code)
  M->>M: on close, httpMetrics records the final status
```

> "Nest router": the part of Nest that maps a URL to a controller method (none of our files).

## 4. The decisions, in a single diagram

```mermaid
flowchart TD
  IN["HTTP request"] --> BP{"Body readable and under 100 kB?"}
  BP -->|"no, broken JSON"| E400R["400 request.invalid (filter)"]
  BP -->|"no, too large"| E413["413 request.tooLarge (filter)"]
  BP -->|"yes"| RT{"Known route?"}
  RT -->|"no"| E404U["404 server.unexpected (filter)"]
  RT -->|"yes"| TH{"Throttler quota OK?"}
  TH -->|"no"| E429["429 server.rateLimited"]
  TH -->|"yes"| AU{"Public route or valid session?"}
  AU -->|"no"| E401["401 auth.sessionRequired"]
  AU -->|"yes"| PI{"Pipes OK?"}
  PI -->|"no"| E400P["400 list of codes, e.g. course.unknownLanguage"]
  PI -->|"yes"| HD{"Does the service succeed?"}
  HD -->|"expected error"| EBIZ["404, 409... with a business code"]
  HD -->|"crash"| E500["500 server.unexpected + stack trace logged"]
  HD -->|"yes"| OK["200 + JSON validated by Zod"]
```

## 5. Order of the two global guards

Both guards are global (`APP_GUARD`). Nest runs them in the order it registers them. It first scans the root module (`AppModule`, where `IdentityThrottlerGuard` is declared), then the imported modules (`AuthModule`, where `AuthGuard` is declared). So **the throttler runs before authentication**.

Consequence: an anonymous user flooding a private route is counted by IP address and gets `429` after 100 requests (the default limit), even before the `401`.

> To check: this order is deduced from how Nest works (`scanner.js`); no test in the project pins it explicitly.

## 6. Example: a request that goes through everything

`GET /api/courses/xx/today`, with a valid session.

1. `httpMetrics` starts the timer. `express-session` loads the session.
2. No body (GET): the parser does nothing.
3. The router finds `LessonsController.today` (the route exists, `:lang` is `xx`).
4. `IdentityThrottlerGuard`: key `user:<id>`, under the limit → passes.
5. `AuthGuard`: the session has a `userId`, the user exists → passes.
6. `LangParam`: `LanguageSchema` rejects `xx`. The Zod message for this rule is `course.unknownLanguage`. `CodeValidationPipe` throws `BadRequestException(['course.unknownLanguage'])`.
7. The controller is **never** called. The database is not touched.
8. `ErrorCodeFilter`: the message is an array of valid codes → it lets Nest respond normally.

```json
{ "statusCode": 400, "message": ["course.unknownLanguage"], "error": "Bad Request" }
```

9. The front end reads `message[0]` (`readCode`) and shows the translation of `Errors.course.unknownLanguage` in the user's language.

## 7. Possible questions at the oral defence

**Q: In what order do middleware, guard, pipe and filter run?**

A: Middleware → guard → (interceptor) → pipe → handler. The exception filter only comes in if an exception is thrown, at any step.

**Q: Why is `httpMetrics` a middleware and not an interceptor?**

A: An interceptor runs after the guards. It would never see the 401s, the 429s, unknown routes or parser errors. The middleware sees everything.

**Q: Why is `configureApp` a function separate from `main.ts`?**

A: So that the e2e tests build the app with exactly the same pipes, filters and middlewares as production.

**Q: Does an error in a pipe reach the controller?**

A: No. The exception jumps straight to the filter. The controller and the database are not touched.
