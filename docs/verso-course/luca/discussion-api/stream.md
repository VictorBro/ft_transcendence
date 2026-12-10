# Le flux : SSE, `event-stream.ts`, Gemini en streaming, les providers

> Suite de [README.md](README.md). **PR #201**, tout de moi sauf mention contraire.
> **Fichiers** : [event-stream.ts](../../../../apps/api/src/lessons/event-stream.ts) (à moi, jamais retouché), [llm.provider.ts](../../../../apps/api/src/llm/llm.provider.ts), [gemini.provider.ts](../../../../apps/api/src/llm/gemini.provider.ts), [fixture.provider.ts](../../../../apps/api/src/llm/fixture.provider.ts), [disabled.provider.ts](../../../../apps/api/src/llm/disabled.provider.ts), [llm.factory.ts](../../../../apps/api/src/llm/llm.factory.ts), [llm.module.ts](../../../../apps/api/src/llm/llm.module.ts).
> **Pas à moi** : la couche LLM d'origine. Endrit l'a créée (#69 : l'interface, le fixture, le provider Gemini pour les questions, le module). Victor l'a retravaillée dans #104 (le fichier `llm.provider.ts`, la factory `createLlmProvider`, `LlmError.retryable`) et a ajouté les métriques (#130). Endrit l'explique dans [../../endrit/llm-question-generation/providers.md](../../endrit/llm-question-generation/providers.md). Moi, j'y ai ajouté **le streaming de texte** et **le provider désactivé**.
> **Module** : Major « Complete LLM interface » ([llm-interface.md](../../../modules/llm-interface.md)), ligne « Handle streaming responses properly ».

## 1. Pourquoi SSE

Il y avait trois façons de renvoyer la réponse du tuteur.

| Solution | Ce que ça donne | Pourquoi pas (ou pourquoi oui) |
|---|---|---|
| Une seule réponse JSON | L'API attend la réponse entière de Gemini, puis l'envoie. | L'apprenant regarde un écran vide pendant plusieurs secondes. Et le sujet demande du streaming. |
| Le WebSocket du projet | Un canal ouvert dans les deux sens. | Il faudrait refaire à part l'authentification, la validation du message et les erreurs. Pour un échange « une question, une réponse », c'est trop. |
| **SSE** | Un `POST` normal, dont la réponse reste ouverte. | Réutilise le cookie de session, les guards, le pipe de validation et les codes d'erreur des routes REST. Fermer la réponse suffit pour annuler. |

Une précision qu'un correcteur peut demander : le navigateur a un objet tout fait pour SSE, `EventSource`. Nous ne l'utilisons pas, parce qu'il n'envoie que des `GET` sans corps, et notre route est un `POST` avec un corps JSON. Le navigateur lit donc le flux avec `fetch`. C'est expliqué dans [../discussion-web/README.md](../discussion-web/README.md).

### Mots techniques

| Mot | Explication simple |
|---|---|
| **En-tête** (header) | Une ligne « nom: valeur » envoyée avant le corps d'une réponse HTTP. |
| **Proxy** | Un serveur intermédiaire entre le navigateur et l'API. Chez nous : Caddy. |
| **Heartbeat** | Un petit message vide envoyé régulièrement pour montrer que la connexion vit encore. |
| **Paquet** | Un bloc d'octets tel que le réseau le livre. Sa taille ne dépend pas de notre code. |
| **Tampon** (buffer) | Une variable où on garde du texte en attendant d'en avoir assez. |
| **Générateur asynchrone** | Une fonction `async *` qui donne ses valeurs une par une avec `yield`, en attendant entre deux. |
| **`AbortController`** | L'objet qui a le bouton « annuler ». Son `signal` est donné aux appels à arrêter. |
| **Symbol** | Une valeur JavaScript unique. Sert ici de nom pour demander le provider à Nest. |

## 2. Le format SSE en trois règles

Un flux SSE est du texte. Il suffit de trois règles pour le lire :

1. Un **événement** est une suite de lignes, terminée par **une ligne vide**.
2. Une ligne `event: nom` donne le nom. Une ligne `data: ...` donne les données.
3. Une ligne qui commence par `:` est un **commentaire**. Le lecteur l'ignore.

Voici exactement ce que mon code écrit pour un morceau de réponse :

```
event: delta
data: {"text":"Bonjour "}

```

## 3. `event-stream.ts`, ligne par ligne

Tout le fichier tient dans une fonction : `openEventStream(response)`. Elle prend la réponse Express et renvoie un petit objet avec trois choses : `signal`, `send`, `end`.

```ts
export interface EventStream {
  /** Aborted when the browser closes the connection before the end. */
  signal: AbortSignal;
  /** Writes one event: its name, then its data as JSON, then the empty line that ends it. */
  send(event: string, data: object): void;
  /** Stops the heartbeat and closes the response. */
  end(): void;
}
```

Le contrôleur ne touche jamais directement à la réponse Express après ça. Il appelle `send` et `end`.

### 3.1 Le signal et le heartbeat

```ts
  const abort = new AbortController();
  // A comment line (": ...") is ignored by the reader but keeps bytes moving.
  const heartbeat = setInterval(() => response.write(': heartbeat\n\n'), HEARTBEAT_MS);
```

- `abort` est le bouton « annuler » de ce flux. Son `signal` sera donné au provider.
- `heartbeat` : toutes les 15 secondes (`HEARTBEAT_MS = 15_000`), j'écris une ligne de commentaire.

**Pourquoi un heartbeat ?** Un proxy sur le chemin peut fermer une connexion où rien ne passe, en croyant qu'elle est morte. Or Gemini peut mettre longtemps avant son premier mot : un commentaire de `gemini.provider.ts` note 73 à 83 secondes mesurées avec une clé gratuite le 2026-11-18. Pendant cette attente, aucun `delta` ne part. Le commentaire `: heartbeat` fait passer quelques octets, et le lecteur l'ignore (règle 3).

### 3.2 Détecter le départ du client

```ts
  // "close" also fires after a normal end(); writableFinished tells the two apart.
  response.on('close', () => {
    clearInterval(heartbeat);
    if (!response.writableFinished) abort.abort();
  });
```

Node émet l'événement `close` quand la connexion se ferme. Il y a un piège : `close` arrive dans **deux** cas.

- J'ai appelé `end()` moi-même : fin normale. Alors `writableFinished` vaut `true`.
- Le navigateur a coupé avant la fin (Stop, onglet fermé, réseau perdu). Alors `writableFinished` vaut `false`.

Seul le second cas doit déclencher `abort.abort()`. Dans les deux cas j'arrête le heartbeat, sinon le minuteur continuerait d'écrire dans une réponse fermée.

```ts
  // The browser may have left during the checks before this call: its "close"
  // has fired already and will not fire again, so the listener above never runs.
  if (response.destroyed) abort.abort();
```

Un deuxième piège, que j'ai corrigé pendant la PR (commit `69edc3b6`). Avant d'arriver ici, le contrôleur attend la base de données et Redis. Si le navigateur part **pendant** ces attentes, `close` a déjà été émis. Mon écouteur, posé après, ne l'entendra jamais. Je regarde donc `response.destroyed` : si la connexion est déjà détruite, j'annule tout de suite. L'appel au LLM démarre alors avec un signal déjà annulé et s'arrête aussitôt.

### 3.3 Les en-têtes

```ts
  response.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
  });
  // writeHead only prepares the headers; this sends them now, before the first event.
  response.flushHeaders();
```

| En-tête | Pourquoi |
|---|---|
| `content-type: text/event-stream; charset=utf-8` | Dit au lecteur « ceci est du SSE, en UTF-8 ». |
| `cache-control: no-cache` | Un flux ne doit jamais être gardé en cache et rejoué. |
| `cache-control: no-transform` | Demande à chaque proxy de ne pas modifier le corps. Donc de ne pas le **compresser**. |
| (pas de `Content-Length`) | La longueur n'est pas connue d'avance. Node envoie alors le corps par blocs, un par `write`. |

**Pourquoi `no-transform` est important.** Un compresseur attend d'avoir assez d'octets avant d'en sortir. Il retiendrait nos petits événements et les lâcherait par paquets, en retard. L'apprenant verrait la réponse arriver par à-coups au lieu de mot par mot.

**Pourquoi `flushHeaders()`.** `writeHead` prépare seulement les en-têtes. Sans rien d'autre, Node les enverrait avec le premier `write`. Or le premier `delta` peut arriver longtemps après. `flushHeaders()` les envoie **maintenant** : le navigateur sait tout de suite que la requête est acceptée et que le flux est ouvert.

**Conséquence.** Après ces deux lignes, le statut `200` est parti. Plus aucun `4xx` ni `5xx` n'est possible. C'est la raison de la coupure en deux temps du contrôleur ([README.md](README.md), section 3.2).

### 3.4 `send` et `end`

```ts
    send(event, data) {
      response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    },
    end() {
      clearInterval(heartbeat);
      response.end();
    },
```

- `send` écrit le nom, les données, puis `\n\n` (la ligne vide qui termine l'événement).
- **Pourquoi `JSON.stringify` ?** Le texte du tuteur peut contenir des retours à la ligne. Un vrai retour à la ligne dans `data:` casserait le format (règle 1). `JSON.stringify` l'écrit `\n` en deux caractères, donc les données tiennent toujours sur **une** ligne. Les guillemets sont protégés de la même façon.
- `end` arrête le heartbeat et ferme la réponse.

### 3.5 À travers Caddy

Caddy (le reverse proxy, configuré par Victor) compresse toutes les routes : les deux Caddyfiles ont `encode zstd gzip`. Il n'y a **aucune exception** pour notre flux dans ces fichiers. C'est l'en-tête `no-transform` de l'API qui fait le travail. Notre doc d'architecture ([realtime.md](../../../architecture/realtime.md), section 4) dit que Caddy ne compresse pas une réponse `no-transform` et qu'il transmet un flux d'événements au fur et à mesure. Je l'ai vérifié à la main dans #201, à travers Caddy, avec le vrai Gemini : les morceaux arrivent un par un.

## 4. Le contrat `LlmProvider` et ce que j'y ai ajouté

Tout le code de l'application parle à une **interface**, `LlmProvider`. Une interface est une liste de méthodes qu'une classe promet d'avoir. L'interface et sa méthode `generateStructured` (une réponse JSON vérifiée, pour les questions du test de placement) sont d'Endrit et Victor. J'ai ajouté la méthode de streaming :

```ts
  streamText(request: StreamRequest): AsyncIterable<string>;
```

Et la forme de sa requête :

```ts
export interface StreamRequest {
  purpose: LlmPurpose;
  /** The rules and the role of the model, for example "You are a French tutor". */
  system: string;
  /** The conversation so far, oldest first. The last one is the learner's new message. */
  messages: LlmMessage[];
  /** The longest answer we pay for, in tokens. The model stops there, mid-sentence if it must. */
  maxOutputTokens: number;
  // ...
  signal: AbortSignal;
}
```

Trois choix à savoir défendre :

- **`AsyncIterable<string>` comme type de retour.** C'est « une suite de morceaux de texte qui arrivent dans le temps ». L'appelant la lit avec `for await (const text of ...)`. Il ne sait rien de HTTP, de SSE ou de Gemini.
- **`signal` est obligatoire.** Le commentaire du code le dit : un flux que personne ne peut arrêter continue de dépenser des tokens pour personne.
- **Les rôles sont les nôtres** : `'user'` et `'assistant'` dans `LlmMessage`. Gemini appelle le modèle `model`. Chaque provider traduit. Changer de fournisseur ne change donc pas le reste du code.

La règle pour les erreurs est écrite dans l'interface : un échec du LLM sort de la boucle comme un `LlmError`. Il peut arriver avant le premier morceau ou après plusieurs. Une annulation par le `signal` sort comme un `AbortError`, **pas** un `LlmError` : l'appelant l'a demandée, le LLM n'a pas échoué.

### Un générateur asynchrone, en deux phrases

Une fonction `async *` peut faire `yield valeur` : elle donne une valeur à la boucle `for await` de l'appelant, puis se met en pause jusqu'à ce que la boucle demande la suivante. Un `throw` dans la fonction ressort dans la boucle de l'appelant. Les trois providers écrivent `streamText` de cette façon.

## 5. Gemini en streaming

### 5.1 `streamText` : mesurer

```ts
  async *streamText(request: StreamRequest): AsyncIterable<string> {
    const labels = { provider: 'gemini', model: this.options.model, purpose: request.purpose };
    const stop = llmRequestDuration.startTimer(labels);
    try {
      yield* this.stream(request);
      llmRequests.inc({ ...labels, outcome: 'ok' });
    } catch (error) {
      if (error instanceof LlmError) llmRequests.inc({ ...labels, outcome: error.reason });
      throw error;
    } finally {
      stop();
    }
  }
```

Cette méthode ne fait que **mesurer**. Le vrai travail est dans `stream`.

- `yield*` veut dire : « tout ce que `stream` donne, je le donne aussi ».
- L'appel compte comme `ok` seulement quand **toute** la réponse est passée.
- Un `LlmError` est compté avec sa raison (`unreachable`, `blocked`...).
- `finally` arrête le chronomètre dans tous les cas : les échecs sont chronométrés aussi.
- Si l'apprenant part, l'erreur est un `AbortError`, pas un `LlmError` : **aucun** résultat n'est compté, seulement la durée. Ce n'est ni un succès ni un échec de Gemini.

Les métriques `llmRequests` et `llmRequestDuration` sont de Victor (#130). J'ai suivi le même schéma que son `generateStructured`.

### 5.2 `stream` : l'appel

```ts
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(TIMEOUT_MS)]);
    // ...
    const lost = (error: Error): never => {
      if (request.signal.aborted) throw error;
      return unreachable(error);
    };

    const response = await fetch(`${API}/${model}:streamGenerateContent?alt=sse`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(streamBody(request)),
      signal,
    }).catch(lost);
```

- **L'adresse** : `streamGenerateContent?alt=sse`. Avec `alt=sse`, Google garde sa réponse ouverte et écrit lui aussi en SSE. Il y a donc **deux** flux SSE dans l'histoire : Gemini vers l'API, puis l'API vers le navigateur.
- **La clé** va dans l'en-tête `x-goog-api-key`, jamais dans l'URL. Une URL finit dans des journaux ; un en-tête non.
- **Deux raisons d'annuler**, réunies par `AbortSignal.any` : l'apprenant est parti (`request.signal`), ou la réponse entière a pris plus de 90 secondes (`TIMEOUT_MS`). J'ai monté ce délai de 60 à 90 secondes dans #201.
- **`lost`** décide ce que devient une lecture ratée. Si l'apprenant est parti, l'erreur reste telle quelle (un `AbortError`). Sinon c'est une panne de réseau ou le timeout : `unreachable` (une fonction d'Endrit et Victor) la transforme en `LlmError` de raison `unreachable`.

Si Google répond avec un statut d'erreur, il n'y a pas d'événements : le corps est lu en entier et devient un `LlmError` (`httpError`, que Victor a factorisé dans #237 pour lire aussi le quota d'un `429`).

Le corps de la requête :

```ts
function streamBody({ system, messages, maxOutputTokens }: StreamRequest) {
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents: messages.map(({ role, text }) => ({
      role: role === 'assistant' ? 'model' : 'user',
      parts: [{ text }],
    })),
    generationConfig: { maxOutputTokens, thinkingConfig: { thinkingBudget: 0 } },
  };
}
```

- `systemInstruction` : le prompt système, à part de la conversation.
- `contents` : la conversation, avec `assistant` renommé en `model`.
- `thinkingBudget: 0` : pas de « réflexion » avant la réponse. La réflexion est facturée comme de la sortie et compte dans `maxOutputTokens`. Le commentaire du code note 250 à 660 tokens de réflexion mesurés avant des réponses de 66 à 120 tokens.

### 5.3 `sseData` : un paquet n'est pas un événement

C'est le point le plus technique, et celui qu'un correcteur aime creuser.

**Le problème.** Le corps de la réponse de Google arrive en **paquets** réseau. Le réseau coupe où il veut. Un paquet peut contenir un événement et demi. L'autre moitié arrive dans le paquet suivant. Un paquet peut même couper **au milieu d'un caractère** : « é » fait deux octets en UTF-8.

Si je lisais « un paquet = un événement », je ferais `JSON.parse` sur un demi-JSON, et ça planterait au hasard.

**La solution.** Je garde le texte reçu dans un tampon. Seuls les événements **complets** en sortent.

```ts
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read().catch(lost);
      if (done) return;
      buffer = (buffer + value).replace(/\r\n/g, '\n');
      let end = buffer.indexOf('\n\n');
      while (end !== -1) {
        const data = eventData(buffer.slice(0, end));
        buffer = buffer.slice(end + 2);
        if (data !== undefined) yield data;
        end = buffer.indexOf('\n\n');
      }
    }
  } finally {
    // cancel() rejects on a body that already failed; there is nothing left to close then.
    await reader.cancel().catch(() => undefined);
  }
```

Ligne par ligne :

1. `TextDecoderStream` transforme les octets en texte. Il garde un caractère coupé entre deux paquets jusqu'à l'arrivée de son deuxième octet.
2. `reader.read()` attend le paquet suivant. `done` vrai : le corps est fini.
3. J'ajoute le paquet au tampon. Je remplace `\r\n` par `\n` : SSE autorise les deux fins de ligne, et je ne cherche que `\n`. Le remplacement se fait sur **tout** le tampon, donc un `\r` en fin de paquet et son `\n` au début du suivant sont bien réunis.
4. Je cherche `\n\n` : la ligne vide qui termine un événement.
5. Tant qu'il y en a une : je coupe l'événement, je l'enlève du tampon, je le donne. Un paquet peut contenir plusieurs événements, d'où le `while`.
6. Ce qui reste après la dernière ligne vide attend le paquet suivant.
7. `finally` : si la lecture s'arrête avant la fin (une erreur, ou l'appelant qui part), `reader.cancel()` ferme la connexion vers Google. Elle ne reste pas ouverte pour rien.

