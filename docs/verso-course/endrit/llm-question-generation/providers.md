# The `LlmProvider` abstraction: interface, Gemini, Fixture, factory, token

> Back to the [module README](README.md).
> Code: [llm.provider.ts](../../../../apps/api/src/llm/llm.provider.ts), [llm.factory.ts](../../../../apps/api/src/llm/llm.factory.ts), [llm.module.ts](../../../../apps/api/src/llm/llm.module.ts), [gemini.provider.ts](../../../../apps/api/src/llm/gemini.provider.ts), [fixture.provider.ts](../../../../apps/api/src/llm/fixture.provider.ts), [disabled.provider.ts](../../../../apps/api/src/llm/disabled.provider.ts).

---

## 1. The idea in one picture

A **power socket**: the appliance (the stock service) has a standard plug. It does not matter what is behind the wall (Gemini, Fixture, a future OpenAI), as long as it fits the shape of the socket.

- The **shape of the socket** = the `LlmProvider` interface.
- The **electrician** who connects the right cable at startup = the `createLlmProvider` factory.
- The **label** on the socket = the `LLM_PROVIDER` token.

---

## 2. The class diagram

```mermaid
classDiagram
  direction LR

  class LLM_PROVIDER {
    <<token Symbol>>
  }

  class LlmProvider {
    <<interface>>
    +info TutorInfo
    +generateStructured(request) Promise
    +streamText(request) AsyncIterable
    +check() Promise
  }

  class StructuredRequest {
    <<interface>>
    +purpose LlmPurpose
    +system string
    +user string
    +schema ZodType
  }

  class GeminiProvider {
    -logger Logger
    -options apiKey and model
    +generateStructured(request) Promise
    +streamText(request) AsyncIterable
    +check() Promise
    -send(request) Promise
  }

  class FixtureProvider {
    +generateStructured() Promise never
    +streamText(request) AsyncIterable
    +check() Promise
  }

  class DisabledProvider {
    +generateStructured() Promise never
    +streamText() AsyncIterable
    +check() Promise
  }

  class LlmError {
    +retryable boolean
    +reason LlmFailure
    +quota QuotaRefusal
  }

  class Error

  class createLlmProvider {
    <<function factory>>
    +LLM_PROVIDER string
    +LLM_API_KEY string
    +LLM_MODEL string
  }

  class LlmModule {
    <<NestJS module>>
    provide LLM_PROVIDER
    inject ConfigService
    useFactory
  }

  class QuestionStockService {
    <<Injectable>>
    -llm LlmProvider
    +restock(cell, unseen) Promise
  }

  LlmProvider <|.. GeminiProvider : implements
  LlmProvider <|.. FixtureProvider : implements
  LlmProvider <|.. DisabledProvider : implements
  LlmProvider ..> StructuredRequest : receives
  Error <|-- LlmError : extends
  GeminiProvider ..> LlmError : throws
  FixtureProvider ..> LlmError : throws (generateStructured)
  DisabledProvider ..> LlmError : throws (generateStructured, streamText)
  createLlmProvider ..> GeminiProvider : new if gemini
  createLlmProvider ..> FixtureProvider : new if fixture
  createLlmProvider ..> DisabledProvider : new if disabled
  LlmModule ..> createLlmProvider : useFactory calls
  LlmModule --> LLM_PROVIDER : registers and exports
  QuestionStockService --> LLM_PROVIDER : Inject
```

How to read it:

- `<|..` = "implements" (a class follows an interface).
- `<|--` = "inherits from" (`LlmError extends Error`).
- `..>` = "uses / creates".
- `GeminiProvider`, `FixtureProvider` and `DisabledProvider` **do not have** `@Injectable()`: Nest does not build them itself. The factory does the `new`. Nest only sees the result, stored under the token.

---

## 3. The contract, word by word

```ts
// llm.provider.ts (comments removed)
export interface LlmProvider {
  generateStructured<S extends z.ZodType>(request: StructuredRequest<S>): Promise<z.output<S>>;
  streamText(request: StreamRequest): AsyncIterable<string>;
  readonly info: TutorInfo;
  check(): Promise<LlmCheck>;
}
```

