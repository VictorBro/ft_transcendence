# La fenêtre de discussion : poser une question au tuteur dans le navigateur

> PR concernées : **#205** (issue #151, « discussion window », 5 commits, tous de moi) et **#241** (issue #239, une ligne de commentaire dans le composant, voir [component.md](component.md), section 3.12).
> Fichiers à moi : [discussion-client.ts](../../../../apps/web/lib/lesson/discussion-client.ts) et son test, [discussion.tsx](../../../../apps/web/components/lesson/discussion.tsx), [discussion.spec.ts](../../../../e2e/tests/discussion.spec.ts), et le branchement dans [player.tsx](<../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/[id]/play/player.tsx>).
> **Pas à moi** : le rendu Markdown des réponses (`TutorAnswer`, Endrit, #214, voir [../../endrit/tutor-and-voice/README.md](../../endrit/tutor-and-voice/README.md)) ; les trois points « le tuteur réfléchit » (`TutorThinking`, `isThinking`, Victor, #237) ; le lecteur de leçon lui-même (Bastian, #192) ; le garde-fou du `Makefile` contre un vrai LLM pendant les tests (Victor, #237).
> Le côté serveur (la route, les limites, le prompt, Gemini) est aussi à moi (#201), mais il est expliqué dans [../discussion-api/README.md](../discussion-api/README.md).
> Module du sujet : Major « Complete LLM interface », [../../../modules/llm-interface.md](../../../modules/llm-interface.md) (les lignes « Streaming », « Stopping a stream » et « Error handling », côté navigateur).

## 1. À quoi ça sert

Avant l'examen de chaque leçon, il y a une page « Demande au tuteur. ». L'apprenant y pose une question sur la leçon. La réponse s'affiche **petit à petit**, pendant que le modèle l'écrit, comme dans un chat.

Avant #205, cette page était vide : elle affichait juste « La discussion arrive bientôt ici ». L'API savait déjà répondre (ma PR #201), mais rien dans le navigateur ne l'appelait.

Mon code fait quatre choses :

1. **Envoyer** la question à l'API, avec les derniers échanges (le serveur ne garde rien en mémoire).
2. **Lire la réponse morceau par morceau** et l'afficher à chaque morceau.
3. **Arrêter** une réponse en cours (bouton « Arrêter », ou quand on quitte la page).
4. **Expliquer chaque échec** dans la langue de l'apprenant : limite dépassée (avec un compte à rebours), tuteur en panne, réponse coupée au milieu (avec un bouton « Réessayer »).

Sans ce code, l'apprenant attendrait la réponse entière devant un écran vide, ne pourrait pas l'arrêter, et verrait un code d'erreur brut.

### Mots techniques

| Mot | Explication simple |
|---|---|
| **Streaming** | Recevoir une réponse par petits morceaux, au lieu de tout d'un coup à la fin. Comme regarder quelqu'un écrire au tableau. |
| **SSE** (Server-Sent Events) | Un format texte très simple pour envoyer des petits messages sur **une seule** réponse HTTP qui reste ouverte. Chaque message s'appelle un **événement**. |
| **Événement** | Deux lignes (`event: nom` puis `data: {...}`) suivies d'une **ligne vide**. La ligne vide dit « l'événement est fini ». |
| **`fetch`** | La fonction du navigateur pour faire une requête HTTP depuis du JavaScript. |
| **`response.body`** | Le corps de la réponse, sous forme de **flux** : on peut le lire au fur et à mesure qu'il arrive. |
| **Reader** | L'objet qui lit le flux. Chaque `reader.read()` donne le prochain paquet d'octets, ou dit « c'est fini » (`done`). |
| **`TextDecoder`** | Transforme des octets en texte (UTF-8). |
| **Tampon** (`buffer`) | Une chaîne où je garde le texte reçu mais pas encore traité, en attendant la suite. |
| **`AbortController`** | Un interrupteur. `controller.abort()` annule la requête qui a reçu son `signal`. |
| **`EventSource`** | L'outil tout fait du navigateur pour lire du SSE. Je ne l'utilise pas (voir 3.2). |
| **Heartbeat** | Une ligne `: heartbeat` que le serveur envoie toutes les 15 secondes pour que la connexion ne soit pas fermée. Elle ne contient rien d'utile. |
| **Composant client** | Un composant React marqué `'use client'` : son code tourne dans le navigateur, il peut garder un état et réagir aux clics. |
| **État** (`useState`) | Une valeur que React garde entre deux affichages. Quand elle change, React redessine le composant. |
| **`useRef`** | Une boîte qui garde une valeur **sans** redessiner quand elle change. |
| **Fixture** | Un faux tuteur, dans l'API, qui donne toujours la même réponse. Pas de réseau, pas de clé, pas de facture. |
| **Zod** | La bibliothèque qui vérifie qu'un objet a la bonne forme. Le même schéma sert au navigateur et à l'API. |

## 2. Les fichiers

| Fichier | Rôle | Auteur |
|---|---|---|
| [discussion-client.ts](../../../../apps/web/lib/lesson/discussion-client.ts) | `sendDiscussion` : l'appel `fetch`, la lecture du flux, le découpage en événements, le résultat. `readEvent` : lit un événement. | moi (#205). `isThinking`, à la fin du fichier, est de Victor (#237) |
| [discussion-client.test.ts](../../../../apps/web/lib/lesson/discussion-client.test.ts) | Tests unitaires du lecteur de flux, avec un faux `fetch`. | moi (#205) pour `sendDiscussion` ; le bloc `isThinking` est de Victor (#237) |
| [discussion.tsx](../../../../apps/web/components/lesson/discussion.tsx) | Le composant `Discussion` : questions suggérées, zone de texte, Envoyer / Arrêter, affichage progressif, erreurs, compte à rebours. | moi (#205, puis #241 pour un commentaire), retouché par Endrit (#214, Markdown) et Victor (#237, les trois points) |
| [tutor-answer.tsx](../../../../apps/web/components/lesson/tutor-answer.tsx) | `TutorAnswer` (dessine le Markdown) et `TutorThinking` (les trois points). | **pas à moi** : Endrit (#214) et Victor (#237) |
| [discussion.test.tsx](../../../../apps/web/components/lesson/discussion.test.tsx) | Un test du composant avant tout message. | **pas à moi** : Victor (#237) |
| [player.tsx](<../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/[id]/play/player.tsx>) | Le lecteur de leçon. J'y ai branché `<Discussion>` sur la page de discussion, le bouton « Passer à l'examen » et une phrase sous la page. | Bastian (#192, #197) ; mes lignes dans #205 ; Endrit ensuite (#203) |
| [copy.ts](../../../../packages/shared/src/lessons/player/copy.ts) | Les textes fixes du lecteur. J'ai changé le titre de la page : « Ask the tutor. », « Demande au tuteur. », « Frag den Tutor. ». | Bastian (#174, #175) ; ma ligne dans #205 ; Endrit (#208, une autre ligne) |
| [plan.test.ts](../../../../packages/shared/src/lessons/player/plan.test.ts) | Test du plan de leçon. J'ai adapté une ligne au nouveau titre. | Bastian ; une ligne à moi (#205) |
| `apps/web/messages/{en,fr,de}.json` | 15 textes de la fenêtre, dans le groupe `Lesson` (voir [component.md](component.md), section 3.11). | moi (#205) pour ces 15 clés ; `tutorThinking` est de Victor (#237). Voir [../i18n/README.md](../i18n/README.md) |
| `apps/web/lib/legal/content/{en,fr,de}.ts` | La politique de confidentialité et les conditions disent que le tuteur passe par Google Gemini. | moi (#205) pour la première version ; Endrit l'a largement réécrite (#206). Voir [../legal-pages/README.md](../legal-pages/README.md) |
| [discussion.spec.ts](../../../../e2e/tests/discussion.spec.ts) | Les tests dans un vrai navigateur. | moi (#205), retouché par Victor (#210, #237) |
| [console-guard.ts](../../../../e2e/support/console-guard.ts) | J'y ai ajouté `isExpectedRefusal`. Le reste (`watchConsole`...) n'est pas à moi. | Victor, Bastian ; ma fonction dans #205 |
| [signup-budget.ts](../../../../e2e/support/signup-budget.ts) | J'y ai ajouté le budget `DISCUSSIONS` et `discussionSlot`. Le mécanisme de file d'attente (`waitForBudget`) existait déjà. | Bastian, Victor ; mes lignes dans #205 |
| [lesson-play.ts](../../../../e2e/support/lesson-play.ts) | Le robot qui joue une leçon. Une ligne : il reconnaît le bouton « Continue to the exam ». | Bastian, Endrit ; une ligne à moi (#205) |
| [Makefile](../../../../Makefile) | Dans la cible `playwright`, j'ai fait lire les deux limites `LLM_DISCUSSION_*` depuis le conteneur de l'API. | équipe ; mes lignes dans #205. Le refus d'un vrai LLM est de Victor (#237) |

Tout ce qui est « retouché par » apparaît quand même à mon nom dans `git log` pour le commit `d5119d9`, parce que les PR sont squashées. À l'inverse, `isThinking` est dans **mon** fichier mais n'est pas de moi.

### Diagramme des fichiers et dépendances

```mermaid
flowchart LR
  PLAYER["player.tsx (LessonPlayer) - Bastian, mon branchement"]
  DISC["discussion.tsx (Discussion)"]
  CLIENT["discussion-client.ts (sendDiscussion, readEvent)"]
  TA["tutor-answer.tsx (TutorAnswer, TutorThinking) - Endrit, Victor"]
  SHARED["@ft/shared (LessonDiscussionSchema, DISCUSSION_LIMITS)"]
  ERR["error-message.ts (useErrorMessage)"]
  MSG["messages/en, fr, de .json (Lesson, Errors)"]
  APICL["api-client.ts (readCode)"]
  API["API : POST /api/courses/:lang/lessons/:id/discussion"]
  UT["discussion-client.test.ts"]
  E2E["e2e/tests/discussion.spec.ts"]

  PLAYER -->|"affiche sur la page discussion"| DISC
  DISC -->|"envoie, reçoit les morceaux"| CLIENT
  DISC -->|"vérifie le message"| SHARED
  DISC -->|"code d'erreur vers phrase"| ERR
  DISC -->|"dessine la réponse"| TA
  ERR --> MSG
  DISC --> MSG
  CLIENT -->|"lit le code d'un refus"| APICL
  CLIENT -->|"fetch + lecture du flux"| API
  UT --> CLIENT
  E2E -->|"vrai navigateur"| PLAYER
```

## 3. Le code, morceau par morceau

### 3.1 Le contrat avec l'API (ce que j'envoie, ce que je reçois)

Le détail est dans [../discussion-api/README.md](../discussion-api/README.md). Ce que le navigateur doit savoir :

- **Route** : `POST /api/courses/:lang/lessons/:id/discussion`.
- **Corps** (JSON) : `{ attemptId, message, history }`. `history` est la liste des échanges précédents, chacun `{ role: 'user' | 'assistant', text }`.
- **Refus avant le flux** : une réponse JSON normale, avec un statut (`400`, `401`, `404`, `409`, `429`) et un code dans `message`. Pour un `429`, il y a aussi `retryAfter` (les secondes à attendre).
- **Sinon** : un `200` en `text/event-stream`, puis des événements :

```text
event: delta
data: {"text":"…"}

event: done
data: {}
```

À la place de `done`, il peut y avoir `event: error` avec `data: {"code":"llm.…"}`. Et de temps en temps une ligne `: heartbeat`.

Idée importante : une fois le `200` parti, le statut HTTP ne peut plus changer. Donc une panne **avant** le flux est un statut HTTP, et une panne **pendant** le flux est un événement `error`. Mon code doit gérer les deux.

### 3.2 `sendDiscussion` : l'envoi avec `fetch`

```ts
export async function sendDiscussion(
  lang: Language,
  id: string,
  body: LessonDiscussionInput,
  onText: (text: string) => void,
  signal: AbortSignal,
): Promise<DiscussionResult> {
  // Read before the stream and after it: a connection cut on either side.
  const cut: DiscussionResult = { ok: false, code: 'network.unreachable', status: 0 };
  let response: Response;
  try {
    response = await fetch(`/api/courses/${lang}/lessons/${id}/discussion`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
      body: JSON.stringify(body),
      signal,
    });
  } catch {
    return cut;
  }
```

- La fonction reçoit deux choses en plus du message : `onText`, une fonction appelée **à chaque morceau** de texte, et `signal`, l'interrupteur pour arrêter.
- Elle renvoie un `DiscussionResult` : soit `{ ok: true }`, soit `{ ok: false, code, status, retryAfter? }`. Elle ne lance **jamais** d'exception : le composant n'a qu'un résultat à regarder.
- `credentials: 'same-origin'` : le navigateur joint le cookie de session, donc l'API sait qui parle.
- `cut` est le résultat « la connexion a été coupée » : code `network.unreachable`, statut `0`. Je le prépare une fois et je le renvoie à trois endroits (échec de `fetch`, flux fini sans `done`, erreur pendant la lecture).

**Pourquoi `fetch` et pas `EventSource` ?** `EventSource` ne sait faire que des requêtes `GET`, sans corps. Or je dois envoyer un `POST` avec la question et l'historique en JSON. Deux autres raisons vont dans le même sens : `EventSource` ne donne pas le statut ni le corps JSON d'un refus (j'en ai besoin pour le `429` et son `retryAfter`), et il se reconnecte tout seul, ce qui reposerait la question au modèle sans que l'apprenant le demande. Donc `fetch`, et je lis le corps à la main.

### 3.3 Un refus avant le flux

```ts
  // Refused before the stream: the usual JSON error.
  if (!response.ok || response.body === null) {
    const json: unknown = await response.json().catch(() => null);
    const retryAfter = (json as { retryAfter?: unknown } | null)?.retryAfter;
    return {
      ok: false,
      code: readCode(json) ?? 'server.unexpected',
      status: response.status,
      ...(typeof retryAfter === 'number' ? { retryAfter } : {}),
    };
  }
```

- `response.ok` est faux pour tout statut hors 200-299. Dans ce cas l'API a répondu en JSON, comme pour n'importe quelle route.
- `readCode` (dans [api-client.ts](../../../../apps/web/lib/api/api-client.ts), de Bastian, #57) lit le champ `message` : c'est là que l'API met son code (`attempt.stale`, `llm.tooManyMessages`...).
- `.catch(() => null)` : si le corps n'est pas du JSON (par exemple un `502` d'un proxy qui dit « Bad gateway »), je ne plante pas. Le code devient `server.unexpected`.
- `retryAfter` n'est ajouté que si c'est bien un nombre.

### 3.4 Lire le flux : reader, `TextDecoder`, tampon

```ts
  const reader = response.body.getReader();
  // stream: a character cut between two pieces of the body waits for the rest.
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return cut;
      buffer += decoder.decode(value, { stream: true });
      // A piece of the body can end in the middle of an event: the rest waits for the next one.
      let end: number;
      while ((end = buffer.indexOf('\n\n')) >= 0) {
        const event = readEvent(buffer.slice(0, end));
        buffer = buffer.slice(end + 2);
        if (event === null) continue;
        if (event.name === 'delta') onText(String(event.data.text ?? ''));
        else if (event.name === 'done') return { ok: true };
        else if (event.name === 'error') {
          return { ok: false, code: String(event.data.code ?? 'unknown'), status: response.status };
        }
      }
    }
  } catch {
    // Stop, or the connection dropped while reading.
    return cut;
  } finally {
    // Closes the response when we leave before its end; nothing to do after it.
    reader.cancel().catch(() => undefined);
  }
```

C'est le cœur de ma partie. Étape par étape :

1. `response.body.getReader()` me donne un lecteur. `await reader.read()` attend le prochain paquet d'octets (`value`). Quand il n'y a plus rien, `done` vaut `true`.
2. `decoder.decode(value, { stream: true })` transforme les octets en texte. L'option `stream: true` est importante : une lettre comme « é » fait **deux octets**. Si le réseau coupe entre les deux, le décodeur garde le premier et attend le second, au lieu d'afficher un caractère cassé.
3. J'ajoute le texte au `buffer`.
4. Je cherche `'\n\n'` dans le tampon : une ligne vide, donc la fin d'un événement. Tant que j'en trouve une, je coupe l'événement (`slice(0, end)`), je l'enlève du tampon (`slice(end + 2)`), et je le traite.
5. Ce qui reste dans le tampon est un événement **incomplet**. Il attend le prochain `read()`.

**Pourquoi un tampon ?** Le réseau ne respecte pas mes événements. Un paquet peut contenir un événement et demi, ou s'arrêter au milieu du mot `delta`. Image : je reçois une lettre par bouts de papier déchirés. Je les colle bout à bout, et je ne lis une phrase que quand je vois son point final (ici la ligne vide).

Selon le nom de l'événement :

- `delta` : j'appelle `onText` avec le texte. Le composant l'affiche tout de suite.
- `done` : la réponse est complète, je renvoie `{ ok: true }`.
- `error` : je renvoie le code. Le statut reste `200`, puisque le flux était ouvert. Les morceaux déjà donnés à `onText` restent affichés.
- un heartbeat : `readEvent` renvoie `null`, je passe au suivant.

Trois autres fins possibles :

- `done` du **lecteur** (le corps est fini) sans avoir vu l'événement `done` : la connexion a été coupée en route. Je renvoie `cut`. Je ne fais pas confiance à une réponse qui s'arrête sans dire qu'elle a fini.
- `reader.read()` lance une erreur : c'est le bouton Arrêter (le `signal`) ou le réseau qui tombe. `catch` renvoie `cut`.
- `finally` : dans tous les cas je fais `reader.cancel()`. Si je sors avant la fin (événement `error`, par exemple), ça ferme la réponse proprement.

### 3.5 `readEvent` : lire un événement

```ts
function readEvent(block: string): { name: string; data: Record<string, unknown> } | null {
  let name = '';
  let data = '';
  for (const line of block.split('\n')) {
    if (line.startsWith('event: ')) name = line.slice('event: '.length);
    else if (line.startsWith('data: ')) data = line.slice('data: '.length);
  }
  if (name === '') return null;
  try {
    return { name, data: JSON.parse(data) as Record<string, unknown> };
  } catch {
    return { name, data: {} };
  }
}
```

Un bloc, c'est quelques lignes. Je garde ce qui suit `event: ` et ce qui suit `data: `. Un bloc sans nom (le heartbeat `: heartbeat`) donne `null`. Si le `data` n'est pas du JSON valide, je renvoie un objet vide plutôt que de planter. Ce n'est pas un lecteur SSE complet : il lit seulement la forme que **notre** API écrit (une ligne `event`, une ligne `data`).

### 3.6 à 3.12 Le composant `Discussion`

La suite est dans [component.md](component.md) : l'état React du composant (3.6), `ask` (3.7), les quatre façons de finir un message (3.8), le bouton Arrêter (3.9), le compte à rebours du `429` (3.10), l'affichage, le branchement dans le lecteur et les textes (3.11), et ce qui a changé depuis #205 (3.12).

## 4. Diagrammes

### 4.1 Séquence : une question, de l'envoi au dernier mot

```mermaid
sequenceDiagram
  autonumber
  participant L as Apprenant
  participant D as Discussion (discussion.tsx)
  participant C as sendDiscussion (discussion-client.ts)
  participant A as API (DiscussionController)

  L->>D: clique sur Envoyer
  D->>D: LessonDiscussionSchema.safeParse (message + 10 derniers tours)
  D->>D: setAsking (answer vide), nouvel AbortController
  D->>C: sendDiscussion(lang, id, body, onText, signal)
  C->>A: POST /api/courses/fr/lessons/fr-subject-pronouns/discussion
  alt refus avant le flux
    A-->>C: 409 ou 429 en JSON (code dans message, retryAfter)
    C-->>D: ok false, code, status, retryAfter
    D-->>L: relit la tentative (409) ou compte à rebours (429)
  else flux ouvert
    A-->>C: 200 text/event-stream
    loop chaque paquet du réseau
      A-->>C: octets (un ou plusieurs événements, parfois coupés)
      C->>C: decode, ajoute au tampon, coupe à chaque ligne vide
      C->>D: onText(texte) pour chaque delta
      D-->>L: setAsking, le texte s'allonge à l'écran
    end
    alt événement done
      A-->>C: event done
      C-->>D: ok true
      D->>D: range question et réponse dans turns
    else événement error
      A-->>C: event error avec un code llm
      C-->>D: ok false, code, status 200
      D-->>L: réponse en gris avec trois points, phrase d'erreur, Réessayer
    end
  end
```

### 4.2 Décision : lire le tampon

```mermaid
flowchart TD
  R["reader.read()"] --> D{"done du lecteur ?"}
  D -->|"oui, sans événement done"| CUT["renvoie cut : network.unreachable, statut 0"]
  D -->|"non"| DEC["decoder.decode(value, stream true) puis ajout au tampon"]
  DEC --> F{"le tampon contient une ligne vide ?"}
  F -->|"non"| R
  F -->|"oui"| EV["coupe un événement, readEvent"]
  EV --> N{"nom de l'événement ?"}
  N -->|"aucun (heartbeat)"| F
  N -->|"delta"| OT["onText(texte)"]
  OT --> F
  N -->|"done"| OK["renvoie ok true"]
  N -->|"error"| ERR["renvoie ok false avec le code, statut 200"]
  R -.->|"read lance une erreur (Arrêter, réseau)"| CUT
```

### 4.3 Décision : que fait `ask` avec le résultat ?

```mermaid
flowchart TD
  S["résultat de sendDiscussion"] --> A{"ok, ou arrêté par l'apprenant ?"}
  A -->|"oui"| B{"au moins un mot reçu ?"}
  B -->|"oui"| T["question + réponse rangées dans turns"]
  B -->|"non"| BOX["la question retourne dans la zone de texte"]
  A -->|"non"| C{"statut 409 ?"}
  C -->|"oui"| ST["onStale : le lecteur relit la tentative"]
  C -->|"non"| E{"statut 429 ?"}
  E -->|"oui"| W["compte à rebours avec retryAfter, question remise dans la zone"]
  E -->|"non"| ERR["asking garde la réponse reçue + phrase d'erreur + Réessayer"]
  W --> WT{"code llm.rateLimited ?"}
  WT -->|"oui"| BUSY["Le tuteur est très sollicité, N s"]
  WT -->|"non"| DAY{"plus de 60 s à attendre ?"}
  DAY -->|"oui"| TOM["Reviens demain"]
  DAY -->|"non"| MANY["Trop de questions, N s"]
```

## 5. Un exemple concret pas à pas

Camille joue la leçon `fr-subject-pronouns`, interface en français, sur une pile de développement (tuteur fixture). Elle arrive sur la page « Demande au tuteur. ».

1. Elle tape « Pourquoi tu et pas vous ? » et appuie sur Entrée. `ask('Pourquoi tu et pas vous ?', true)`.
2. `safeParse` accepte : le message fait moins de 500 caractères, `history` est `[]` (première question).
3. `draft` devient `''`. `asking` devient `{ message: 'Pourquoi tu et pas vous ?', answer: '', error: null }`. `streaming` est vrai : le bouton devient « Arrêter ».
4. `fetch` envoie `POST /api/courses/fr/lessons/fr-subject-pronouns/discussion` avec `{ "attemptId": "…", "message": "Pourquoi tu et pas vous ?", "history": [] }`.
5. L'API répond `200`, `text/event-stream`. Le tuteur fixture envoie sa réponse fixe en trois morceaux, à 50 ms d'intervalle.
6. Premier paquet : `event: delta\ndata: {"text":"This is the fixture tutor. "}\n\n`. Le tampon contient une ligne vide. `readEvent` donne `{ name: 'delta', data: { text: 'This is the fixture tutor. ' } }`. `onText` est appelé, `asking.answer` vaut `'This is the fixture tutor. '`. L'écran montre ce début.
7. Deuxième et troisième paquets : même chose. La réponse s'allonge : « … It gives the same answer to every question. Set LLM_PROVIDER=gemini for a real one. »
8. Dernier paquet : `event: done\ndata: {}\n\n`. `sendDiscussion` renvoie `{ ok: true }`.
9. `asking` redevient `null`. `turns` contient deux tours : `{ role: 'user', … }` et `{ role: 'assistant', … }`. Le bouton redevient « Envoyer ».
10. Camille pose une deuxième question. Cette fois `history` contient les deux tours précédents : c'est comme ça que le tuteur « se souvient ».

**Variante : une panne au milieu.** Elle tape `#fail-midstream` (un mot spécial du tuteur fixture). Deux morceaux arrivent, puis l'API envoie `event: error\ndata: {"code":"llm.unavailable"}`. `sendDiscussion` renvoie `{ ok: false, code: 'llm.unavailable', status: 200 }`. L'écran garde les deux morceaux en gris, terminés par « … », affiche « Le tuteur ne peut pas répondre pour le moment. Réessaie dans un instant. » et le bouton « Réessayer ».

**Variante : la limite.** Par défaut un apprenant a droit à 5 messages par minute (réglage de l'API). Au sixième, l'API répond `429` avec `{ "statusCode": 429, "message": "llm.tooManyMessages", "retryAfter": 42 }` (42 est un exemple). L'écran affiche « Trop de questions. Réessaie dans 42 s. », le nombre descend chaque seconde, la zone de texte est désactivée.

## 6. Les tests

Dans [tests.md](tests.md) : les tests unitaires du lecteur de flux, les tests navigateur, comment ils tournent sans payer Gemini, et les commandes.

## 7. Les concepts à savoir expliquer et 8. Questions possibles à la défense

Dans [concepts.md](concepts.md) : les concepts (HTTP, SSE, `fetch`, React) en quelques phrases, puis 17 questions avec leur réponse.