Si le corps finit avec un morceau de texte sans ligne vide, ce morceau est jeté : la norme SSE dit qu'un événement sans sa ligne vide n'est pas fini.

```ts
function eventData(event: string): string | undefined {
  const lines = event
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).replace(/^ /, ''));
  return lines.length > 0 ? lines.join('\n') : undefined;
}
```

`eventData` sort les données d'un événement : elle garde les lignes `data:`, enlève `data:` et l'espace qui suit, et les recolle. Un événement sans ligne `data:` (un commentaire) donne `undefined` et est ignoré.

### 5.4 Chaque événement, et la fin de la réponse

```ts
      for await (const data of sseData(response.body, lost)) {
        const reply = parseJson(data, 'response') as GeminiReply;
        usage = reply.usageMetadata ?? usage;
        // Refused before any text: the first event says so, and no answer follows.
        const blocked = reply.promptFeedback?.blockReason;
        if (blocked) throw new LlmError(`Gemini blocked the prompt: ${blocked}`, false, 'blocked');

        const candidate = reply.candidates?.[0];
        const text = answerText(candidate);
        if (text) {
          wrote = true;
          yield text;
        }
        // ...
        const reason = candidate?.finishReason;
        if (reason && reason !== 'STOP') {
          const failure = FILTERED.has(reason) ? 'blocked' : 'incomplete';
          throw new LlmError(`Gemini stopped early: ${reason}`, false, failure);
        }
        if (reason === 'STOP') finished = true;
      }
```