`streamText` (added in #201) is used by the lesson tutor: it returns the reply piece by piece. Placement questions only use `generateStructured`.

`info` and `check` (added later, for the "AI tutor" section of `/profile`): `info` says which provider and which model are running, never the key; `check` tests the key with the smallest real request (for Gemini, a one-word reply), so it spends one request from the key's quota. It never throws: every outcome is a status (`ok`, `invalid_key`, `quota`, `quota_day`…). The Fixture answers `fixture` and the `DisabledProvider` `disabled`, without any call.

- `<S extends z.ZodType>`: a **generic**. `S` is the type of the Zod schema passed in the request.
- `Promise<z.output<S>>`: the reply will arrive later (`await`) and will have **the shape described by the schema**. If you pass the grammar schema, TypeScript knows the result has `items`.
- Result: **no cast** (`as T`) in the caller. In PR #69, the signature was `generateStructured<T>(prompt): Promise<T>`: the caller picked `T` without any check.

`StructuredRequest`:

| Field | Role | Example |
|---|---|---|
| `purpose` | Label for logs and metrics. Type `` `question-batch:${QuestionCategory}` `` (or `'lesson-discussion'` for the tutor): a typo does not compile. | `"question-batch:grammar"` |
| `system` | The rules and the model's role. | `"You are an expert CEFR language exam designer..."` |
| `user` | The precise request. | `"Write 13 B1 grammar questions in \"fr\", one per topic."` |
| `schema` | The Zod schema that describes **and** checks the reply. | `generatedBatchSchema('grammar')` |

---

## 4. The factory: which provider, when

```mermaid
flowchart TD
  Boot["API startup: Nest calls useFactory"] --> Read["ConfigService reads LLM_PROVIDER, LLM_API_KEY, LLM_MODEL"]
  Read --> P{"LLM_PROVIDER?"}
  P -->|"missing or fixture"| Fx["new FixtureProvider()"]
  P -->|"gemini"| K{"LLM_API_KEY set?"}
  K -->|"no"| Err1["throw: LLM_PROVIDER=gemini needs LLM_API_KEY (the API does not start)"]
  K -->|"yes"| M["model = LLM_MODEL or gemini-3.6-flash"]
  M --> Gm["new GeminiProvider({ apiKey, model })"]
  P -->|"disabled"| Ds["new DisabledProvider()"]
  P -->|"other value"| Err2["throw: must be fixture, gemini or disabled (the API does not start)"]
  Fx --> Metric["showProvider: ft_llm_provider_info metric"]
  Gm --> Metric
  Ds --> Metric
  Metric --> Tok["Object stored under the LLM_PROVIDER token"]
```

Where the values are:

| Place | `LLM_PROVIDER` | Comment |
|---|---|---|
| [.env.example](../../../../.env.example) | empty | Empty on purpose: `compose.yml` turns it into `fixture` locally, and a server has to choose. The key is empty too: a real committed key would be a leak. |
| [compose.yml](../../../../compose.yml) (dev) | `${LLM_PROVIDER:-fixture}` | Default `fixture`. |
| [compose.deploy.yml](../../../../compose.deploy.yml) (prod) | `${LLM_PROVIDER:?set LLM_PROVIDER to fixture, gemini or disabled}` | Required: docker compose refuses to start without it. |
| [llm.factory.ts](../../../../apps/api/src/llm/llm.factory.ts) | `LLM_PROVIDER = 'fixture'` (parameter default) | Last safety net. |

**Why fail at startup?** "Fail fast": a bad config must break right away, with a clear message, and not later at the first restock while a learner is using the app.

**Difference from #69**: before, `GeminiProvider` read the `ConfigService` **on every call** and discovered the missing key at the first call. Now the factory checks once, and Gemini just receives `{ apiKey, model }`.

---

## 5. `GeminiProvider`: the path of a call

```mermaid
sequenceDiagram
  participant S as QuestionStockService
  participant G as GeminiProvider
  participant API as Gemini API (Google)
  participant Z as Zod schema

  S->>G: generateStructured(request)
  G->>G: startTimer (duration metric)
  G->>API: POST models/gemini-3.6-flash:generateContent, header x-goog-api-key, timeout 90 s
  alt no HTTP response (network, DNS, timeout)
    G-->>S: LlmError unreachable, retryable
  else status outside 2xx
    G-->>S: LlmError rate_limited if 429 otherwise http_error, retryable if 408, per-minute 429 or 5xx
  else 200
    API-->>G: JSON with candidates, usageMetadata
    G->>G: token log + counters
    alt promptFeedback.blockReason
      G-->>S: LlmError blocked, not retryable
    else finishReason other than STOP
      G-->>S: LlmError incomplete, not retryable
    else STOP
      G->>G: joins the parts without the thought ones, JSON.parse
      G->>Z: schema.safeParse(json)
      alt valid
        Z-->>G: typed data
        G-->>S: items
      else invalid
        G-->>S: LlmError invalid, retryable
      end
    end
  end
```

The body sent (`requestBody` function):

```json
{
  "systemInstruction": { "parts": [{ "text": "<the system text>" }] },
  "contents": [{ "role": "user", "parts": [{ "text": "<the user text>" }] }],
  "generationConfig": {
    "responseMimeType": "application/json",
    "responseJsonSchema": "<z.toJSONSchema(schema)>"
  }
}
```

Careful: the rules written with `.refine()` (answer among the options, different options, one item per topic) **do not make it** into the JSON Schema. Gemini does not see them. They are checked afterwards, by `safeParse`. That is why an `invalid` error is **retryable**: the model writes something different on each call.

### Error table (`LlmFailure`)

| `reason` | When | `retryable` |
|---|---|---|
| `unreachable` | No HTTP response: network, DNS, 90 s timeout | yes |
| `rate_limited` | HTTP 429, per-minute or daily quota (`LlmError.quota` says which) | yes for the minute, no for the day |
| `http_error` | Any other status outside 2xx. 408 and 5xx: yes. 400, 401, 403, 404: no | depends |
| `blocked` | Gemini refuses the prompt (safety filters) | no |
| `incomplete` | `finishReason` is not `STOP` (e.g. `MAX_TOKENS`) | no |
| `invalid` | The reply is not JSON, or does not pass the Zod schema | yes |
| `disabled` | The Fixture (for questions) or the `DisabledProvider`: no LLM behind it | no |

`reason` is a **fixed list** of words (and not the free-form message) because Prometheus counts failures by `reason`: there must be a small number of possible values. Added in #130.

---

## 6. `FixtureProvider`: why it always fails

```ts
async generateStructured(): Promise<never> {
  throw new LlmError('LLM_PROVIDER=fixture writes no questions', false, 'disabled');
}
```

- `Promise<never>`: this promise **never** has a value, it is always rejected. `never` is compatible with any type, so the contract is respected.
- It ignores the request: a method with fewer parameters still follows the interface.
- `retryable: false`: retrying would fail the same way.
- `reason: 'disabled'`: the stock service counts these failures separately (`llm_disabled`), so that the "failing restocks" alert does not go off on a stack without a key, where this is normal.

**Why no fake questions (as in #69)?** A fake question inserted into `QuestionBank` would be served to a real learner as a real one. Better to fail cleanly: placement then brings back the oldest seen question (the fallback).

---

## 7. Oral questions on this part

**Q: What is the difference between `provide` / `useFactory` / `inject`?**

A: `provide` = the name (the token). `useFactory` = the function that builds the object. `inject` = what Nest must pass to that function (here `ConfigService`).

**Q: Why `exports: [LLM_PROVIDER]`?**

A: Without it, only `LlmModule` could use it. `QuestionGenerationModule` imports `LlmModule` and can then inject the token.

**Q: Why doesn't `GeminiProvider` have `@Injectable()`?**

A: Nest does not build it. The factory does `new GeminiProvider(...)` after checking the config. `@Injectable()` is only for classes that Nest instantiates itself.

**Q: Why the key in a header and not in the URL?**

A: URLs often end up in logs (proxy, server). A header is less exposed.

**Q: Who decides whether to retry, the service or the provider?**

A: The provider sets `retryable`, because only it knows about HTTP and Gemini. The service just applies the rule "a 2nd attempt if `retryable`".
