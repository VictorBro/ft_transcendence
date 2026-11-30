# `gemini.provider.ts` expliqué en entier

Fichier : `apps/api/src/llm/gemini.provider.ts`

Ce document explique **tout** le fichier, ligne par ligne, puis ce qui a changé depuis la PR #69.
Prérequis : avoir compris `llm.provider.ts` (le contrat `LlmProvider`, `StructuredRequest`, `StreamRequest`, `LlmError`).

---

## 0. En une phrase

`GeminiProvider` prend une requête (`system`, `user`, `schema`), l'envoie à l'API Gemini de Google par HTTP, puis renvoie la réponse **déjà validée** par le schéma Zod. Si quelque chose rate, il lance une `LlmError` qui dit si un deuxième essai a une chance de marcher.

Il a une deuxième méthode publique, `streamText`, pour la discussion de leçon (#150) : elle envoie une conversation et renvoie la réponse **morceau par morceau**, au fil de l'écriture, en texte libre (section 6b). La troisième, `check`, teste la clé avec une requête d'un mot pour le bouton **Test connection** de `/profile` (section 6c).

---

## 1. Vue d'ensemble : le trajet d'un appel

```
QuestionStockService
   │  llm.generateStructured({ purpose, system, user, schema })
   ▼
GeminiProvider.generateStructured  → chronomètre l'appel et compte son issue (métriques)
   │
   └─ send(request)                 → fait le travail :
        ├─ requestBody(request)        → construit le JSON envoyé à Google
        ├─ fetch(...)                  → envoie la requête HTTP
        │     └─ pas de réponse du tout ? → unreachable → LlmError (retryable)
        ├─ response.text()             → lit le corps de la réponse
        │     └─ coupure pendant la lecture ? → unreachable → LlmError (retryable)
        ├─ !response.ok ?              → httpError → LlmError (retryable selon isRetryable(status),
        │                                 sauf un 429 du quota du jour, lu par quotaRefusal)
        ├─ parseJson(body, 'response') → le corps HTTP en objet
        │     └─ pas du JSON ? → LlmError (retryable)
        ├─ this.record(...)            → log des tokens et de la durée, tokens comptés pour les métriques
        ├─ replyText(reply)            → extrait le texte écrit par le modèle (avec answerText)
        │     ├─ prompt bloqué ? → LlmError (pas retryable)
        │     └─ réponse incomplète ? → LlmError (pas retryable)
        └─ parseReply(schema, text)    → JSON.parse + validation Zod
              ├─ pas du JSON ? → LlmError (retryable)
              └─ ne respecte pas le schéma ? → LlmError (retryable)
   ▼
renvoie les données validées, du type z.output<S>
```

Le fichier est organisé ainsi :

- **en haut**, neuf constantes et une interface (`GeminiReply`) ;
- **au milieu**, la classe, avec trois méthodes publiques (`generateStructured`, `streamText`, `check`), le champ `info`, et trois privées (`send`, `stream`, `record`) ;
- **en bas**, quinze petites fonctions : `requestBody`, `streamBody`, `unreachable`, `isRetryable`, `httpError`, `quotaRefusal`, `checkVerdict`, `checkStatus`, `isGeminiReply`, `replyText`, `answerText`, `parseReply`, `parseJson`, `sseData` et `eventData`. Toutes sont privées au fichier, sauf `quotaRefusal`, exportée pour que sa spec puisse lui donner les bodies de Google.

---

## 2. Les imports

```ts
import { Logger } from "@nestjs/common";
import { QUESTION_CATEGORIES, type TutorCheckStatus, type TutorInfo } from "@ft/shared";
import { z } from "zod";

import { llmRequestDuration, llmRequests, llmTokens } from "../metrics/metrics";
import {
  LlmCheck,
  LlmError,
  LlmFailure,
  LlmProvider,
  LlmPurpose,
  QuotaRefusal,
  StreamRequest,
  StructuredRequest,
} from "./llm.provider";
```

- `Logger` : le logger de NestJS. Il écrit des lignes dans le terminal avec un préfixe (ici `[GeminiProvider]`).
- `QUESTION_CATEGORIES` : la liste des catégories (`vocabulary`, `grammar`, `reading`). Le constructeur s'en sert pour connaître tous les `purpose` possibles (section 5).
- `TutorCheckStatus`, `TutorInfo` : deux types du schéma partagé du tuteur (`packages/shared/src/schemas/tutor.ts`). Le mot `type` devant chacun dit qu'ils ne servent qu'aux types et disparaissent à la compilation. `TutorInfo` est le type du champ `info` (le fournisseur et le modèle que montre `GET /api/tutor`), `TutorCheckStatus` celui du statut que donne `checkVerdict` (section 6c).
- `z` : Zod. Cette fois c'est un **vrai import**, pas `import type`, car on appelle des fonctions de Zod à l'exécution : `z.toJSONSchema` et `z.prettifyError`. Dans `llm.provider.ts`, c'était `import type` parce que Zod n'y servait qu'aux types.
- `llmRequestDuration`, `llmRequests`, `llmTokens` : trois métriques Prometheus, déclarées dans `src/metrics/metrics.ts`. Un histogramme pour la durée des appels, un compteur d'appels par issue, un compteur de tokens. Prometheus les lit, Grafana les affiche (voir `docs/operations/monitoring.md`, section 5).
- `LlmError` (une classe, utilisée avec `new`), `LlmFailure` (le type des raisons d'échec, section 12), `LlmProvider` (l'interface qu'on implémente), `LlmPurpose` (les `purpose` possibles), `StructuredRequest` (le type de la requête JSON), `StreamRequest` (le type de la requête en flux, section 6b), `LlmCheck` (ce que renvoie `check`, section 6c) et `QuotaRefusal` (ce que renvoie `quotaRefusal`, section 8).

---

## 3. Les constantes

```ts
const API = "https://generativelanguage.googleapis.com/v1beta/models";
const TIMEOUT_MS = 90_000;
```

- `API` : l'adresse de base. À chaque appel, on ajoute `/<modèle>:generateContent`, ce qui donne par exemple :
  `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent`
  `generateContent` est le nom de l'opération de Google : « génère une réponse ».
- `TIMEOUT_MS` : on attend au maximum 90 secondes. `90_000` vaut exactement `90000` ; le `_` n'a aucun effet, il sépare seulement les milliers pour la lecture (comme `1'000'000` en C++14).

Deux constantes servent seulement au test de la clé (section 6c) : `CHECK_TIMEOUT_MS` (30 s : un mot vient vite, mais une personne attend devant le bouton) et `CHECK_BODY`, la requête d'un mot (« Reply with the word OK. », 16 tokens au plus, avec le réglage de réflexion du tuteur, `thinkingBudget: 0`). Une autre, `MAX_RETRY_AFTER_S` (deux jours), borne l'attente que `quotaRefusal` lit dans un 429 (section 8), pour le test comme pour les réponses aux apprenants.

```ts
const OUTCOMES: ("ok" | Exclude<LlmFailure, "disabled">)[] = [
  "ok",
  "unreachable",
  "rate_limited",
  "http_error",
  "blocked",
  "incomplete",
  "invalid",
];
const FILTERED = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION"]);
const TOKEN_TYPES = ["prompt", "output", "total"] as const;
const PURPOSES: LlmPurpose[] = [
  ...QUESTION_CATEGORIES.map((category) => `question-batch:${category}` as const),
  "lesson-discussion",
];
```

- `OUTCOMES` : toutes les issues possibles d'un appel, telles que les métriques les comptent : `ok`, ou la raison d'une `LlmError`. `Exclude<LlmFailure, 'disabled'>` est le type `LlmFailure` **sans** `'disabled'` : seuls la fixture et `DisabledProvider` (`LLM_PROVIDER=disabled`) utilisent cette raison, Gemini jamais.
- `FILTERED` : les `finishReason` qui veulent dire que les filtres de Google ont arrêté la réponse elle-même. Redemander la même chose tombe sur le même filtre : dans une réponse en flux, ces raisons donnent `blocked`, les autres `incomplete` (section 6b).
- `TOKEN_TYPES` : les trois nombres de tokens que Google renvoie, sous les noms qu'utilisent les métriques. `as const` fige le tableau : TypeScript connaît les trois textes exacts, pas seulement « des `string` ».
- `PURPOSES` : tous les `purpose` qu'un appel peut avoir : un par catégorie de question (`question-batch:grammar`, etc.), plus `lesson-discussion`.

`OUTCOMES`, `TOKEN_TYPES` et `PURPOSES` servent au constructeur (section 5).

---

## 4. L'interface `GeminiReply`

```ts
interface GeminiReply {
  promptFeedback?: { blockReason?: string };
  candidates?: {
    finishReason?: string;
    content?: { parts?: { text?: string; thought?: boolean }[] };
  }[];
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
    totalTokenCount?: number;
  };
}
```

C'est la forme de la réponse de Google, **réduite aux champs qu'on lit**. Google en envoie d'autres, qu'on ignore.

### Pourquoi tous les champs ont un `?`

Ce JSON vient de l'extérieur. On ne contrôle pas ce que Google envoie : un champ peut manquer, par exemple quand le prompt est bloqué et qu'il n'y a pas de `candidates`. En marquant tout optionnel, TypeScript nous **oblige** à vérifier avant d'utiliser, d'où les `?.` et `??` plus bas. Si on avait écrit `candidates: ...` sans `?`, TypeScript nous laisserait faire `reply.candidates[0]` sans vérification, et ça planterait à l'exécution le jour où le champ manque.

### La syntaxe `{ ... }[]`

`candidates?: { finishReason?: string; ... }[]` veut dire « un tableau d'objets qui ont cette forme ». C'est comme écrire `Array<{ ... }>`.

### Ce que veut dire chaque champ

| Champ                              | Sens                                                                                                                                                                                    |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `promptFeedback.blockReason`       | Présent si Google a **refusé** notre prompt (filtres de sécurité). Exemple : `"SAFETY"`.                                                                                                |
| `candidates`                       | Les réponses proposées. On n'en demande qu'une, donc on lit `candidates[0]`.                                                                                                            |
| `candidates[0].finishReason`       | Pourquoi le modèle a arrêté d'écrire. `"STOP"` = il a fini normalement. Autres valeurs : `"MAX_TOKENS"` (coupé car trop long), `"SAFETY"` (coupé par les filtres), `"RECITATION"`, etc. |
| `candidates[0].content.parts`      | Le texte de la réponse, parfois découpé en plusieurs morceaux.                                                                                                                          |
| `parts[i].text`                    | Le texte d'un morceau.                                                                                                                                                                  |
| `parts[i].thought`                 | `true` si ce morceau est le **raisonnement** du modèle (les modèles « thinking »), pas la réponse.                                                                                      |
| `usageMetadata`                    | Le nombre de tokens utilisés : en entrée (`prompt`), en sortie (`candidates`), au total. C'est ce qui est facturé.                                                                      |
| `usageMetadata.thoughtsTokenCount` | Les tokens du raisonnement, facturés comme de la sortie. Google l'omet quand le modèle n'a pas réfléchi.                                                                                |

Exemple de réponse réussie, simplifiée :

```json
{
  "candidates": [
    {
      "finishReason": "STOP",
      "content": { "parts": [{ "text": "{\"items\":[{\"topic\":\"pronouns\", ...}]}" }] }
    }
  ],
  "usageMetadata": {
    "promptTokenCount": 5200,
    "candidatesTokenCount": 1800,
    "totalTokenCount": 7000
  }
}
```

À noter : la réponse du modèle (`text`) est elle-même une **chaîne qui contient du JSON**. Il y a donc **deux** `JSON.parse` : un pour l'enveloppe de Google, un pour le texte du modèle.

---

## 5. La classe

```ts
export class GeminiProvider implements LlmProvider {
  private readonly logger = new Logger(GeminiProvider.name);
  readonly info: TutorInfo;

  constructor(private readonly options: { apiKey: string; model: string }) {
    this.info = { provider: "gemini", model: options.model };
    for (const purpose of PURPOSES) {
      for (const outcome of OUTCOMES) {
        llmRequests.inc({ provider: "gemini", model: options.model, purpose, outcome }, 0);
      }
      for (const type of TOKEN_TYPES) {
        llmTokens.inc({ provider: "gemini", model: options.model, purpose, type }, 0);
      }
    }
  }
```

### `implements LlmProvider`

La classe promet de respecter le contrat. Si `generateStructured` manquait ou avait une mauvaise signature, la compilation échouerait **ici**.

### Pas de `@Injectable()`

C'est voulu. NestJS ne construit pas cette classe : c'est `llm.factory.ts` qui fait `new GeminiProvider({ apiKey, model })`, après avoir vérifié que la clé existe. Le résultat est ensuite enregistré sous le jeton `LLM_PROVIDER`.

### `GeminiProvider.name`

Toute classe a une propriété `.name` qui contient son nom en texte : `'GeminiProvider'`. Le logger l'utilise comme préfixe. Écrire `GeminiProvider.name` plutôt que `'GeminiProvider'` évite d'oublier de mettre le texte à jour si on renomme la classe.

### `private readonly options` dans le constructeur

C'est le raccourci TypeScript déjà vu avec `LlmError`. Ça déclare un champ `options` **et** le remplit avec l'argument. Équivalent long :

```ts
private readonly options: { apiKey: string; model: string };
constructor(options: { apiKey: string; model: string }) {
  this.options = options;
}
```

`{ apiKey: string; model: string }` est un **type écrit sur place** (sans lui donner de nom). La classe ne lit jamais le `.env` elle-même : elle reçoit tout de l'extérieur. C'est ce qui la rend facile à tester (`new GeminiProvider({ apiKey: 'test', model: 'x' })`).

### Le champ `info`

`info` fait partie du contrat `LlmProvider`. C'est ce que `GET /api/tutor` montre : le fournisseur (`'gemini'`) et le modèle, **jamais la clé**. Le constructeur le remplit une fois, avec le modèle reçu de la factory.

### Le corps du constructeur : tous les compteurs à 0

Pour chaque `purpose` de `PURPOSES` (un par catégorie, plus `lesson-discussion`), le constructeur crée chaque série de `llmRequests` (une par issue de `OUTCOMES`) et de `llmTokens` (une par type de `TOKEN_TYPES`), avec la valeur 0 : `inc(labels, 0)` ajoute 0, ce qui crée la série sans rien compter.

Pourquoi ? Prometheus calcule un débit (`rate()`, `increase()`) à partir de la **différence** entre deux lectures. Un compteur qui n'existe pas encore et apparaît directement à 1 n'a pas de lecture « avant » : ce premier appel est invisible. Sans ce zéro, le premier échec après un démarrage de l'API ne compterait pas, ni les tokens du premier appel.

---

## 6. Les méthodes `generateStructured` et `send`, ligne par ligne

`generateStructured` est la méthode publique, celle du contrat. Elle ne fait que **mesurer** l'appel pour les métriques. Le travail lui-même est dans `send`, une méthode privée.

### 6.0 `generateStructured` : mesurer l'appel

```ts
async generateStructured<S extends z.ZodType>(
  request: StructuredRequest<S>,
): Promise<z.output<S>> {
  const labels = { provider: "gemini", model: this.options.model, purpose: request.purpose };
  const stop = llmRequestDuration.startTimer(labels);
  try {
    const reply = await this.send(request);
    llmRequests.inc({ ...labels, outcome: "ok" });
    return reply;
  } catch (error) {
    if (error instanceof LlmError) llmRequests.inc({ ...labels, outcome: error.reason });
    throw error;
  } finally {
    stop();
  }
}
```

Même signature que dans le contrat (voir `llm.provider.ts`). `S` est le type du schéma passé dans `request.schema` ; le retour est le type des données validées par ce schéma.

- `labels` : les étiquettes de la mesure (quel fournisseur, quel modèle, pour quoi). Chaque combinaison différente est une série à part dans Prometheus, d'où des valeurs toujours prises dans une liste fixe, jamais du texte libre.
- `startTimer(labels)` démarre un chronomètre et renvoie une fonction, `stop`. Appeler `stop()` enregistre le temps écoulé dans l'histogramme des durées.
- Succès : `llmRequests.inc(...)` ajoute 1 au compteur, avec l'issue `'ok'`. `{ ...labels, outcome: 'ok' }` copie les étiquettes et en ajoute une.
- Échec : `send` ne lance que des `LlmError`, chacune avec sa raison (`error.reason`, section 12), qui devient l'issue comptée. Puis `throw error` relance la même erreur : l'appelant la reçoit exactement comme avant, les métriques ne changent rien au comportement.
- `finally` s'exécute dans les deux cas, donc les échecs sont chronométrés aussi.

### `send` : l'appel lui-même

```ts
private async send<S extends z.ZodType>(request: StructuredRequest<S>): Promise<z.output<S>> {
```

`private` : seule la classe peut l'appeler. Même signature générique que `generateStructured`, qui lui passe la requête telle quelle. Les sections 6.1 à 6.7 sont son corps.

### 6.1 Préparation

```ts
const { apiKey, model } = this.options;
const started = Date.now();
```

- Déstructuration : on sort `apiKey` et `model` de `this.options` en deux variables.
- `Date.now()` renvoie l'heure actuelle en millisecondes. On la garde pour calculer la durée de l'appel à la fin.

### 6.2 L'appel HTTP

```ts
const response = await fetch(`${API}/${model}:generateContent`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
  body: JSON.stringify(requestBody(request)),
  signal: AbortSignal.timeout(TIMEOUT_MS),
}).catch(unreachable);
```

`fetch` est la fonction standard (intégrée à Node 18+) pour faire une requête HTTP. Elle renvoie une `Promise<Response>`.

| Option                                | Rôle                                                                                          |
| ------------------------------------- | --------------------------------------------------------------------------------------------- |
| `method: 'POST'`                      | On **envoie** des données (le prompt).                                                        |
| `'content-type': 'application/json'`  | On prévient le serveur que le corps est du JSON.                                              |
| `'x-goog-api-key': apiKey`            | La clé API. Elle est dans un **header**, pas dans l'URL.                                      |
| `body`                                | Le corps : `requestBody(request)` construit l'objet, `JSON.stringify` le transforme en texte. |
| `signal: AbortSignal.timeout(90_000)` | Annule automatiquement la requête au bout de 90 s.                                            |

**Pourquoi la clé dans un header et pas dans l'URL ?** Avant (#69), l'URL contenait `?key=...`. Une URL finit souvent dans des logs (proxy, serveur, messages d'erreur). Un header beaucoup moins. C'est plus sûr.

**Quand est-ce que `fetch` rejette ?** Seulement quand il n'y a **aucune réponse HTTP** : pas de réseau, nom de domaine introuvable, connexion coupée, ou timeout atteint. Attention : une réponse `500` ou `429` **n'est pas** un rejet pour `fetch`. Il y a bien eu une réponse, juste une réponse d'erreur. Ce cas est traité plus bas avec `response.ok`.

**`.catch(unreachable)`** : si `fetch` rejette, on appelle `unreachable`, qui lance une `LlmError` retryable. Comme `unreachable` renvoie `never` (elle ne renvoie jamais rien, elle lance toujours), TypeScript sait que le `.catch` ne peut pas produire d'autre valeur. `response` garde donc le type `Response`, et pas `Response | undefined`.

### 6.3 La lecture du corps

```ts
const body = await response.text().catch(unreachable);
```

Une réponse HTTP arrive en deux temps : d'abord le statut et les en-têtes (c'est ce qu'attend `await fetch`), puis le corps (c'est ce qu'attend `await response.text()`). Le timeout couvre **les deux étapes**, et la connexion peut aussi tomber pendant la lecture du corps. D'où le même `.catch(unreachable)`.

**Pourquoi `text()` et pas `json()` ?**

- Si la réponse est une erreur (`500`, page HTML d'un proxy...), on veut pouvoir mettre son **texte** dans le message d'erreur. Avec `json()`, on aurait juste un « Unexpected token < » sans voir le contenu.
- On fait le `JSON.parse` nous-mêmes, avec `parseJson`, pour transformer l'échec en `LlmError` propre.

### 6.4 Le statut HTTP

```ts
if (!response.ok) throw httpError(response.status, body);
```

`response.ok` vaut `true` si le statut est entre 200 et 299. Sinon on lance l'`LlmError` que construit `httpError` (section 8), avec le statut et le corps (Google y explique l'erreur). Sa raison, pour les métriques : `rate_limited` pour un 429 (quota dépassé), `http_error` pour tout autre statut. Un 429 porte en plus `quota` : quel quota Google a refusé, celui de la minute ou celui du jour.

### 6.5 Le JSON de Google

```ts
const reply = parseJson(body, "response") as GeminiReply;
this.record(request.purpose, reply.usageMetadata, started);
```

- `parseJson` renvoie `unknown` : TypeScript ne sait rien de la forme. `unknown` est le type « je ne sais pas » ; on ne peut rien en faire tant qu'on n'a pas vérifié ou converti.
- `as GeminiReply` est une **assertion de type** : « traite cette valeur comme un `GeminiReply` ». Ça ne **vérifie rien** à l'exécution, c'est l'équivalent d'un `static_cast` qu'on fait en confiance. C'est acceptable ici parce que tous les champs de `GeminiReply` sont optionnels : le pire cas, c'est un champ `undefined`, qu'on gère déjà.
- `this.record(...)` écrit le log et compte les tokens (section 6.6). C'est fait **avant** de vérifier la réponse du modèle : même un appel qui échoue ensuite (réponse coupée, schéma pas respecté) apparaît dans les logs avec ses tokens, et ces tokens ont bien été facturés.

### 6.6 `record` : le log et les tokens

```ts
private record(purpose: LlmPurpose, usage: GeminiReply["usageMetadata"], started: number): void {
  const { model } = this.options;
  const thinking = usage ? (usage.thoughtsTokenCount ?? 0) : "?";
  this.logger.log(
    `${purpose} on ${model}: ${usage?.promptTokenCount ?? "?"} in, ` +
      `${usage?.candidatesTokenCount ?? "?"} out, ${thinking} thinking, ` +
      `${usage?.totalTokenCount ?? "?"} total tokens, ` +
      `${Date.now() - started} ms`,
  );
  const tokens = {
    prompt: usage?.promptTokenCount,
    output: usage?.candidatesTokenCount,
    total: usage?.totalTokenCount,
  };
  for (const [type, count] of Object.entries(tokens)) {
    if (count !== undefined) {
      llmTokens.inc({ provider: "gemini", model, purpose, type }, count);
    }
  }
}
```

Une méthode privée partagée par les deux appels (`send` et `stream`), pour qu'ils loguent et comptent de la même façon.

- `usage?.promptTokenCount` : le `?.` (_optional chaining_) renvoie `undefined` si `usage` est `undefined`, au lieu de planter.
- `?? '?'` (_nullish coalescing_) : si la valeur à gauche est `null` ou `undefined`, on prend celle de droite. On affiche donc `?` quand Google n'a pas donné le chiffre.
- `thinking` : les tokens de raisonnement. Google omet le champ quand le modèle n'a pas réfléchi, donc un champ absent vaut `0`, pas « inconnu ». Seulement s'il n'y a pas de `usage` du tout, on affiche `?`.
- `purpose` (par exemple `question-batch:grammar`) dit à quoi servait l'appel. C'est exactement pour ça qu'il existe.
- Les trois nombres `prompt`, `output` et `total` sont ajoutés au compteur `llmTokens`, un par type. `Object.entries(tokens)` donne les paires `[clé, valeur]` de l'objet : `['prompt', 5200]`, `['output', 1800]`, `['total', 7000]`.
- Un nombre que Google n'a pas donné (`undefined`) est **sauté**, pas compté comme 0.

Exemple de ligne de log :

```
[GeminiProvider] question-batch:grammar on gemini-3.6-flash: 5200 in, 1800 out, 0 thinking, 7000 total tokens, 8432 ms
```

C'est utile pour voir ce que coûte chaque restock et combien de temps il prend.

### 6.7 Le résultat

```ts
return parseReply(request.schema, replyText(reply));
```

Deux étapes, de l'intérieur vers l'extérieur :

1. `replyText(reply)` sort le texte écrit par le modèle, ou lance une erreur.
2. `parseReply(schema, text)` le transforme en objet et le valide avec Zod, ou lance une erreur.

Le type de retour de `parseReply` est `z.output<S>`, exactement ce que promet la méthode.

---

## 6b. `streamText` et `stream` : la réponse en direct

La discussion de leçon (#150) n'attend pas la réponse entière : le tuteur écrit, et l'apprenant voit le texte arriver. `streamText` est la méthode du contrat pour ça.

### `streamText` : mesurer l'appel

```ts
async *streamText(request: StreamRequest): AsyncIterable<string> {
  const labels = { provider: "gemini", model: this.options.model, purpose: request.purpose };
  const stop = llmRequestDuration.startTimer(labels);
  try {
    yield* this.stream(request);
    llmRequests.inc({ ...labels, outcome: "ok" });
  } catch (error) {
    if (error instanceof LlmError) llmRequests.inc({ ...labels, outcome: error.reason });
    throw error;
  } finally {
    stop();
  }
}
```

- `async *` fait un **générateur asynchrone** : on le lit avec `for await (const text of ...)`, et chaque tour de boucle attend le morceau suivant.
- `yield* this.stream(request)` transmet chaque morceau que `stream` produit.
- Même rôle que `generateStructured` : chronométrer et compter l'issue. L'appel ne compte `ok` qu'une fois **toute** la réponse passée.
- Deux fins ne comptent aucune issue, seulement la durée : l'apprenant qui part (une `AbortError`, pas une `LlmError`), et un appelant qui arrête de lire avant la fin. Ce n'est ni un succès ni un échec de Gemini.

### `stream` : l'appel lui-même

- **L'adresse** : `${API}/${model}:streamGenerateContent?alt=sse`. Google garde la réponse ouverte et y écrit la réponse en _Server-Sent Events_, quelques mots par événement.
- **Le corps** : `streamBody(request)` (ci-dessous).
- **Le signal** : `AbortSignal.any([request.signal, AbortSignal.timeout(TIMEOUT_MS)])` annule l'appel au premier des deux : l'apprenant a fermé la page, ou la réponse entière a pris plus de 90 s.
- **`lost`** remplace `unreachable` : si l'apprenant est parti, l'erreur reste telle quelle (ce n'est pas un échec de Gemini) ; sinon, c'est `unreachable`.
- **Un statut non 2xx** (ou pas de corps) : on lit le corps entier et on lance la même `LlmError` que `send`, construite par `httpError` (`rate_limited` pour 429, avec son `quota`, sinon `http_error`).
- **Les événements**, lus un par un avec `sseData` : chacun est un petit `GeminiReply`.
  - `promptFeedback.blockReason` présent : `LlmError` `blocked`, pas retryable.
  - le texte du premier candidat (`answerText`) est transmis tout de suite avec `yield`.
  - seul le dernier événement a un `finishReason`. Autre chose que `STOP` : `blocked` si la raison est dans `FILTERED`, sinon `incomplete`, pas retryable. Les morceaux déjà envoyés sont partis.
  - Google répète les compteurs de tokens ; on garde le dernier `usageMetadata`.
- **`finally`** : `this.record(...)` est appelé quelle que soit la fin, même si l'apprenant part, car les tokens déjà produits sont facturés.
- **À la fin** : pas de `STOP` reçu → `Gemini stopped early: no finish reason` ; aucun texte → `Gemini sent an empty answer`. Les deux sont `incomplete`.

### `streamBody`

```ts
function streamBody({ system, messages, maxOutputTokens }: StreamRequest) {
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents: messages.map(({ role, text }) => ({
      role: role === "assistant" ? "model" : "user",
      parts: [{ text }],
    })),
    generationConfig: { maxOutputTokens, thinkingConfig: { thinkingBudget: 0 } },
  };
}
```

- `contents` : toute la conversation, du plus ancien au plus récent. Google appelle les tours du modèle `model`, là où on dit `assistant`.
- `maxOutputTokens` : la réponse la plus longue qu'on paie.
- `thinkingBudget: 0` : pas de raisonnement avant la réponse. Le raisonnement compte dans `maxOutputTokens` et il est facturé ; une réponse courte de tuteur n'en a pas besoin.
- Pas de schéma JSON : la réponse est du texte libre, à lire par l'apprenant.

### `sseData` et `eventData` : lire les événements

- Le corps arrive par paquets réseau, et un paquet n'est pas un événement : il peut en contenir un et demi. Le texte est donc gardé dans un `buffer`, et seuls les événements complets en sortent. Un événement se termine par une ligne vide (`\n\n`).
- `TextDecoderStream` transforme les octets en texte, sans casser un caractère coupé entre deux paquets (`é` fait deux octets en UTF-8).
- `\r\n` devient `\n` : SSE accepte les deux fins de ligne.
- `finally` annule le corps (`reader.cancel()`) quand la lecture s'arrête tôt : la connexion à Google se ferme.
- `eventData` garde les lignes `data:` d'un événement, sans `data:` ni l'espace qui suit, jointes par `\n`. Un événement sans données (un commentaire `: ...` qui garde la connexion ouverte) donne `undefined` et est ignoré.

---

## 6c. `check` : tester la clé avec un mot

Tous les apprenants partagent une seule clé. Le bouton **Test connection** de `/profile` appelle `POST /api/tutor/check`, et `TutorService` appelle `check()`.

- **La requête** : `POST ${API}/${model}:generateContent`, comme `send`, avec `CHECK_BODY` : « Reply with the word OK. », 16 tokens au plus, avec le réglage de réflexion du tuteur, et le même header `x-goog-api-key`. Une vraie génération est la seule façon de rencontrer la clé, le modèle et les quotas comme la question d'un apprenant : Google n'applique ses quotas qu'aux générations. Lire la description du modèle (`GET models/<model>`) ne coûte rien, mais disait « Working » le 2026-11-27 pendant que chaque réponse du tuteur recevait un 429 pour le quota du jour. Le prix : une requête du quota de la clé par test (20 par jour et par modèle pour une clé gratuite).
- **Le timeout** : `CHECK_TIMEOUT_MS`, 30 s.
- **Le verdict**, par `checkVerdict` :

| Google répond                                                            | Statut            |
| ------------------------------------------------------------------------ | ----------------- |
| `200` avec une réponse de Gemini (`isGeminiReply`), avec ou sans texte   | `ok`              |
| `200` qui n'est pas une réponse de Gemini, en général la page d'un proxy | `unexpected`      |
| `400` avec `API_KEY_INVALID`, `401` ou `403`                             | `invalid_key`     |
| `404`                                                                    | `model_not_found` |
| `429` pour le quota de la minute, ou qui ne nomme aucun quota            | `quota`           |
| `429` pour le quota du jour                                              | `quota_day`       |
| `408` ou `5xx`, pas de réponse, le timeout                               | `unreachable`     |
| n'importe quoi d'autre, par exemple un `400` à cause de la région        | `unexpected`      |

- **Un `200` sans texte** reste `ok`, s'il est bien une réponse de Gemini, un objet JSON avec `candidates` ou `usageMetadata` (`isGeminiReply`) : un modèle peut s'arrêter sur `MAX_TOKENS` avant d'écrire « OK », et Google a quand même répondu avec cette clé et ce modèle. Un `200` avec un autre corps vient en général de la page d'un proxy sur le chemin, pas de Google : il donne `unexpected`, et le corps va dans le log.
- **Le `thinkingConfig`** est celui du tuteur (`thinkingBudget: 0`, section 6b) : un modèle qui refuse d'éteindre sa réflexion fait échouer chaque réponse du tuteur, et le test doit le dire. Il donne alors `unexpected`, avec le statut de Google, en général un `400`, dans `httpStatus`.
- **Sur un `429`**, `retryAt` est l'heure à laquelle Google a dit que le quota revient : maintenant plus le `retryDelay` que lit `quotaRefusal` (section 8), en date ISO ; `null` sinon. Pour le quota du jour, une attente de moins d'une heure est celle de la minute (un `429` qui touche les deux quotas), pas la remise à zéro du jour : `retryAt` vaut alors `null`, et la carte dit « minuit, heure du Pacifique » plutôt qu'une heure fausse de plusieurs heures.
- **Jamais d'erreur lancée** : un `try`/`catch` transforme l'absence de réponse en `unreachable`.
- **Le corps de Google** va dans le log (500 caractères), jamais dans la réponse : un 403 peut nommer le projet Google Cloud. La clé ne va ni dans l'URL ni dans le log.
- **Rien n'est compté** dans `ft_llm_requests_total` ni `ft_llm_tokens_total` : un test n'est l'appel d'aucun apprenant, et diluerait le taux d'erreur de `LlmErrorRateHigh`. `TutorService` compte les tests dans `ft_llm_checks_total`.

---

## 7. `requestBody` : ce qu'on envoie à Google

```ts
function requestBody({ system, user, schema }: StructuredRequest<z.ZodType>) {
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ text: user }] }],
    generationConfig: {
      responseMimeType: "application/json",
      responseJsonSchema: z.toJSONSchema(schema),
    },
  };
}
```

- Le paramètre est déstructuré directement : on ne garde que `system`, `user` et `schema` (`purpose` ne part pas chez Google, il sert juste à nos logs).
- `StructuredRequest<z.ZodType>` : ici on n'a pas besoin de savoir **quel** schéma précis, n'importe lequel convient. Pas besoin de générique `<S>`.
- Pas de type de retour écrit : TypeScript le **déduit** de l'objet renvoyé.

| Champ                                 | Sens                                                                                                             |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `systemInstruction`                   | Les consignes générales et le rôle (`system`). Google attend une liste de `parts`, d'où `{ parts: [{ text }] }`. |
| `contents`                            | La conversation. Ici, un seul message, de l'utilisateur, avec notre `user`.                                      |
| `generationConfig.responseMimeType`   | `'application/json'` : « réponds uniquement en JSON ».                                                           |
| `generationConfig.responseJsonSchema` | La **forme** exacte que le JSON doit avoir.                                                                      |

### `z.toJSONSchema(schema)` : le point clé

_JSON Schema_ est un format standard pour décrire la forme d'un JSON. Zod sait convertir un schéma Zod dans ce format. Exemple :

```ts
z.object({ items: z.array(z.object({ question: z.string().min(1) })).length(5) });
```

devient

```json
{
  "type": "object",
  "properties": {
    "items": {
      "type": "array",
      "minItems": 5,
      "maxItems": 5,
      "items": {
        "type": "object",
        "properties": { "question": { "type": "string", "minLength": 1 } },
        "required": ["question"],
        "additionalProperties": false
      }
    }
  },
  "required": ["items"],
  "additionalProperties": false
}
```

Gemini reçoit ce schéma et **contraint sa génération** pour le respecter : les bons champs, les bons types, la bonne taille de tableau. Pas de texte autour, pas de ` ```json `.

**Limite importante :** les règles écrites avec `.refine(...)` dans Zod sont du **code** (une fonction), pas une forme. Elles ne peuvent pas être traduites en JSON Schema et sont simplement **ignorées** par `toJSONSchema`. Pour les questions, ça concerne :

- « la réponse doit apparaître dans les options » ;
- « les options doivent toutes être différentes » ;
- « exactement une question par topic » (grammaire) ;
- « chaque passage de lecture doit être différent ».

Gemini ne voit jamais ces règles via le schéma. C'est le **prompt** qui les lui demande en texte, et c'est `parseReply` (le `safeParse`) qui les **vérifie** au retour. C'est pour ça que les deux existent : le schéma JSON guide la forme, la validation Zod vérifie tout.

(Vérifié avec Zod 4.6.7, la version du projet : `.length(5)` devient bien `minItems/maxItems: 5`, et les `.refine` disparaissent.)

---

## 8. `unreachable` et `isRetryable` : les erreurs réseau et HTTP

```ts
function unreachable(error: Error): never {
  throw new LlmError(`Gemini unreachable: ${error.message}`, true, "unreachable");
}
```

Elle est appelée quand on n'a **aucune réponse** : pas de réseau, timeout, connexion coupée. Elle est **retryable** : le réseau peut revenir une seconde plus tard.
Elle renvoie `never` : elle ne termine jamais normalement, elle lance toujours. C'est ce qui permet de l'utiliser dans `.catch(...)` sans changer le type du résultat (voir 6.2).

```ts
function isRetryable(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}
```

| Statut                | Sens                                              | Réessayer ?                                                 |
| --------------------- | ------------------------------------------------- | ----------------------------------------------------------- |
| 408                   | Request Timeout (le serveur a trop attendu)       | oui, c'est temporaire                                       |
| 429                   | Too Many Requests (quota de la minute ou du jour) | oui, ça se libère (sauf le quota du jour, voir `httpError`) |
| 500, 502, 503, 504... | Panne côté Google                                 | oui, souvent temporaire                                     |
| 400                   | Bad Request (notre requête est mal formée)        | non, elle sera mal formée à l'identique                     |
| 401 / 403             | Clé invalide ou sans droits                       | non                                                         |
| 404                   | Modèle inconnu (faute de frappe dans `LLM_MODEL`) | non                                                         |

Le commentaire d'origine résume : _« Rate limits, timeouts and server faults pass; any other status fails the same way twice. »_

```ts
function httpError(status: number, body: string): LlmError {
  const message = `Gemini ${status}: ${body}`;
  if (status !== 429) return new LlmError(message, isRetryable(status), "http_error");
  const quota = quotaRefusal(body);
  return new LlmError(message, quota.scope !== "day", "rate_limited", quota);
}
```

`send` et `stream` construisent leur erreur HTTP avec `httpError`. Un 429 est toujours `rate_limited`, quel que soit le quota : les métriques et l'alerte `LlmErrorRateHigh` comptent les deux comme un seul. Il porte aussi `quota`, le quatrième argument du constructeur de `LlmError`, pour que la discussion puisse dire « demain » au lieu de « dans une minute » (`llm.quotaExhausted` au lieu de `llm.rateLimited`). Le quota du jour n'est pas retryable : un deuxième essai un instant plus tard reçoit le même refus, pendant des heures.

`quotaRefusal(body)` lit le corps du 429. Google y met une liste `error.details`, chaque élément nommé par son `@type` :

- un `QuotaFailure`, dont les `violations` nomment chaque quota dépassé par un `quotaId`, par exemple `GenerateRequestsPerDayPerProjectPerModel-FreeTier` (le 429 d'une clé gratuite le 2026-11-27, après ses 20 requêtes du jour) ;
- un `RetryInfo`, dont le `retryDelay` dit combien de secondes attendre, en texte : `"48933s"` (environ 13,6 heures : le quota du jour se remet à zéro à minuit, heure du Pacifique).

Pour lire ce corps, le fichier déclare deux types juste au-dessus de `quotaRefusal` : `GoogleError` (`{ error?: { details?: unknown } }`) et `GoogleErrorDetail` (un élément de `details`, avec `@type`, `violations` et `retryDelay`, tous `unknown`). Comme pour `GeminiReply`, tout est optionnel, parce que ce JSON vient de l'extérieur.

Elle renvoie `{ scope, retryAfterS }` : `scope` vaut `'day'` si un `quotaId` contient `PerDay`, sinon `'minute'` ; `retryAfterS` est le délai arrondi au-dessus (`"21.5s"` donne 22), ou `null` sans `RetryInfo` ou au-delà de deux jours (`MAX_RETRY_AFTER_S` : un délai plus long vient d'un corps cassé, et donnerait une date que JavaScript ne sait pas écrire). Un corps qui n'est pas du JSON donne `{ scope: 'minute', retryAfterS: null }` ; un corps sans `QuotaFailure` donne `scope: 'minute'`, avec le `retryDelay` s'il y en a un : la supposition la plus douce. Elle ne lance jamais d'erreur : chaque champ est lu comme `unknown` et vérifié (`Array.isArray` pour une liste, `typeof` pour un texte), parce qu'elle tourne pendant qu'une erreur se construit, et une `TypeError` à cet endroit cacherait le refus de Google. `String(...)` ne suffirait pas : il lance une erreur sur un objet comme `{"toString": 1}`, et le JSON peut en contenir un.

---

## 9. `replyText` : extraire la réponse du modèle

```ts
function replyText(reply: GeminiReply): string {
  const blocked = reply.promptFeedback?.blockReason;
  if (blocked) throw new LlmError(`Gemini blocked the prompt: ${blocked}`, false, "blocked");

  const candidate = reply.candidates?.[0];
  if (candidate?.finishReason !== "STOP") {
    const reason = candidate ? (candidate.finishReason ?? "no finish reason") : "no candidate";
    throw new LlmError(`Gemini stopped early: ${reason}`, false, "incomplete");
  }
  return answerText(candidate);
}

function answerText(candidate: NonNullable<GeminiReply["candidates"]>[number] | undefined): string {
  return (candidate?.content?.parts ?? [])
    .filter((part) => !part.thought)
    .map((part) => part.text)
    .join("");
}
```

### Étape 1 : prompt bloqué

Si `promptFeedback.blockReason` existe, Google a refusé le prompt **avant** de générer quoi que ce soit. **Pas retryable** : le même prompt sera bloqué de la même façon.

### Étape 2 : réponse incomplète

- `reply.candidates?.[0]` : le premier candidat, ou `undefined` si la liste manque. La syntaxe `?.[0]` est l'optional chaining appliqué à un index de tableau.
- `candidate?.finishReason !== 'STOP'` couvre **trois cas d'un coup** :
  - pas de candidat du tout → `candidate?.finishReason` vaut `undefined`, qui est différent de `'STOP'` ;
  - un candidat sans `finishReason` → `undefined`, différent de `'STOP'` ;
  - un candidat arrêté pour une autre raison (`MAX_TOKENS`, `SAFETY`...).
- Le message distingue ces cas avec un ternaire imbriqué : s'il y a un candidat, on affiche sa raison (ou `no finish reason`) ; sinon `no candidate`.
- **Pas retryable** : une réponse coupée par `MAX_TOKENS` sera trop longue à nouveau ; une réponse bloquée par `SAFETY` le sera encore.

### Étape 3 : rassembler le texte, avec `answerText`

Le texte est rassemblé par `answerText`, une fonction à part, parce que `stream` en a besoin aussi, pour chaque événement (section 6b). Elle accepte un candidat `undefined` et renvoie alors `""` : un événement en flux peut ne porter que les compteurs de tokens. D'où le `?.` sur `candidate`. (Dans `replyText`, après le `if`, le candidat existe forcément : sinon on aurait lancé une erreur.)

Puis une chaîne de méthodes de tableau :

| Méthode                            | Ce qu'elle fait ici                                              |
| ---------------------------------- | ---------------------------------------------------------------- |
| `candidate?.content?.parts ?? []`  | les morceaux, ou un tableau vide s'il n'y en a pas               |
| `.filter((part) => !part.thought)` | garde seulement les morceaux qui **ne sont pas** du raisonnement |
| `.map((part) => part.text)`        | transforme chaque morceau en son texte (`string` ou `undefined`) |
| `.join('')`                        | colle tout bout à bout, sans séparateur                          |

`.join` écrit `undefined` comme une chaîne vide, donc un morceau sans texte ne casse rien.

**Pourquoi filtrer `thought` ?** Les modèles « thinking » peuvent renvoyer leur raisonnement dans des morceaux à part, marqués `thought: true`. Ce n'est pas du JSON de réponse : si on le collait au reste, le `JSON.parse` échouerait.

---

## 10. `parseReply` : valider la réponse

```ts
function parseReply<S extends z.ZodType>(schema: S, text: string): z.output<S> {
  const result = schema.safeParse(parseJson(text, "reply"));
  if (!result.success) throw new LlmError(z.prettifyError(result.error), true, "invalid");
  return result.data;
}
```

- Générique `<S>` : comme `generateStructured`, le type de retour vient du schéma passé.
- `parseJson(text, 'reply')` : le texte du modèle en objet (ou une `LlmError` si ce n'est pas du JSON).
- `schema.safeParse(...)` : la validation Zod. `safeParse` **ne lance jamais**, il renvoie un objet :
  - `{ success: true, data }` : `data` est la valeur validée, typée `z.output<S>` ;
  - `{ success: false, error }` : `error` décrit ce qui ne va pas.
    (À l'inverse, `schema.parse(...)` lancerait directement une `ZodError`. On préfère `safeParse` pour lancer **notre** `LlmError`.)
- `z.prettifyError(result.error)` : transforme l'erreur Zod en texte lisible pour les logs, par exemple :
  ```
  ✖ answer must appear verbatim in options
    → at items[3].answer
  ```
- **Retryable** : le modèle ne répond jamais deux fois exactement pareil (la génération est aléatoire, on parle d'_échantillonnage_). Une réponse mal formée peut donc être correcte au deuxième essai.

C'est ici que sont vérifiées les règles `.refine` que Gemini n'a pas reçues via le schéma (voir section 7).

---

## 11. `parseJson` : un `JSON.parse` qui lance la bonne erreur

```ts
function parseJson(text: string, what: "response" | "reply"): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new LlmError(`Gemini ${what} is not JSON: ${text.slice(0, 200)}`, true, "invalid");
  }
}
```

- `JSON.parse` lance une `SyntaxError` si le texte n'est pas du JSON valide. On la transforme en `LlmError`, pour que le service de stock sache quoi faire.
- `what: 'response' | 'reply'` : seulement deux valeurs possibles. Le message dit **quel** texte a échoué :
  - `'response'` : le corps HTTP de Google (section 6.5), ou un événement d'une réponse en flux (section 6b) ;
  - `'reply'` : le texte écrit par le modèle (section 10).
- `catch {` sans `(error)` : on n'a pas besoin de l'erreur d'origine, la syntaxe permet de l'omettre.
- `text.slice(0, 200)` : seulement les 200 premiers caractères, pour ne pas inonder les logs.
- Renvoie `unknown`, pas `any` : l'appelant **doit** vérifier ou convertir avant d'utiliser la valeur. `any` désactiverait toute vérification de TypeScript, `unknown` force à être prudent.
- **Retryable dans les deux cas.** Pour `'reply'`, même raison que `parseReply`. Pour `'response'`, un statut 200 dont le corps n'est pas du JSON vient presque toujours d'un **proxy** sur le chemin qui renvoie sa propre page d'erreur HTML : c'est temporaire.

---

## 12. Tableau récapitulatif de toutes les erreurs

| Situation                                                   | Où                              | Message                            | Retryable | Raison (`reason`) |
| ----------------------------------------------------------- | ------------------------------- | ---------------------------------- | --------- | ----------------- |
| Pas de réseau, DNS, timeout, connexion coupée               | `unreachable`                   | `Gemini unreachable: ...`          | **oui**   | `unreachable`     |
| Statut 429, quota de la minute (ou aucun quota nommé)       | `send`/`stream` + `httpError`   | `Gemini 429: ...`                  | **oui**   | `rate_limited`    |
| Statut 429, quota du jour                                   | `send`/`stream` + `httpError`   | `Gemini 429: ...`                  | non       | `rate_limited`    |
| Statut 408, 5xx                                             | `send`/`stream` + `isRetryable` | `Gemini 503: ...`                  | **oui**   | `http_error`      |
| Autre statut non 2xx (400, 401, 403, 404...)                | `send`/`stream` + `isRetryable` | `Gemini 400: ...`                  | non       | `http_error`      |
| Corps HTTP qui n'est pas du JSON                            | `parseJson(..., 'response')`    | `Gemini response is not JSON: ...` | **oui**   | `invalid`         |
| Prompt bloqué                                               | `replyText`, `stream`           | `Gemini blocked the prompt: ...`   | non       | `blocked`         |
| Pas de candidat, ou arrêt autre que `STOP`                  | `replyText`                     | `Gemini stopped early: ...`        | non       | `incomplete`      |
| Texte du modèle qui n'est pas du JSON                       | `parseJson(..., 'reply')`       | `Gemini reply is not JSON: ...`    | **oui**   | `invalid`         |
| JSON qui ne respecte pas le schéma                          | `parseReply`                    | message de `z.prettifyError`       | **oui**   | `invalid`         |
| En flux : arrêt par un filtre (`FILTERED`)                  | `stream`                        | `Gemini stopped early: SAFETY`     | non       | `blocked`         |
| En flux : autre arrêt que `STOP`, ou pas de `STOP` à la fin | `stream`                        | `Gemini stopped early: ...`        | non       | `incomplete`      |
| En flux : aucun texte reçu                                  | `stream`                        | `Gemini sent an empty answer`      | non       | `incomplete`      |

### `LlmFailure` : la raison d'un échec

Chaque `LlmError` porte, en plus du message et de `retryable`, une raison : le troisième argument du constructeur, lu ensuite dans `error.reason`. Son type, `LlmFailure` (dans `llm.provider.ts`), est une liste fixe de mots : `unreachable`, `rate_limited`, `http_error`, `blocked`, `incomplete`, `invalid`, et `disabled`, que seuls la fixture et `DisabledProvider` utilisent. Un 429 a un quatrième argument, `quota` (`{ scope, retryAfterS }`, section 8), que les métriques ignorent et que la discussion lit pour choisir son code d'erreur. Le message est écrit pour un humain et change à chaque erreur ; la raison, elle, ne prend que ces valeurs, parce que les métriques comptent les échecs par raison (section 6.0) et qu'un texte libre créerait une série par message.

Un apprenant qui ferme la page pendant un flux ne donne pas de `LlmError` : `stream` laisse passer l'`AbortError`, et aucune issue n'est comptée.

Ce que fait ensuite `QuestionStockService` :

- retryable → **un** deuxième essai ;
- pas retryable, ou deuxième essai raté → la cellule est marquée en échec et laissée tranquille 10 minutes.

---

## 13. Ce qui a changé depuis la PR #69

| Aspect                         | Avant (#69)                                                               | Maintenant                                                                                |
| ------------------------------ | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Construction                   | `@Injectable()`, reçoit `ConfigService`, lit le `.env` à **chaque appel** | Pas d'`@Injectable()`, reçoit `{ apiKey, model }` une fois, via la factory                |
| Clé manquante                  | Erreur au **premier appel**                                               | Erreur au **démarrage** (dans la factory)                                                 |
| Modèle par défaut              | `gemini-3.1-flash-lite`, écrit dans le provider                           | `gemini-3.6-flash`, écrit dans la factory                                                 |
| Clé API                        | Dans l'URL (`?key=...`)                                                   | Dans un header (`x-goog-api-key`)                                                         |
| Signature                      | `generateStructured<T>(prompt: { system?, user }): Promise<T>`            | `generateStructured<S>(request: { purpose, system, user, schema }): Promise<z.output<S>>` |
| Type de retour                 | Choisi par l'appelant, **jamais vérifié** (un cast)                       | Déduit du schéma, **validé** par Zod                                                      |
| Format JSON                    | Seulement `responseMimeType: 'application/json'`                          | En plus, `responseJsonSchema` : Gemini suit la forme exacte                               |
| Nettoyage du texte             | Retirait à la main les ` ```json ` autour                                 | Inutile : la forme est contrainte par le schéma                                           |
| Lecture de la réponse          | `candidates[0].content.parts[0].text`, seulement le premier morceau       | Tous les morceaux sauf le raisonnement (`thought`), collés ensemble                       |
| Prompt bloqué / réponse coupée | Non détecté : on parsait ce qu'il y avait, ou « no response text »        | Détecté et signalé clairement, pas retryable                                              |
| Erreurs                        | Des `Error` simples ; le service réessayait **tout** une fois             | Des `LlmError` avec `retryable` ; le service ne réessaie que ce qui peut marcher          |
| Validation                     | Faite par le service (`safeParse` dans `questions-generation.service.ts`) | Faite par le provider (`parseReply`)                                                      |
| Logs                           | Aucun dans le provider                                                    | Tokens entrée / sortie / raisonnement / total et durée, avec le `purpose`                 |
| Métriques                      | Aucune                                                                    | Appels par issue, durée et tokens, pour Prometheus (#129)                                 |
| `system`                       | Optionnel                                                                 | Obligatoire                                                                               |

L'idée générale : **le provider est devenu une boîte noire fiable**. Il reçoit une requête et un schéma, et il renvoie soit des données valides et typées, soit une `LlmError` qui dit si on peut réessayer. Le code qui l'utilise n'a plus besoin de connaître Gemini, HTTP, ni la forme de la réponse de Google.

---

## 14. Mini-glossaire

| Terme                     | Sens                                                                                            |
| ------------------------- | ----------------------------------------------------------------------------------------------- |
| `fetch`                   | Fonction standard pour faire une requête HTTP. Renvoie une `Promise<Response>`.                 |
| `Response.ok`             | `true` si le statut HTTP est entre 200 et 299.                                                  |
| `AbortSignal.timeout(ms)` | Un signal qui annule la requête au bout de `ms` millisecondes.                                  |
| header                    | Une information envoyée avec la requête HTTP, à côté du corps (clé, type de contenu...).        |
| token                     | Un morceau de mot. Les LLM comptent (et facturent) en tokens.                                   |
| `unknown`                 | « Type inconnu » : il faut vérifier avant de s'en servir. Plus sûr que `any`.                   |
| `as X`                    | Assertion de type : « fais-moi confiance, c'est un X ». Ne vérifie rien à l'exécution.          |
| `?.`                      | Optional chaining : renvoie `undefined` au lieu de planter si la gauche est `null`/`undefined`. |
| `??`                      | Nullish coalescing : valeur de secours si la gauche est `null`/`undefined`.                     |
| `never`                   | Type d'une fonction qui ne termine jamais normalement (elle lance toujours).                    |
| narrowing                 | TypeScript réduit un type après une vérification (`if (!x) throw` → ensuite `x` est défini).    |
| JSON Schema               | Format standard qui décrit la forme d'un JSON.                                                  |
| `safeParse`               | Validation Zod qui ne lance pas : renvoie `{ success, data }` ou `{ success, error }`.          |