Chaque événement de Gemini est un petit JSON. Pour chacun :

1. Je note le compte de tokens (`usageMetadata`). Gemini le répète ; le dernier a les bons nombres.
2. `promptFeedback.blockReason` : les filtres de Google ont refusé notre prompt. Raison `blocked`.
3. `answerText` sort le texte, sans les parties de « réflexion ». S'il y en a, je le donne **tout de suite** avec `yield`. C'est ça, le streaming.
4. `finishReason` n'est présent que sur le dernier événement. `STOP` : fin normale. Un filtre (`FILTERED` : `SAFETY`, `PROHIBITED_CONTENT`, `BLOCKLIST`, `SPII`, `RECITATION`) : raison `blocked`. Autre chose, par exemple `MAX_TOKENS` : raison `incomplete`.

Après la boucle, deux contrôles :

```ts
    if (!finished)
      throw new LlmError('Gemini stopped early: no finish reason', false, 'incomplete');
    if (!wrote) throw new LlmError('Gemini sent an empty answer', false, 'incomplete');
```

Une réponse qui s'arrête sans `STOP`, ou qui est vide, n'est pas une réponse. L'apprenant le saura (`llm.incomplete`) au lieu de croire qu'elle est finie.

Le compte des tokens est enregistré dans un `finally` : même si l'apprenant part, les tokens déjà écrits ont été facturés.

