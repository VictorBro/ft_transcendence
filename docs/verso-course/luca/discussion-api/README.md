# La discussion de leçon côté API : le tuteur LLM en streaming

> **PR concernée : #201** (issue #150), squash `5421cb8` sur `main`, 19 commits d'origine, tous de moi (`lumattei`). J'y suis revenu dans **#241** (issue #239) pour passer la réponse du tuteur de 1 000 à 10 000 tokens.
> **Fichiers à moi** : `discussion.controller.ts`, `discussion.service.ts`, `event-stream.ts`, `discussion-limits.ts`, `discussion-prompt.ts` et leurs tests, `disabled.provider.ts`, `gemini.provider.stream.spec.ts`, `discussion.e2e-spec.ts`.
> **À moi dans des fichiers d'autres personnes** : `streamText` dans `llm.provider.ts`, `gemini.provider.ts` et `fixture.provider.ts`, le cas `disabled` de `llm.factory.ts`, `findAttempt` dans `attempts.service.ts`, la métrique `ft_llm_discussion_limited_total`, le panneau Grafana « Lesson discussion », le schéma `LessonDiscussionSchema` et les codes `llm.*`.
> **Pas à moi** : l'interface `LlmProvider`, `generateStructured`, la factory et le fixture d'origine (Endrit #69, Victor dans #104), les métriques LLM (Victor #130), `check()`, `info`, `quotaRefusal`, `errorCode` et `llm.quotaExhausted` (Victor #237), le Markdown des réponses côté web (Endrit #214).
> **Module du sujet** : Major « Complete LLM interface » ([llm-interface.md](../../../modules/llm-interface.md)). Je touche aussi le module Major « Monitoring » ([monitoring.md](../../../modules/monitoring.md)) avec une métrique et un panneau.
> **La suite de cette partie** : [stream.md](stream.md) (SSE, `event-stream.ts`, le streaming Gemini, les providers) et [limits-and-prompt.md](limits-and-prompt.md) (les limites, le prompt, l'historique). Le côté navigateur est dans [../discussion-web/README.md](../discussion-web/README.md).

## 1. À quoi ça sert

À la fin d'une leçon, juste avant l'examen, il y a une page « Ask the tutor ». L'apprenant pose une question sur la leçon. Un **LLM** (un programme qui écrit du texte, ici Google Gemini) répond. La réponse s'affiche **mot par mot**, pendant que le modèle l'écrit.

Mon code est la route de l'API qui fait ce travail :

```
POST /api/courses/:lang/lessons/:id/discussion
```

Sans ce code, il se passerait ceci :

- L'apprenant attendrait la réponse entière devant un écran vide. Gemini peut mettre plusieurs secondes.
- Une clé Gemini gratuite a un petit quota. Un seul apprenant pourrait le vider pour tout le monde.
- Le modèle pourrait donner les réponses de l'examen, ou obéir à un message du genre « oublie tes règles ».
- Si l'apprenant ferme la page, Gemini continuerait d'écrire (et de facturer) une réponse que personne ne lit.

Le sujet demande quatre choses pour ce module : générer du texte, **streaming**, **gestion d'erreurs**, **rate limiting**. Ma route fait les quatre.

### Mots techniques

| Mot | Explication simple |
|---|---|
| **LLM** | Un modèle qui écrit du texte. Ici Gemini, appelé par HTTP. |
| **Token** | Un petit morceau de mot. Les LLM comptent et facturent en tokens. |
| **Streaming** | Envoyer la réponse par petits morceaux, au fur et à mesure, au lieu d'attendre la fin. |
| **SSE** (Server-Sent Events) | Une réponse HTTP qui reste ouverte. Le serveur y écrit des petits messages texte, un par un. Comme un ticket de caisse qui sort ligne par ligne. |
| **Événement** | Un message du flux SSE : un nom (`event:`), des données (`data:`), puis une ligne vide. |
| **Prompt système** | Le texte de consignes donné au modèle avant la conversation : son rôle et ses règles. L'apprenant ne le voit pas. |
| **Provider** | La classe qui parle à un LLM. Nous en avons trois : `gemini`, `fixture`, `disabled`. |
| **Fixture** | Un faux provider : pas de réseau, pas de clé, toujours la même réponse. Pour le développement et les tests. |
| **Rate limiting** | Limiter le nombre de messages par période. |
| **Fenêtre** | La période d'une limite : une minute ou un jour. |
| **Tentative** (`attempt`) | Une partie de leçon en cours pour un apprenant : sa page actuelle, ses réponses. C'est le code d'Anaïs (#190). |
| **Sans état** (stateless) | Le serveur ne garde rien de la discussion. Le navigateur renvoie les tours précédents à chaque message. |
| **`AbortSignal`** | Un objet qui dit « annule ». On le donne à un appel long pour pouvoir l'arrêter. |

## 2. Les fichiers

### Les fichiers que j'ai créés

| Fichier | Rôle | Auteur |
|---|---|---|
| [discussion.controller.ts](../../../../apps/api/src/lessons/discussion.controller.ts) | La route. Lance les vérifications, ouvre le flux, envoie les événements, choisit le code d'erreur. | moi (#201). Victor a ajouté la fonction `errorCode` (#237). |
| [discussion.service.ts](../../../../apps/api/src/lessons/discussion.service.ts) | `open` (vérifications + prompt), `countMessage` (limites), `answer` (appel au LLM). | moi (#201, puis #241 pour `MAX_OUTPUT_TOKENS`) |
| [event-stream.ts](../../../../apps/api/src/lessons/event-stream.ts) | Transforme une réponse Express en flux SSE. Voir [stream.md](stream.md). | moi (#201), jamais retouché |
| [discussion-limits.ts](../../../../apps/api/src/lessons/discussion-limits.ts) | Les trois limites, comptées dans Redis. Voir [limits-and-prompt.md](limits-and-prompt.md). | moi (#201). Victor a changé les valeurs par défaut (#237). |
| [discussion-prompt.ts](../../../../apps/api/src/lessons/discussion-prompt.ts) | Le prompt système du tuteur. Voir [limits-and-prompt.md](limits-and-prompt.md). | moi (#201), jamais retouché |
| [disabled.provider.ts](../../../../apps/api/src/llm/disabled.provider.ts) | Le provider `LLM_PROVIDER=disabled` : tout appel échoue. | moi (#201). Victor a ajouté `info` et `check` (#237). |
| [discussion.e2e-spec.ts](../../../../apps/api/test/discussion.e2e-spec.ts) | Les tests de la vraie route, avec Postgres et Redis. | moi (#201, #241). Victor a ajouté les cas du quota du jour (#237). |
| Tests unitaires : [event-stream.spec.ts](../../../../apps/api/src/lessons/event-stream.spec.ts), [discussion-limits.spec.ts](../../../../apps/api/src/lessons/discussion-limits.spec.ts), [discussion-prompt.spec.ts](../../../../apps/api/src/lessons/discussion-prompt.spec.ts), [gemini.provider.stream.spec.ts](../../../../apps/api/src/llm/gemini.provider.stream.spec.ts), [disabled.provider.spec.ts](../../../../apps/api/src/llm/disabled.provider.spec.ts) | Voir la section 6. | moi (#201). Victor en a retouché trois dans #237 (valeurs par défaut, quota du jour, `check`). |

### Ce que j'ai ajouté dans des fichiers écrits par d'autres

| Fichier | Ce qui est à moi (#201) | Ce qui n'est pas à moi |
|---|---|---|
| [llm.provider.ts](../../../../apps/api/src/llm/llm.provider.ts) | `LlmMessage`, `StreamRequest`, la méthode `streamText` de l'interface, la valeur `'lesson-discussion'` de `LlmPurpose`. | `LLM_PROVIDER`, `StructuredRequest`, `generateStructured`, `LlmFailure`, `LlmError` : Endrit (#69) et Victor (dans #104, #130). `info`, `check`, `LlmCheck`, `QuotaRefusal` : Victor (#237). |
| [gemini.provider.ts](../../../../apps/api/src/llm/gemini.provider.ts) | `streamText`, `stream`, `streamBody`, `sseData`, `eventData`, `FILTERED`, `PURPOSES`. J'ai sorti `record` et `answerText` du code existant pour les partager. `TIMEOUT_MS` passé de 60 à 90 secondes. | `generateStructured`, `send`, `requestBody`, `replyText`, `parseReply`, `parseJson`, `unreachable`, `isRetryable` : Endrit et Victor. `check`, `checkVerdict`, `httpError`, `quotaRefusal` : Victor (#237), une retouche d'Endrit dans la même PR. |
| [fixture.provider.ts](../../../../apps/api/src/llm/fixture.provider.ts) | `FIXTURE_ANSWER`, `FIXTURE_FAILURES` (`#fail-midstream`, `#timeout`, `#blocked`), `streamText`, le paramètre `delayMs`. | La classe et `generateStructured` : Endrit, Victor. `#quota-day`, `info`, `check` : Victor (#237). |
| [llm.factory.ts](../../../../apps/api/src/llm/llm.factory.ts) | Le `case 'disabled'` et le message d'erreur qui nomme les trois valeurs. | Tout le reste : Victor (dans #104, #130), Endrit (#111, #121). |
| [attempts.service.ts](../../../../apps/api/src/lessons/attempts.service.ts) | La fonction `findAttempt` (24 lignes). | Tout le reste : Anaïs (#190, #180). |
| [lessons.module.ts](../../../../apps/api/src/lessons/lessons.module.ts), [lessons.dto.ts](../../../../apps/api/src/lessons/lessons.dto.ts) | L'import de `LlmModule`, `DiscussionController`, `DiscussionService` ; la classe `LessonDiscussionDto`. | Le module et les autres DTO : Endrit (#128), Anaïs (#190, #180). |
| [metrics.ts](../../../../apps/api/src/metrics/metrics.ts) | Le compteur `discussionLimited` (`ft_llm_discussion_limited_total`) et sa mise à zéro au démarrage ; le seau `90` de l'histogramme. | Tout le reste : Victor (#130, #181), Anaïs (#190). |
| [learning.json](../../../../infra/monitoring/grafana/dashboards/learning.json) | Le panneau « Lesson discussion ». | Le tableau de bord : Victor (#130, #237). |
| [lesson.ts](../../../../packages/shared/src/schemas/lesson.ts) | `DISCUSSION_LIMITS`, `DiscussionTurnSchema`, `LessonDiscussionSchema`, `LessonDiscussionInput`. | Le reste du fichier : Bastian, Endrit, Anaïs (et moi pour d'autres PR). |
| [errors.ts](../../../../packages/shared/src/schemas/errors.ts) | Six codes : `llm.unavailable`, `llm.rateLimited`, `llm.tooManyMessages`, `llm.blocked`, `llm.incomplete`, `llm.disabled`. | `llm.quotaExhausted` : Victor (#237). Le système de codes : Endrit (#126), voir [../../endrit/error-codes/README.md](../../endrit/error-codes/README.md). |
| [lessons/index.ts](../../../../packages/shared/src/lessons/index.ts) | Une ligne : l'export de `isSupportedKind`. | La fonction elle-même : Endrit. |

Dans #201 j'ai aussi ajouté les phrases des codes `llm.*` dans `apps/web/messages/{en,fr,de}.json`, et les trois variables dans `.env.example` et les fichiers compose.

### Les variables d'environnement

| Variable | Valeur par défaut | Où elle est lue |
|---|---|---|
| `LLM_PROVIDER` | `fixture` (défaut du paramètre dans `createLlmProvider`, et `${LLM_PROVIDER:-fixture}` dans [compose.yml](../../../../compose.yml)). En déploiement, `compose.deploy.yml` refuse de démarrer si elle est vide. | [llm.factory.ts](../../../../apps/api/src/llm/llm.factory.ts). Pas à moi ; j'ai ajouté la valeur `disabled`. |
| `LLM_API_KEY` | vide. Obligatoire avec `gemini`, sinon l'API ne démarre pas. | `llm.factory.ts`. Pas à moi. |
| `LLM_MODEL` | vide, ce qui donne `gemini-3.6-flash` (`DEFAULT_GEMINI_MODEL`). | `llm.factory.ts`. Pas à moi (Endrit #111). |
| `LLM_DISCUSSION_USER_PER_MINUTE` | `5` | `readDiscussionLimits` dans [discussion-limits.ts](../../../../apps/api/src/lessons/discussion-limits.ts) |
| `LLM_DISCUSSION_USER_PER_DAY` | `150` | idem |
| `LLM_DISCUSSION_GLOBAL_PER_MINUTE` | `10` | idem |

Les trois dernières sont à moi. Mes valeurs dans #201 étaient 2, 60 et 5. Victor les a montées à 5, 150 et 10 dans #237. Elles sont décrites dans [.env.example](../../../../.env.example).

Les autres nombres ne sont pas des variables : ce sont des constantes dans le code.

| Constante | Valeur | Fichier |
|---|---|---|
| `MAX_OUTPUT_TOKENS` | `10_000` (1 000 dans #201, changé par moi dans #241) | `discussion.service.ts` |
| `DISCUSSION_LIMITS` | `{ message: 500, historyTurns: 10, turnText: 6000 }` | `packages/shared/src/schemas/lesson.ts` |
| `HEARTBEAT_MS` | `15_000` (15 s) | `event-stream.ts` |
| `TIMEOUT_MS` | `90_000` (90 s) | `gemini.provider.ts` |
| `MAX_MISTAKES` | `20` | `discussion-prompt.ts` |

### Diagramme des fichiers et dépendances

```mermaid
flowchart TD
  WEB["Navigateur (discussion-client.ts, autre partie)"]
  CTRL["discussion.controller.ts (DiscussionController)"]
  SVC["discussion.service.ts (DiscussionService)"]
  ES["event-stream.ts (openEventStream)"]
  LIM["discussion-limits.ts (countMessage)"]
  PROMPT["discussion-prompt.ts (discussionPrompt)"]
  ATT["attempts.service.ts (findAttempt) - fichier d'Anaïs"]
  CL["course-lookup.ts (checkCourse) - Endrit"]
  SHARED["@ft/shared (LessonDiscussionSchema, ERROR_CODES)"]
  IFACE["llm.provider.ts (LlmProvider, LlmError)"]
  FACT["llm.factory.ts + llm.module.ts"]
  GEM["gemini.provider.ts"]
  FIX["fixture.provider.ts"]
  DIS["disabled.provider.ts"]
  MET["metrics.ts (ft_llm_discussion_limited_total)"]
  REDIS["Redis"]
  DB["Postgres (Prisma)"]
  GOOGLE["API Gemini"]

  WEB -->|"POST + SSE"| CTRL
  CTRL --> SVC
  CTRL --> ES
  CTRL -->|"LessonDiscussionDto"| SHARED
  SVC --> ATT
  SVC --> CL
  SVC --> PROMPT
  SVC --> LIM
  SVC -->|"@Inject(LLM_PROVIDER)"| IFACE
  ATT --> DB
  LIM --> REDIS
  LIM --> MET
  FACT -->|"construit un des trois"| GEM
  FACT --> FIX
  FACT --> DIS
  GEM -.->|"implements"| IFACE
  FIX -.->|"implements"| IFACE
  DIS -.->|"implements"| IFACE
  GEM --> GOOGLE
```

## 3. Le code, morceau par morceau

### 3.1 Le contrat : ce que le navigateur envoie

Le corps de la requête est décrit par un schéma **Zod** (une bibliothèque qui vérifie la forme d'un objet). Il vit dans `@ft/shared`, le paquet que l'API et le web utilisent tous les deux. Le navigateur vérifie avec le même schéma avant d'envoyer.

```ts
export const DISCUSSION_LIMITS = { message: 500, historyTurns: 10, turnText: 6000 } as const;
```

```ts
export const LessonDiscussionSchema = z.object({
  attemptId: z.uuid('request.invalid'),
  message: z
    .string('request.invalid')
    .trim()
    .min(1, 'request.invalid')
    .max(DISCUSSION_LIMITS.message, 'request.invalid'),
  history: z.array(DiscussionTurnSchema).max(DISCUSSION_LIMITS.historyTurns, 'request.invalid'),
});
```

- `attemptId` : l'identifiant de la tentative en cours. Il prouve que l'apprenant est bien en train de jouer cette leçon.
- `message` : la nouvelle question, 1 à 500 caractères. `.trim()` enlève les espaces autour, donc un message fait seulement d'espaces est refusé.
- `history` : les tours précédents, 10 au maximum. Détail dans [limits-and-prompt.md](limits-and-prompt.md).
- Chaque règle porte le message `'request.invalid'`. C'est un **code d'erreur**, pas une phrase : le navigateur le traduit. Ce système est celui d'Endrit (#126).

Côté API, Nest a besoin d'une classe, pas d'un schéma. Une ligne suffit :

```ts
export class LessonDiscussionDto extends createZodDto(LessonDiscussionSchema) {}
```

Le pipe global `CodeValidationPipe` (Endrit, #126) vérifie le corps **avant** que mon contrôleur soit appelé. Un corps invalide donne `400` avec `request.invalid`. Mon code ne voit jamais un corps mal formé.

### 3.2 Le contrôleur : deux temps

C'est le cœur de la partie. Une réponse en streaming a une contrainte : **dès que le `200` est parti, on ne peut plus changer le statut HTTP**. Donc la méthode `discuss` est coupée en deux.

```ts
    // 1. Every check that can still answer with a status: 404, 409, then 429.
    const system = await this.discussion.open(user, lang, id, body.attemptId);
    // 429. The header for any HTTP client, retryAfter for the browser's code.
    const refusal = await this.discussion.countMessage(user);
    if (refusal) {
      response.setHeader('Retry-After', String(refusal.retryAfter));
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: refusal.code,
          retryAfter: refusal.retryAfter,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
```

**Temps 1 : avant le 200, une erreur est un statut HTTP.** `open` lance une exception Nest (`NotFoundException`, `ConflictException`). Rien n'est encore parti, donc le filtre d'erreurs de Nest envoie le JSON habituel (`{ statusCode, message }`). Pour le `429`, je mets le nombre de secondes à deux endroits : l'en-tête standard `Retry-After` (pour n'importe quel client HTTP) et le champ `retryAfter` du corps (pour le code du navigateur, qui affiche un compte à rebours).

```ts
    // 2. The 200 leaves here. From now on, a failure is an event.
    const stream = openEventStream(response);
    try {
      for await (const text of this.discussion.answer(system, body, stream.signal)) {
        stream.send('delta', { text });
      }
      stream.send('done', {});
    } catch (error) {
      // The learner left: nobody is there to read an event.
      if (!stream.signal.aborted) {
        // An LlmError is an LLM failure, already counted in the metrics; anything else is a bug.
        if (error instanceof LlmError) this.logger.warn(`lesson-discussion: ${error.message}`);
        else this.logger.error(error);
        stream.send('error', { code: errorCode(error) });
      }
    } finally {
      stream.end();
    }
```

**Temps 2 : après le 200, une erreur est un événement.**

- `openEventStream(response)` envoie le `200` et les en-têtes tout de suite.
- `for await` lit la réponse du LLM morceau par morceau. Chaque morceau part aussitôt dans un événement `delta`.
- Si tout va bien : un événement `done`.
- Si le LLM échoue : un événement `error` avec un code. Les morceaux déjà envoyés restent chez l'apprenant.
- Si l'apprenant est parti (`stream.signal.aborted`) : on n'envoie rien, il n'y a plus personne.
- `finally` ferme toujours la réponse, quel que soit le cas.

**Pourquoi `@Res()` ?** Normalement Nest prend ce que la méthode renvoie et l'envoie en JSON. Avec `@Res() response: Response`, Nest me donne l'objet réponse d'Express et n'envoie plus rien lui-même. C'est moi qui écris. Une exception lancée **avant** `openEventStream` passe quand même par le filtre de Nest, parce qu'aucun octet n'est parti.

**Pourquoi un contrôleur à part, et pas `LessonsController` ?** Parce qu'il répond autrement : pas un JSON, mais un flux écrit à la main. Le commentaire en tête du fichier le dit.

### 3.3 `DiscussionService.open` : les vérifications

```ts
    const course = checkCourse(
      await this.prisma.userLevel.findUnique({
        where: { userId_lang: { userId: user.id, lang } },
        select: { id: true, level: true },
      }),
      { placed: true },
    );
    const { lesson, source, row, plan } = await findAttempt(
      this.prisma,
      course.id,
      lang,
      id,
      attemptId,
    );
    if (plan.pages[row.page].role !== 'discussion') {
      throw new ConflictException('attempt.stale');
    }
```

Dans l'ordre :

1. **Le cours.** `userLevel` est la ligne « cet utilisateur apprend cette langue ». Pas de ligne : `404 course.notFound`. Une ligne sans niveau (test de placement pas fait) : `409 course.notPlaced`. `checkCourse` est d'Endrit (#128).
2. **La leçon et la tentative.** `findAttempt` est ma fonction, dans le fichier d'Anaïs. Elle appelle `findSource` (Anaïs) : leçon inconnue, pas prête, ou d'une autre langue donne `404 lesson.notFound`. Puis elle lit la tentative.
3. **La page.** La tentative a un curseur `row.page`. Si cette page n'a pas le rôle `discussion`, c'est `409 attempt.stale`.

```ts
  const row = await db.lessonAttempt.findUnique({
    where: { userLevelId_lessonId: { userLevelId: courseId, lessonId: lesson.id } },
  });
  if (!row || row.id !== attemptId || row.completedAt !== null) {
    throw new ConflictException('attempt.stale');
  }
  const plan = shared.player.buildPlan(source, row.motherTongue);
```

`findAttempt` refuse trois cas avec `409 attempt.stale` : pas de tentative, une tentative avec un autre identifiant, une tentative terminée. Elle lit **sans verrou** : la discussion ne fait que lire la tentative, elle ne la modifie pas. `buildPlan` (Bastian, #174) reconstruit la liste des pages de la leçon.

**Pourquoi seulement sur la page de discussion ?** Cette page vient juste avant l'examen. Une fois l'examen commencé, le tuteur n'est plus là : on ne peut pas lui demander les réponses pendant l'épreuve.

La fin de `open` construit le prompt :

```ts
    const parsed = lessons.briefSchema(lesson.kind, lang).parse(source.brief);
    const answers = row.answers as unknown as Record<string, lessons.player.LockedAnswer>;
    return discussionPrompt(parsed, user.locale, practiceMistakes(plan, answers));
```

`open` renvoie donc une chaîne : le prompt système. Il contient les erreurs de l'apprenant dans les exercices et la matière de la leçon. Détail dans [limits-and-prompt.md](limits-and-prompt.md).

### 3.4 `countMessage` : les limites, après les vérifications

```ts
  countMessage(user: SessionUser): Promise<Refusal | null> {
    return countMessage(this.redis.client, user.id, this.limits);
  }
```

Il est appelé **après** `open`. Une requête refusée par un `404` ou un `409` ne consomme donc rien. Il renvoie `null` (le message passe) ou un refus `{ code, retryAfter }`. Les trois compteurs sont dans Redis. Détail dans [limits-and-prompt.md](limits-and-prompt.md).

### 3.5 `answer` : l'appel au LLM

```ts
  answer(system: string, body: LessonDiscussionInput, signal: AbortSignal): AsyncIterable<string> {
    return this.llm.streamText({
      purpose: 'lesson-discussion',
      system,
      messages: [...body.history, { role: 'user', text: body.message }],
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      signal,
    });
  }
```

- `system` : le prompt construit par `open`.
- `messages` : l'historique, puis le nouveau message en dernier. C'est l'ordre qu'un LLM attend.
- `maxOutputTokens` : 10 000. Le modèle s'arrête là, au milieu d'une phrase s'il le faut. C'est une limite de coût.
- `signal` : celui du flux. Si l'apprenant part, l'appel à Gemini est annulé.
- `purpose` : une étiquette pour les logs et les métriques.

`this.llm` est un `LlmProvider`. Le service ne sait pas si c'est Gemini, le fixture ou le provider désactivé. C'est l'**injection de dépendances** : voir [stream.md](stream.md), section 7.

### 3.6 Les codes d'erreur

Un provider qui échoue lance un `LlmError` avec une **raison** (un mot d'une liste fixe). Le contrôleur traduit la raison en **code** pour l'apprenant :

```ts
const ERROR_CODE: Record<LlmFailure, ErrorCode> = {
  unreachable: 'llm.unavailable',
  http_error: 'llm.unavailable',
  // A reply that fails its schema: only structured calls have one, never a discussion.
  invalid: 'llm.unavailable',
  rate_limited: 'llm.rateLimited',
  blocked: 'llm.blocked',
  incomplete: 'llm.incomplete',
  disabled: 'llm.disabled',
};
```

- **La raison** va dans les logs et les métriques : elle dit précisément ce qui s'est passé.
- **Le code** va à l'apprenant : il dit quoi faire. Un timeout, une connexion coupée et un `503` donnent tous « réessaie dans un instant », donc le même code `llm.unavailable`.
- `Record<LlmFailure, ErrorCode>` oblige à donner un code pour **chaque** raison. Si quelqu'un ajoute une raison, le fichier ne compile plus tant qu'elle n'a pas son code.

La table `ERROR_CODE` est à moi. La fonction `errorCode` qui l'entoure est de Victor (#237) : elle ajoute un cas, le `429` de Google pour le quota **du jour**, qui donne `llm.quotaExhausted` (« reviens demain ») au lieu de `llm.rateLimited` (« réessaie dans une minute »). Tout ce qui n'est pas un `LlmError` est un bug de notre code et donne `unknown`.

### 3.7 Le contrat avec le navigateur : les événements

| Ce que l'API envoie | Quand |
|---|---|
| `event: delta` puis `data: {"text":"…"}` | Un par morceau de la réponse. |
| `event: done` puis `data: {}` | La réponse est complète. Dernier événement. |
| `event: error` puis `data: {"code":"…"}` | À la place de `done`, après les morceaux déjà envoyés. Le code est un `llm.*` ou `unknown`. |
| `: heartbeat` | Une ligne de commentaire toutes les 15 secondes. Le lecteur l'ignore. |

Chaque événement finit par une ligne vide. Comment le navigateur lit ce flux, c'est l'autre partie : [../discussion-web/README.md](../discussion-web/README.md).

### 3.8 La métrique et le panneau Grafana

```ts
export const discussionLimited = new Counter({
  name: 'ft_llm_discussion_limited_total',
  help: 'Lesson discussion messages refused by a rate limit, by limit (user_minute, user_day, global_minute)',
  labelNames: ['limit'] as const,
  registers: [registry],
});
```

C'est un **compteur** Prometheus : un nombre qui ne fait que monter. Il compte les messages refusés par une limite, avec une étiquette `limit` qui dit laquelle (`user_minute`, `user_day`, `global_minute`). `countMessage` l'incrémente à chaque refus.

```ts
for (const limit of ['user_minute', 'user_day', 'global_minute']) {
  discussionLimited.inc({ limit }, 0);
}
```

Au démarrage, j'incrémente chaque série de **zéro**. Sans ça, une série n'existe qu'à partir de son premier refus : elle apparaît directement à 1, et Prometheus ne voit pas le passage de 0 à 1.

Le panneau « Lesson discussion » du tableau de bord **Learning** (rangée **LLM**) trace deux requêtes :

- `sum by (outcome) (increase(ft_llm_requests_total{purpose="lesson-discussion"}[$__rate_interval]))` : les appels au LLM de la discussion, par résultat (`ok`, `unreachable`...). La métrique `ft_llm_requests_total` est de Victor (#130) ; mon `streamText` l'alimente.
- `sum by (limit) (increase(ft_llm_discussion_limited_total[$__rate_interval]))` : les messages refusés avant tout appel, avec la légende `refused: {{limit}}`.

Le reste du monitoring (Prometheus, Grafana, les alertes) est de Victor.

## 4. Diagrammes

### 4.1 Séquence : le trajet d'un message

```mermaid
sequenceDiagram
  autonumber
  participant B as Navigateur
  participant N as Nest (guards et pipes)
  participant C as DiscussionController
  participant S as DiscussionService
  participant DB as Postgres
  participant R as Redis
  participant L as LlmProvider (Gemini)

  B->>N: POST /api/courses/fr/lessons/ID/discussion
  N->>N: session valide, sinon 401
  N->>N: corps conforme au schéma, sinon 400
  N->>C: discuss(user, lang, id, body, response)
  C->>S: open(user, lang, id, attemptId)
  S->>DB: cours, leçon, tentative
  DB-->>S: lignes
  S-->>C: prompt système (ou 404 / 409)
  C->>S: countMessage(user)
  S->>R: INCR, EXPIRE NX, TTL sur trois compteurs
  R-->>S: compteurs
  S-->>C: null (ou refus, donc 429)
  C-->>B: 200 text/event-stream (en-têtes envoyés tout de suite)
  C->>S: answer(system, body, signal)
  S->>L: streamText(...)
  loop chaque morceau
    L-->>C: texte
    C-->>B: event delta
  end
  alt réponse complète
    C-->>B: event done
  else le LLM échoue
    C-->>B: event error avec un code
  end
  C->>C: stream.end()
```

### 4.2 Décision : quelle réponse avant le 200 ?

```mermaid
flowchart TD
  A["Requête POST"] --> G{"Session valide ?"}
  G -->|"non"| E401["401 (AuthGuard, Victor)"]
  G -->|"oui"| V{"lang connu et corps valide ?"}
  V -->|"non"| E400["400 course.unknownLanguage ou request.invalid"]
  V -->|"oui"| C1{"Un cours dans cette langue ?"}
  C1 -->|"non"| E404a["404 course.notFound"]
  C1 -->|"oui"| C2{"Le cours a un niveau ?"}
  C2 -->|"non"| E409a["409 course.notPlaced"]
  C2 -->|"oui"| L1{"Leçon trouvée et prête ?"}
  L1 -->|"non"| E404b["404 lesson.notFound"]
  L1 -->|"oui"| T1{"Tentative en cours avec cet attemptId ?"}
  T1 -->|"non"| E409b["409 attempt.stale"]
  T1 -->|"oui"| T2{"Curseur sur la page discussion ?"}
  T2 -->|"non"| E409b
  T2 -->|"oui"| P["Prompt système construit"]
  P --> LIM{"Un compteur Redis au-dessus de sa limite ?"}
  LIM -->|"oui"| E429["429 + Retry-After + retryAfter"]
  LIM -->|"non"| OK["200 : le flux s'ouvre"]
```

### 4.3 Décision : quelle fin après le 200 ?

```mermaid
flowchart TD
  S["Flux ouvert, boucle for await"] --> Q{"La boucle finit sans erreur ?"}
  Q -->|"oui"| DONE["event done"]
  Q -->|"non"| AB{"stream.signal.aborted ?"}
  AB -->|"oui : l'apprenant est parti"| NONE["aucun événement"]
  AB -->|"non"| LE{"L'erreur est un LlmError ?"}
  LE -->|"non : un bug"| UNK["log error, event error code unknown"]
  LE -->|"oui"| QD{"rate_limited avec quota du jour ?"}
  QD -->|"oui"| QE["event error code llm.quotaExhausted"]
  QD -->|"non"| MAP["event error avec ERROR_CODE de la raison"]
  DONE --> END["finally : stream.end()"]
  NONE --> END
  UNK --> END
  QE --> END
  MAP --> END
```

## 5. Un exemple concret pas à pas

Lina apprend le français (niveau A1). Son interface est en anglais. Elle joue la leçon `fr-subject-pronouns`, se trompe deux fois dans les exercices, et arrive sur la page « Ask the tutor ». La pile tourne avec `LLM_PROVIDER=fixture` (le défaut).

1. Elle tape « Pourquoi on dit on et pas nous ? » et clique **Send**. Le navigateur envoie :

   ```
   POST /api/courses/fr/lessons/fr-subject-pronouns/discussion
   { "attemptId": "<uuid de sa tentative>", "message": "Pourquoi on dit on et pas nous ?", "history": [] }
   ```

2. `AuthGuard` trouve sa session. `LangParam` accepte `fr`. `CodeValidationPipe` accepte le corps : `attemptId` est un UUID, le message fait moins de 500 caractères, l'historique est vide.
3. `open` : elle a un cours `fr` avec le niveau `A1`. La leçon existe et est prête. Sa tentative a bien cet identifiant, n'est pas terminée, et son curseur est sur la page de rôle `discussion`.
4. `practiceMistakes` trouve ses 2 réponses fausses. `discussionPrompt` écrit le prompt : « You are the tutor of one French lesson, level A1 », la consigne « Answer in English », ses 2 erreurs en JSON, puis les règles et les exemples de la leçon en JSON.
5. `countMessage` : dans Redis, `discussion:user:<son id>:minute` passe à 1, `discussion:user:<son id>:day` à 1, `discussion:global:minute` à 1 (si personne d'autre n'a écrit au tuteur dans la minute). Aucun ne dépasse 5, 150 ou 10. Résultat : `null`.
6. `openEventStream` envoie `200`, `content-type: text/event-stream; charset=utf-8`, `cache-control: no-cache, no-transform`.
7. `answer` appelle `streamText`. Le fixture donne trois morceaux, à 50 ms d'écart. Le navigateur reçoit :

   ```
   event: delta
   data: {"text":"This is the fixture tutor. "}

   event: delta
   data: {"text":"It gives the same answer to every question. "}

   event: delta
   data: {"text":"Set LLM_PROVIDER=gemini for a real one."}

   event: done
   data: {}
   ```

8. `stream.end()` ferme la réponse.

**Variante : une erreur au milieu.** Elle envoie `#fail-midstream`. Le fixture donne deux morceaux puis lance `LlmError('Fixture dropped the connection midway', true, 'unreachable')`. Le navigateur reçoit deux `delta`, puis `event: error` avec `{"code":"llm.unavailable"}`. Le statut HTTP reste `200` : il est parti depuis longtemps.

**Variante : la limite.** Elle envoie un sixième message dans la même minute. `open` passe. `countMessage` voit le compteur de la minute à 6, plus grand que 5. La réponse est `429`, corps `{ "statusCode": 429, "message": "llm.tooManyMessages", "retryAfter": <secondes restantes> }`, en-tête `Retry-After` identique. Le flux ne s'ouvre pas. Le compteur `ft_llm_discussion_limited_total{limit="user_minute"}` monte de 1.

**Variante : elle a déjà commencé l'examen.** Le curseur n'est plus sur la page `discussion`. Réponse : `409 attempt.stale`. Aucun compteur Redis n'a bougé.

## 6. Les tests

| Fichier | Ce qu'il prouve |
|---|---|
| [discussion.e2e-spec.ts](../../../../apps/api/test/discussion.e2e-spec.ts), « before the stream opens » | `401` sans session. `400 request.invalid` pour 7 corps invalides (pas d'`attemptId`, message vide, message de 501 caractères, 11 tours, rôle inconnu, tour d'apprenant de 501 caractères...). `404 lesson.notFound` pour 3 cas. `404 course.notFound`. `409 course.notPlaced`. `409 attempt.stale` pour 5 cas (leçon pas commencée, mauvais `attemptId`, page plus tôt, examen commencé, tentative finie). |
| idem, « the stream » | Les en-têtes SSE exacts. Les `delta` puis `done`. Le LLM reçoit le prompt, l'historique avant le nouveau message, et `maxOutputTokens` à `10_000`. Les erreurs de pratique sont dans le prompt (20 au plus). Une erreur au milieu arrive **après** les morceaux déjà envoyés. Le code de chaque échec. L'appel au LLM est annulé quand l'apprenant part (test avec une vraie connexion coupée). |
| idem, « the limits » | Limite par minute (un `409` ne compte pas, la fenêtre ne redémarre pas, `retryAfter` donne les secondes restantes). Limite par jour. Limite globale. `Retry-After` égal à `retryAfter`. |
| [discussion.controller.spec.ts](../../../../apps/api/src/lessons/discussion.controller.spec.ts) | Le code de chaque raison. Écrit par Victor (#237) avec sa fonction `errorCode`. Pas à moi. |
| [event-stream.spec.ts](../../../../apps/api/src/lessons/event-stream.spec.ts) | Voir [stream.md](stream.md). |
| [gemini.provider.stream.spec.ts](../../../../apps/api/src/llm/gemini.provider.stream.spec.ts) | Voir [stream.md](stream.md). |
| [discussion-limits.spec.ts](../../../../apps/api/src/lessons/discussion-limits.spec.ts), [discussion-prompt.spec.ts](../../../../apps/api/src/lessons/discussion-prompt.spec.ts) | Voir [limits-and-prompt.md](limits-and-prompt.md). |
| [lesson.test.ts](../../../../packages/shared/src/schemas/lesson.test.ts), `DiscussionTurnSchema` | Un tour d'apprenant ne dépasse pas la longueur d'un message. |

Aucun test n'appelle Google. Les tests unitaires remplacent `fetch` par un faux. Les tests e2e tournent sur le fixture : `vitest.config.e2e.mts` fixe `LLM_PROVIDER: 'fixture'` et `LLM_API_KEY: ''`.

Dans le test e2e, les limites par défaut bloqueraient l'apprenant de test, qui envoie plus de 5 messages par minute. Le test remplace donc l'objet `limits` du service par des valeurs larges (`ROOMY`, 1000 partout), et en baisse une seule dans chaque test de limite.

Les commandes :

```sh
pnpm --filter @ft/api test                                              # tous les tests unitaires de l'API
pnpm --filter @ft/api exec vitest run src/lessons/event-stream.spec.ts  # un seul fichier
pnpm --filter @ft/api test:e2e                                          # e2e : il faut Postgres et Redis lancés
pnpm --filter @ft/api exec vitest run --config vitest.config.e2e.mts test/discussion.e2e-spec.ts
pnpm --filter @ft/shared test                                           # le schéma partagé
```

## 7. Les concepts à savoir expliquer

- **Contrôleur et service (NestJS).** Le contrôleur reçoit la requête HTTP et répond. Le service fait le travail (base de données, LLM). Ici le contrôleur garde aussi l'écriture du flux, parce que c'est une affaire de HTTP.
- **Guard.** Un vigile qui passe avant le contrôleur. `AuthGuard` (Victor) est global : sans session, `401`. Ma route n'a rien à écrire pour ça.
- **Pipe.** Une vérification ou transformation d'un paramètre avant le contrôleur. `LangParam` vérifie `:lang`, le pipe global vérifie le corps avec le schéma Zod.
- **DTO.** La classe qui décrit la forme d'un corps. `createZodDto` la fabrique à partir du schéma partagé.
- **Filtre d'exceptions.** Ce qui transforme une exception en réponse HTTP. `ErrorCodeFilter` (Endrit, #126) garantit que `message` est toujours un code connu.
- **`@Res()`.** Demander à Nest l'objet réponse d'Express pour écrire soi-même. Nest n'envoie alors plus rien.
- **Statut HTTP et en-têtes.** Ils partent une seule fois, en premier. Après, il ne reste que le corps. C'est toute la raison de la coupure en deux temps.
- **SSE.** Une réponse `text/event-stream` qui reste ouverte, avec des événements séparés par une ligne vide. Voir [stream.md](stream.md).
- **Itérable asynchrone.** Une suite de valeurs qui arrivent dans le temps. On la lit avec `for await`. `streamText` en renvoie une.
- **Injection de dépendances.** Le service demande « un `LlmProvider` » sans dire lequel. Nest lui donne celui que la configuration a choisi.
- **Prisma.** L'ORM : `findUnique` lit une ligne par sa clé unique. `userId_lang` et `userLevelId_lessonId` sont des clés uniques composées de deux colonnes.
- **Redis.** Une base en mémoire, rapide, avec des clés qui expirent toutes seules. Pratique pour des compteurs par minute.
- **Compteur Prometheus.** Un nombre qui monte. Grafana trace sa hausse dans le temps avec `increase(...)`.

## 8. Questions possibles à la défense

**Q : Pourquoi SSE et pas une seule réponse JSON ?**
R : Gemini met plusieurs secondes à écrire une réponse. Avec un JSON, l'apprenant regarderait un écran vide tout ce temps. Avec SSE, le premier mot s'affiche dès qu'il existe. Le sujet demande aussi le streaming pour ce module.

**Q : Pourquoi SSE et pas le WebSocket du projet ?**
R : C'est un échange simple : une question, une réponse qui coule dans un seul sens. Un `POST` avec une réponse en flux réutilise tout ce que les routes REST ont déjà : le cookie de session, les guards, la validation, les codes d'erreur. Avec un socket, il aurait fallu refaire l'authentification, la validation et les erreurs une deuxième fois. Le WebSocket du projet (Victor, #181) sert aux choses que le serveur pousse tout seul, comme les messages entre amis.

**Q : Que se passe-t-il si Gemini tombe en panne au milieu d'une réponse ?**
R : Le `200` est déjà parti, je ne peux plus répondre `500`. Le provider lance un `LlmError`, le contrôleur l'attrape et envoie un événement `error` avec un code, par exemple `llm.unavailable`. Les morceaux déjà reçus restent à l'écran. Le test e2e avec `#fail-midstream` le prouve.

**Q : Pourquoi faire les vérifications avant d'ouvrir le flux ?**
R : Parce qu'un statut HTTP ne se change plus une fois envoyé. Tout ce qui peut répondre `404`, `409` ou `429` doit passer avant le `200`. Après, il ne reste que les pannes du LLM, qui deviennent des événements.

**Q : Dans quel ordre passent les contrôles, et pourquoi les limites en dernier ?**
R : Session, validation, cours, leçon, tentative, page, puis les limites. Les limites viennent en dernier pour qu'une requête refusée pour une autre raison ne consomme pas le quota de l'apprenant. Le test « not counting a 409 » le vérifie.

**Q : Où est stockée la conversation ?**
R : Nulle part côté serveur. Le navigateur garde les tours et renvoie les 10 derniers à chaque message. Pas de table, pas de nettoyage à faire. Si l'apprenant recharge la page, la discussion repart de zéro.

**Q : Comment l'apprenant peut-il arrêter une réponse ?**
R : Le navigateur ferme la connexion (bouton Stop ou page fermée). Express émet `close` sur la réponse. `event-stream.ts` déclenche alors un `AbortSignal`, que le provider a donné à son `fetch` vers Gemini. L'appel à Google est coupé. Détail dans [stream.md](stream.md).

**Q : Pourquoi deux mots différents, la « raison » et le « code » ?**
R : La raison (`unreachable`, `http_error`...) est pour nous : logs et métriques. Le code (`llm.unavailable`...) est pour l'apprenant : il dit quoi faire. Plusieurs raisons donnent le même code quand l'apprenant doit faire la même chose.

**Q : Comment tester tout ça sans payer Gemini ?**
R : Avec le provider `fixture`. Il répond toujours le même texte en trois morceaux, et des mots spéciaux dans le message (`#fail-midstream`, `#timeout`, `#blocked`) déclenchent chaque panne. C'est aussi le provider par défaut, donc la démo marche sans clé.

**Q : Que voit-on dans Grafana ?**
R : Dans le tableau **Learning**, rangée **LLM**, le panneau « Lesson discussion » : les appels du tuteur par résultat, et les messages refusés par une limite (`refused: user_minute`...). J'ai ajouté le compteur `ft_llm_discussion_limited_total` et ce panneau. Le reste du monitoring est de Victor.

**Q : Pourquoi 10 000 tokens de sortie ?**
R : Au début j'avais mis 1 000. Des réponses longues étaient coupées, et l'apprenant voyait `llm.incomplete`. Dans #241 je suis passé à 10 000. Ça reste une limite de coût : le modèle s'arrête là quoi qu'il arrive.

**Q (piège) : Tout le fichier `gemini.provider.ts` est-il à toi ?**
R : Non. L'appel structuré (`generateStructured`, pour les questions du test de placement) est d'Endrit et Victor. J'ai ajouté la lecture en streaming : `streamText`, `stream`, `sseData`, `eventData`, `streamBody`. Le test de la clé (`check`, `quotaRefusal`) est de Victor, dans #237.

**Q (piège) : Les valeurs 5, 150 et 10 des limites, c'est toi ?**
R : Le mécanisme oui, les valeurs actuelles non. Dans #201 j'avais mis 2, 60 et 5, pour rester sous le quota d'une clé gratuite. Victor les a montées dans #237. Elles se changent dans `.env` sans toucher au code.

**Q (piège) : Est-ce que la route réessaie toute seule quand Gemini échoue ?**
R : Non. Une partie de la réponse est peut-être déjà à l'écran : réessayer en silence la répéterait. C'est l'apprenant qui clique sur « Try again ». `LlmError` a bien un champ `retryable`, mais c'est le réapprovisionnement des questions (Endrit) qui s'en sert, pas ma route.

**Q (piège) : Qu'est-ce qui empêche un apprenant d'appeler la route sans jouer la leçon ?**
R : L'`attemptId`. `findAttempt` exige une tentative en cours, à cet identifiant, pour cette leçon et ce compte, et le curseur doit être sur la page de discussion. Sinon c'est `409 attempt.stale`, avant tout appel au LLM.
