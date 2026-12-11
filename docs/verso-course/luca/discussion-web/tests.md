# La fenêtre de discussion : les tests

> Suite de [README.md](README.md). Le code testé est expliqué dans [README.md](README.md) (le lecteur de flux) et [component.md](component.md) (le composant).

## 6. Les tests

### Tests unitaires : [discussion-client.test.ts](../../../../apps/web/lib/lesson/discussion-client.test.ts)

Pas de réseau : `fetch` est remplacé par un faux (`vi.stubGlobal`) qui renvoie une `Response` dont le corps est un `ReadableStream` que le test remplit lui-même, coupé où il veut.

| Test | Ce qu'il prouve |
|---|---|
| `posts the body to the lesson discussion route` | La bonne URL, en `POST`, avec le corps en JSON. |
| `hands over each piece, then ends ok, whatever the cuts of the body` | Le tampon marche : un heartbeat au milieu, le mot `delta` coupé en deux (`del` / `ta`), une ligne vide coupée en deux. Les deux textes sortent quand même, dans l'ordre. |
| `hands over each piece as it comes, before the end of the stream` | C'est bien du streaming : le premier morceau est donné **avant** que le flux soit fini. Et un « é » coupé entre ses deux octets ressort entier (`{ stream: true }`). |
| `keeps the pieces before an error event, and gives its code` | Erreur pendant le flux : le morceau déjà reçu reste, le résultat porte `llm.unavailable` et le statut `200`. |
| `says the connection was cut when the body ends with no done` | Un corps qui finit sans `done` donne `network.unreachable`. |
| `gives the code and the seconds to wait of a 429` | Refus avant le flux : code `llm.tooManyMessages`, statut `429`, `retryAfter: 42`. |
| `gives the code of a refusal before the stream` | Un `409` donne `attempt.stale`. |
| `says server.unexpected when a refusal has no JSON` | Un `502` en texte brut ne fait pas planter. |
| `says the network is unreachable when fetch fails` | `fetch` qui échoue donne `network.unreachable`, statut `0`. |

Le bloc `describe('isThinking')` du même fichier est de Victor (#237).

```sh
pnpm --filter @ft/web exec vitest run lib/lesson/discussion-client.test.ts
pnpm --filter @ft/web test        # tous les tests unitaires du web
```

Le test du titre de la page, dans le code partagé (`plan.test.ts`, une ligne à moi : `expect(discussion.instructions.en).toBe('Ask the tutor.')`) :

```sh
pnpm --filter @ft/shared exec vitest run src/lessons/player/plan.test.ts
```

### Tests navigateur : [discussion.spec.ts](../../../../e2e/tests/discussion.spec.ts)

Playwright ouvre un vrai navigateur, crée un apprenant, joue la leçon `fr-subject-pronouns` jusqu'à la page de discussion (avec le robot `playLesson` de Bastian), puis utilise la fenêtre.

| Test | Ce qu'il prouve |
|---|---|
| `streams an answer, stops one, counts down after the limit, then goes to the exam` | Une question suggérée affiche la réponse fixe. Arrêter avant le premier mot remet la question dans la zone, sans erreur. Après la limite par minute : « Too many questions. Try again in N s. », zone désactivée, les secondes descendent. « Continue to the exam » mène à la page d'information de l'examen. |
| `keeps the answer so far when it fails, with Try again, and names the quota of the day` | Avec `#fail-midstream` : le texte reçu reste, marqué `data-interrupted`, avec la phrase d'erreur. « Try again » renvoie le même message sans créer un second tour de l'apprenant. La fin (`#quota-day`) a été ajoutée par Victor (#237). |
| `tells the tutor busy for everyone from the learner's own limit of the day` | Les deux textes de `429` : « The tutor is busy… » pour `llm.rateLimited`, « Come back tomorrow. » pour `llm.tooManyMessages` avec une longue attente. |

Chaque test vérifie aussi que la console du navigateur ne montre rien d'inattendu.

**Comment ces tests tournent sans payer Gemini.**

- L'API choisit son fournisseur de LLM avec `LLM_PROVIDER`. Sans réglage, `compose.yml` met `fixture` : un faux tuteur dans l'API ([fixture.provider.ts](../../../../apps/api/src/llm/fixture.provider.ts), créé par Endrit dans #69) qui renvoie toujours la même réponse en trois morceaux, et qui échoue exprès si le message contient `#fail-midstream`, `#timeout` ou `#blocked` (ajoutés par moi dans #201) ou `#quota-day` (ajouté par Victor dans #237). Aucun réseau, aucune clé.
- Pour tester « Arrêter », le test **retient** la requête dans le navigateur : `learner.route('**/discussion', () => {})`. Elle n'atteint jamais l'API, donc aucun mot n'arrive et on a le temps de cliquer. (La réponse fixture arrive en 150 ms environ : trop vite pour cliquer à la main.)
- Pour le troisième test, c'est le test lui-même qui répond `429` à la place de l'API (`route.fulfill`). L'API ne compte rien.
- Garde-fous de Victor (#210, #237), pas de moi : `make test-e2e` démarre l'API avec `LLM_PROVIDER=fixture LLM_API_KEY=` quoi que dise `.env` ; `make playwright` refuse de tourner si l'API utilise un vrai fournisseur (sauf `E2E_REAL_LLM=1`) ; les deux premiers tests se sautent eux-mêmes si le tuteur n'est pas le fixture.

**Les trois aides que j'ai ajoutées pour ces tests.**

- `discussionSlot()` dans [signup-budget.ts](../../../../e2e/support/signup-budget.ts). L'API a une limite **pour tous les apprenants ensemble**, par minute. Plusieurs tests tournent en parallèle et la partagent. Avant chaque message que l'API va compter, le test réserve une place. S'il n'y en a plus, il attend. J'ai réutilisé la file d'attente qui existait déjà pour les inscriptions (`waitForBudget`, de Bastian). La valeur par défaut est aujourd'hui 10 (Victor l'a alignée sur l'API dans #237 ; j'avais mis 5).
- Dans le `Makefile`, cible `playwright` : les deux limites `LLM_DISCUSSION_GLOBAL_PER_MINUTE` et `LLM_DISCUSSION_USER_PER_MINUTE` sont lues dans le conteneur de l'API et passées aux tests. Ainsi le test compte avec les mêmes nombres que l'API, même si `.env` les change.
- `isExpectedRefusal` dans [console-guard.ts](../../../../e2e/support/console-guard.ts). Chromium et WebKit écrivent une ligne d'erreur dans la console pour le `429`. Ce `429` est voulu et affiché à l'écran. La fonction accepte **cette seule ligne** (ce statut, sur une URL qui contient `/discussion`) ; toute autre erreur fait toujours échouer le test.

```sh
make playwright        # la suite navigateur, pile déjà lancée (refuse un vrai LLM)
make test-e2e          # démarre la pile sur le tuteur fixture, lance la suite sur Chromium
make playwright-all    # pareil sur Chromium, Firefox et WebKit, comme la CI
```