## 6. Diagrammes

### 6.1 Séquence : l'apprenant part au milieu

```mermaid
sequenceDiagram
  autonumber
  participant B as Navigateur
  participant ES as event-stream.ts
  participant C as DiscussionController
  participant G as GeminiProvider
  participant GO as Google

  C->>ES: openEventStream(response)
  ES-->>B: 200 et en-têtes SSE
  C->>G: streamText avec stream.signal
  G->>GO: fetch streamGenerateContent avec le signal
  GO-->>G: premier morceau
  G-->>C: yield texte
  C-->>B: event delta
  B-xES: connexion fermée (Stop ou onglet fermé)
  ES->>ES: close reçu, writableFinished est faux
  ES->>ES: abort.abort()
  ES-->>G: le signal passe à aborted
  G-xGO: fetch annulé, connexion vers Google fermée
  G-->>C: AbortError sort de la boucle for await
  C->>C: signal.aborted est vrai, aucun événement envoyé
  C->>ES: stream.end()
```

### 6.2 Décision : `close` veut-il dire « parti » ?

```mermaid
flowchart TD
  O["openEventStream(response)"] --> D{"response.destroyed déjà vrai ?"}
  D -->|"oui : parti pendant les vérifications"| AB1["abort.abort() tout de suite"]
  D -->|"non"| W["writeHead 200 + flushHeaders"]
  AB1 --> W
  W --> CL["plus tard : événement close"]
  CL --> HB["clearInterval(heartbeat)"]
  HB --> WF{"response.writableFinished ?"}
  WF -->|"vrai : j'ai appelé end()"| NOP["rien : fin normale"]
  WF -->|"faux : le client a coupé"| AB2["abort.abort() : l'appel au LLM s'arrête"]
```

### 6.3 Décision : le découpage du flux de Gemini

```mermaid
flowchart TD
  R["reader.read() : un paquet arrive"] --> DN{"done ?"}
  DN -->|"oui"| FIN["fin : le reste du tampon est jeté"]
  DN -->|"non"| ADD["tampon = tampon + paquet, CRLF remplacé par LF"]
  ADD --> F{"Le tampon contient une ligne vide ?"}
  F -->|"non"| R
  F -->|"oui"| CUT["couper l'événement, l'enlever du tampon"]
  CUT --> ED{"L'événement a une ligne data ?"}
  ED -->|"oui"| Y["yield ses données"]
  ED -->|"non : un commentaire"| F
  Y --> F
```

### 6.4 Décision : comment finit un appel à Gemini

```mermaid
flowchart TD
  S["fetch vers Gemini"] --> H{"Statut 2xx ?"}
  H -->|"non, 429"| RL["LlmError rate_limited"]
  H -->|"non, autre"| HE["LlmError http_error"]
  H -->|"pas de réponse, timeout 90 s"| UR["LlmError unreachable"]
  H -->|"oui"| EV["lire les événements"]
  EV --> BL{"blockReason ?"}
  BL -->|"oui"| B1["LlmError blocked"]
  BL -->|"non"| FR{"finishReason ?"}
  FR -->|"STOP"| OK{"Du texte a été écrit ?"}
  FR -->|"un filtre (SAFETY...)"| B1
  FR -->|"autre (MAX_TOKENS...)"| INC["LlmError incomplete"]
  FR -->|"aucun, le corps finit"| INC
  OK -->|"oui"| DONE["fin normale, outcome ok"]
  OK -->|"non"| INC
```

## 7. Les trois providers et l'injection de dépendances

### 7.1 Le fixture : tester sans payer

Le fixture d'Endrit ne faisait que refuser d'écrire des questions. Je lui ai ajouté une vraie réponse en streaming :

```ts
export const FIXTURE_ANSWER = [
  'This is the fixture tutor. ',
  'It gives the same answer to every question. ',
  'Set LLM_PROVIDER=gemini for a real one.',
];
```

```ts
    for (const [index, piece] of FIXTURE_ANSWER.entries()) {
      // Two pieces out, then the connection "drops": the caller has already sent part of the answer.
      if (index === 2 && last.includes(FIXTURE_FAILURES.midstream)) {
        throw new LlmError('Fixture dropped the connection midway', true, 'unreachable');
      }
      await sleep(this.delayMs, undefined, { signal });
      yield piece;
    }
```

- Trois morceaux, avec une pause de `delayMs` (50 ms par défaut) avant chacun. La réponse arrive donc **dans le temps**, comme une vraie.
- `sleep` reçoit le `signal` : si la route annule, la pause échoue tout de suite avec un `AbortError`. Le fixture réagit à un départ comme un vrai appel.
- Des **mots magiques** dans le dernier message déclenchent une panne exprès : `#blocked` et `#timeout` avant tout texte, `#fail-midstream` après deux morceaux. Victor a ajouté `#quota-day` (#237).
- Le texte dit ce qu'il est (« This is the fixture tutor »). Personne ne le prend pour un vrai tuteur.

**À quoi ça sert.** Les tests e2e et la démo peuvent montrer chaque chemin d'erreur sans réseau, sans clé, sans dépenser de quota. C'est le provider par défaut : `git clone` puis `make run`, et le tuteur répond.

### 7.2 Le provider désactivé

```ts
  // A generator that fails before its first piece: the caller's "for await" throws.
  // eslint-disable-next-line require-yield
  async *streamText(): AsyncIterable<string> {
    throw disabled();
  }
}

/** Not retryable: a second try meets the same setting. */
const disabled = () => new LlmError('LLM_PROVIDER=disabled', false, 'disabled');
```

`LLM_PROVIDER=disabled` est pour un serveur qui ne veut **aucun** LLM, même pas la réponse en conserve du fixture. Chaque appel échoue avec la raison `disabled`. La discussion finit donc par l'événement `error` avec le code `llm.disabled`, et l'apprenant lit « Le tuteur est désactivé sur ce serveur. »

C'est un générateur qui échoue avant son premier `yield` : la boucle `for await` de l'appelant lance l'erreur dès son premier tour. Le flux a déjà répondu `200`, puis envoie un seul événement `error`. `info` et `check` dans cette classe sont de Victor (#237).

### 7.3 Comment le bon provider arrive dans mon service

Trois étapes.

**1. La factory choisit, une fois, au démarrage.** `createLlmProvider` (Victor, dans #104) lit `LLM_PROVIDER` et construit une des trois classes. J'y ai ajouté le troisième cas :

```ts
    case 'disabled':
      showProvider('disabled', 'none');
      return new DisabledProvider();
    default:
      throw new Error(
        `LLM_PROVIDER must be "fixture", "gemini" or "disabled", got "${LLM_PROVIDER}". See .env.example.`,
      );
```

Une valeur inconnue **arrête le démarrage** avec un message clair. Sans ça, l'erreur n'apparaîtrait qu'au premier message d'un apprenant.

**2. Le module l'enregistre sous un nom.** `LlmModule` (Endrit, #69) dit à Nest : « quand quelqu'un demande `LLM_PROVIDER`, appelle la factory et donne le résultat ». `LLM_PROVIDER` est un `Symbol`.

**3. Mon service le demande par ce nom.**

```ts
    // The LLM by its token: LlmProvider is an interface, erased once compiled.
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
```

**Pourquoi un `Symbol` et pas le type ?** D'habitude Nest injecte d'après le type du paramètre (une classe). Mais `LlmProvider` est une **interface** TypeScript : elle disparaît à la compilation, il ne reste rien à l'exécution. Il faut donc une vraie valeur comme nom : le `Symbol`. Et `LessonsModule` doit importer `LlmModule` pour y avoir accès (c'est la ligne que j'ai ajoutée dans `lessons.module.ts`).

**Ce que ça apporte.** `DiscussionService` ne contient aucun `if (gemini)`. Changer de LLM, c'est changer une variable dans `.env`. Et dans les tests e2e, je récupère le provider avec `app.get(LLM_PROVIDER)` et je remplace `streamText` par un faux (`vi.spyOn`) pour simuler n'importe quelle panne.

| `LLM_PROVIDER` | `streamText` (le tuteur) | Usage |
|---|---|---|
| `fixture` (défaut) | Trois morceaux fixes, ou une panne sur un mot magique | Développement, CI, tous les tests, démo sans clé |
| `gemini` | La vraie réponse de Gemini | Un serveur avec une clé |
| `disabled` | Échoue tout de suite, raison `disabled` | Un serveur sans LLM |

## 8. Un exemple concret pas à pas : un événement coupé en trois

C'est le cas du test « joins an event cut across packets, even inside a character ». Gemini envoie un seul événement, le dernier, avec le texte `féminin`. Le réseau le livre en **trois paquets**.

| Étape | Ce qui arrive | Le tampon après | Ce qui sort |
|---|---|---|---|
| 1 | Paquet 1 : les 10 premiers octets, soit `data: {"ca` | `data: {"ca` | rien : pas de ligne vide |
| 2 | Paquet 2 : la suite, jusqu'au **premier** octet de « é » (`0xC3`) | la suite du JSON jusqu'à `f` | rien. `TextDecoderStream` garde l'octet `0xC3` de côté : seul, ce n'est pas un caractère. |
| 3 | Paquet 3 : le second octet de « é », la fin du JSON, puis `\r\n\r\n` | l'événement entier, `\r\n` devenu `\n`, donc terminé par `\n\n` | `eventData` rend le JSON. Le tampon est vide. |
| 4 | `JSON.parse` du JSON complet | | `answerText` donne `féminin`, `yield 'féminin'` |
| 5 | `finishReason` vaut `STOP` | | `finished = true`, fin normale |

Le test vérifie que l'appelant reçoit exactement `['féminin']`. Sans le tampon, l'étape 1 aurait fait `JSON.parse('{"ca')` et planté. Sans `TextDecoderStream`, l'étape 2 aurait produit un caractère cassé.

## 9. Les tests

| Fichier | Test | Ce qu'il prouve |
|---|---|---|
| [event-stream.spec.ts](../../../../apps/api/src/lessons/event-stream.spec.ts) | sends the SSE headers at once | `writeHead(200, ...)` avec les deux en-têtes, et `flushHeaders` appelé une fois |
| | writes an event as its name, its JSON data and an empty line | le format exact, guillemets protégés |
| | sends a heartbeat comment every 15 seconds, and none after the end | le minuteur, et son arrêt par `end()` |
| | aborts its signal and stops the heartbeat when the browser leaves | `close` sans fin normale annule |
| | starts with its signal aborted when the browser left before the stream opened | le cas `response.destroyed` |
| | keeps its signal when the response closes after a normal end | `close` après `end()` n'annule pas |
| [gemini.provider.stream.spec.ts](../../../../apps/api/src/llm/gemini.provider.stream.spec.ts) | posts the conversation to the SSE endpoint... | l'URL `?alt=sse`, la clé en en-tête, `assistant` devenu `model`, `thinkingBudget: 0` |
| | gives up on the whole answer after 90 seconds | `AbortSignal.timeout(90_000)` |
| | yields the text of each event as it comes, without the thoughts | chaque morceau, sans la réflexion |
| | joins an event cut across packets, even inside a character | le tampon et `TextDecoderStream` |
| | reads two events that came in one packet, with plain `\n` line endings too | le `while`, et les deux fins de ligne |
| | skips events without data, such as a comment | `eventData` rend `undefined` |
| | blocked prompt / MAX_TOKENS / chaque filtre / no finish reason / empty / connection drops / not JSON | chaque fin d'appel et sa raison, **après** les morceaux déjà donnés |
| | les statuts HTTP d'erreur, et « fails as unreachable » | `rate_limited`, `http_error`, `unreachable` |
| | when the learner leaves (3 tests) | `AbortError` et pas `LlmError`, aucun résultat compté, le corps annulé |
| | metrics (3 tests) | séries à 0 au départ, `ok` compté, tokens comptés même sur un échec |
| [fixture.provider.spec.ts](../../../../apps/api/src/llm/fixture.provider.spec.ts) | streamText (7 tests) | la réponse fixe, chaque mot magique, l'arrêt sur le signal, seul le **dernier** message est lu |
| [disabled.provider.spec.ts](../../../../apps/api/src/llm/disabled.provider.spec.ts) | answers no discussion... | le flux échoue avant son premier morceau |
| [llm.factory.spec.ts](../../../../apps/api/src/llm/llm.factory.spec.ts) | builds the disabled provider for "disabled" | mon cas dans la factory (le reste du fichier est de Victor et Endrit) |

Dans `gemini.provider.stream.spec.ts`, `fetch` est remplacé par un faux qui rend une réponse dont le corps arrive « en paquets » choisis par le test. Aucun appel ne part vers Google. Un test de ce fichier (le `429` du quota du jour) est de Victor (#237).

```sh
pnpm --filter @ft/api exec vitest run src/lessons/event-stream.spec.ts
pnpm --filter @ft/api exec vitest run src/llm/gemini.provider.stream.spec.ts
pnpm --filter @ft/api exec vitest run src/llm/fixture.provider.spec.ts src/llm/disabled.provider.spec.ts
```

## 10. Questions possibles à la défense

**Q : Explique `no-transform`.**
R : C'est une valeur de `Cache-Control` qui demande aux proxys de ne pas modifier le corps. Caddy compresse toutes nos routes. Un compresseur retient les octets jusqu'à en avoir assez, donc il regrouperait nos petits événements. Avec `no-transform`, le flux passe tel quel, morceau par morceau.

**Q : À quoi sert le heartbeat ?**
R : À ce qu'aucun proxy ne ferme une connexion silencieuse. Gemini peut mettre plus d'une minute avant son premier mot. Toutes les 15 secondes j'écris `: heartbeat`, une ligne de commentaire SSE. Le lecteur l'ignore, mais des octets passent.

**Q : Pourquoi `flushHeaders()` ? `writeHead` ne suffit pas ?**
R : `writeHead` prépare les en-têtes, Node les enverrait avec le premier `write`. Le premier morceau peut tarder. `flushHeaders` les envoie tout de suite, donc le navigateur sait que le flux est ouvert.

**Q : Comment sais-tu que le client est parti ?**
R : Par l'événement `close` de la réponse. Mais `close` arrive aussi après une fin normale. Je les distingue avec `writableFinished` : faux, le client a coupé. Et si le client est parti avant même l'ouverture du flux, je le vois avec `response.destroyed`.

**Q : Et ensuite, comment l'appel à Gemini s'arrête-t-il ?**
R : Le flux a un `AbortController`. Son `signal` est passé au service, puis au provider, puis au `fetch` vers Google. `abort()` fait échouer le `fetch` en cours et ferme la connexion. `sseData` appelle aussi `reader.cancel()` dans son `finally`.

**Q : Pourquoi un tampon dans `sseData` ?**
R : Parce qu'un paquet réseau n'est pas un événement. Un événement peut être coupé entre deux paquets, même au milieu d'un caractère. Je garde le texte dans un tampon et je ne sors que les événements complets, terminés par une ligne vide.

**Q : Que se passe-t-il si Gemini s'arrête à 10 000 tokens ?**
R : Le dernier événement a `finishReason: MAX_TOKENS`. Ce n'est pas `STOP`, donc je lance un `LlmError` de raison `incomplete`. Le texte déjà envoyé reste, et l'apprenant reçoit le code `llm.incomplete`.

**Q : Pourquoi une interface `LlmProvider` ?**
R : Pour que le reste du code ne dépende pas de Gemini. Le service appelle `streamText` et lit des morceaux de texte. Ajouter un autre fournisseur, c'est écrire une classe de plus. Et le fixture permet de tout tester sans réseau. L'interface est d'Endrit et Victor ; j'y ai ajouté `streamText`.

**Q : Pourquoi `@Inject(LLM_PROVIDER)` et pas juste le type ?**
R : `LlmProvider` est une interface TypeScript. Elle n'existe plus après la compilation, donc Nest ne peut pas s'en servir pour savoir quoi injecter. `LLM_PROVIDER` est un `Symbol`, une vraie valeur à l'exécution, qui sert de nom.

**Q : Quelle différence entre `fixture` et `disabled` ?**
R : Le fixture répond un texte fixe en trois morceaux : la page fonctionne, pour le développement et les tests. `disabled` refuse tout : chaque message finit par `llm.disabled`. C'est pour un serveur qui ne doit faire tourner aucun tuteur.

**Q : Pourquoi couper la réflexion du modèle (`thinkingBudget: 0`) ?**
R : La réflexion est facturée comme de la sortie et compte dans la limite de tokens. Pour une réponse courte de tuteur, elle coûtait plus que la réponse elle-même, et pouvait la faire couper.

**Q (piège) : Un départ de l'apprenant compte-t-il comme une erreur dans les métriques ?**
R : Non. C'est un `AbortError`, pas un `LlmError`. `streamText` ne compte aucun résultat, seulement la durée. Les tokens déjà écrits sont quand même enregistrés, parce qu'ils ont été facturés.

**Q (piège) : Le fichier Caddyfile exclut-il le flux de la compression ?**
R : Non, et ce n'est pas mon fichier. Il n'y a que `encode zstd gzip`. C'est l'en-tête `no-transform` envoyé par l'API qui évite la compression. Je l'ai vérifié à la main à travers Caddy. Il n'y a pas de test automatique de ce point précis côté API ; le test navigateur de la discussion passe par Caddy.

**Q (piège) : Le fixture lit-il tout l'historique pour ses mots magiques ?**
R : Non, seulement le dernier message (`messages.at(-1)`). Sinon un `#blocked` resté dans l'historique ferait échouer tous les messages suivants. Un test le vérifie.
