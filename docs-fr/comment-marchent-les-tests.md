# Comment marchent les tests : unitaires, Supertest et Playwright

Ce document explique où tournent les tests du projet, qui les lance, et contre quoi. La question de départ : « Playwright lance-t-il sa propre API ? » La réponse courte est non. Playwright ne lance rien : il pilote un vrai navigateur contre l'application de production déjà démarrée par Docker Compose.

## 1. Trois familles de tests, trois niveaux

Le projet a trois sortes de tests. Elles ne testent pas la même chose et ne démarrent pas la même chose.

| Famille | Où sont les fichiers | Outil | Ce qui tourne pendant le test | Docker nécessaire ? |
| --- | --- | --- | --- | --- |
| Unitaires | `apps/*/src/**/*.spec.ts`, `packages/shared/src/**/*.test.ts`, `apps/web/**/*.test.tsx` | Vitest | Une fonction ou une classe, isolée, avec des faux objets (mocks) | Non |
| « e2e » de l'API (Supertest) | `apps/api/test/*.e2e-spec.ts` | Vitest + Supertest | Toute l'application NestJS, **dans le processus du test**, branchée sur un vrai Postgres et un vrai Redis | Oui, pour Postgres et Redis seulement |
| e2e navigateur (Playwright) | `e2e/tests/*.spec.ts` | Playwright | Toute la pile de production en conteneurs : Caddy, Next.js, API, Postgres, Redis, monitoring | Oui, toute la pile |

```mermaid
flowchart LR
  subgraph U["Unitaires (Vitest)"]
    U1["une fonction / un service"] --- U2["mocks à la place de la DB, du LLM..."]
  end
  subgraph S["Supertest (Vitest)"]
    S1["AppModule NestJS dans le processus du test"] --> S2[("Postgres")]
    S1 --> S3[("Redis")]
  end
  subgraph P["Playwright"]
    P1["vrai navigateur"] --> P2["Caddy"] --> P3["Next.js"]
    P2 --> P4["API"]
    P3 --> P4
    P4 --> P5[("Postgres")]
    P4 --> P6[("Redis")]
  end
  U -->|"plus rapide, plus étroit"| S -->|"plus lent, plus large"| P
```

Plus on va vers la droite, plus le test couvre de choses, et plus il est lent et coûteux à démarrer.

## 2. Les tests unitaires

Lancés par `make test`, qui fait `pnpm run test`. Turbo exécute alors `vitest run` dans chaque paquet : `apps/api`, `apps/web`, `packages/shared`. Chaque paquet a son `vitest.config.mts`.

Rien n'est démarré : pas de serveur, pas de base. Le test importe une fonction et vérifie ce qu'elle renvoie. Quand le code dépend de la base ou du LLM, le test lui donne un faux objet. Exemple : `question-batch.spec.ts` teste `freshItems` et `toRows`, des fonctions pures, sans base de données.

## 3. Les tests Supertest de l'API

Lancés par `pnpm --filter @ft/api run test:e2e`, qui utilise [vitest.config.e2e.mts](../apps/api/vitest.config.e2e.mts). `make ci` les lance, et donc `make` aussi.

C'est souvent ce qui crée la confusion : **ces tests n'utilisent pas le conteneur `api`**. Chaque fichier construit l'application NestJS lui-même, dans le processus Node du test :

```ts
const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
app = moduleRef.createNestApplication();
configureApp(app);
await app.init();

await request(app.getHttpServer()).get('/api/health').expect(200);
```

Supertest envoie ensuite des requêtes HTTP à ce serveur en mémoire. Il n'y a ni Caddy, ni Next.js, ni navigateur.

Par contre, l'API se connecte à Postgres et à Redis dès son démarrage (`PrismaService`, `RedisService`). Ces deux-là doivent donc exister. Localement, `make stores-up` démarre seulement les conteneurs `db` et `redis`. En CI, ce sont les `services:` du job `unit-tests` dans [ci.yml](../.github/workflows/ci.yml).

La config force `LLM_PROVIDER: 'fixture'` et une clé vide : aucun test Supertest ne peut appeler Gemini.

## 4. Les tests Playwright

### 4.1 Ce que Playwright ne fait pas

[e2e/playwright.config.ts](../e2e/playwright.config.ts) n'a **pas de bloc `webServer`**, et c'est voulu. Playwright sait démarrer un serveur avant les tests, mais ici c'est Docker Compose qui démarre et arrête l'application. Deux responsables qui démarrent la même chose finiraient en « port already in use » ou en build périmé.

Playwright suppose donc que l'application tourne déjà, et se contente de :

- lancer un navigateur (Chromium, Firefox ou WebKit) ;
- ouvrir `E2E_BASE_URL` (`https://caddy` dans le devcontainer, `https://localhost` depuis la machine hôte) ;
- cliquer, taper, et vérifier ce qui s'affiche.

### 4.2 Contre quelle application : la pile de production

La suite tourne contre la pile de production : `docker compose -f compose.yml -f compose.prod.yml`, les images construites avec `next build` et le build NestJS. Jamais contre `make dev` et son rechargement à chaud.

La raison est le « console gate » ([console.spec.ts](../e2e/tests/console.spec.ts)) : zéro erreur, zéro warning et zéro requête échouée dans la console du navigateur. Le serveur de dev de Next.js émet des warnings d'hydratation et de fast-refresh qui feraient échouer ce test à chaque fois. Ce contrôle n'a de sens que sur un build de production.

### 4.3 Comment le navigateur parle à l'application

```mermaid
flowchart LR
  subgraph DC["Conteneur devcontainer 'workspace'"]
    PW["Playwright (Node)"] --> BR["Chromium / Firefox / WebKit"]
  end
  subgraph NET["Réseau Docker 'ft' : pile de production"]
    C["caddy :443"]
    W["web (Next.js) :3000"]
    A["api (NestJS) :3001"]
    D[("db Postgres")]
    R[("redis")]
    M["prometheus / grafana / alertmanager"]
  end
  BR -->|"https://caddy/..."| C
  C -->|"/api/*, /ws/*"| A
  C -->|"/grafana/*"| M
  C -->|"tout le reste"| W
  W -->|"rendu serveur : fetch API_INTERNAL_URL"| A
  A --> D
  A --> R
  PW -.->|"restart.spec : docker compose restart api"| A
  PW -.->|"fin de make playwright : psql delete des comptes browser-*"| D
```

Ce qu'il faut retenir :

- Le devcontainer est branché sur le même réseau Docker que la pile. Le navigateur atteint donc Caddy par son nom de service, `https://caddy`. Le Caddyfile liste `caddy` comme adresse de site exprès pour ça.
- Le navigateur passe toujours par Caddy, exactement comme un vrai utilisateur : TLS, routage `/api` vers l'API et le reste vers Next.js, `X-Forwarded-For`.
- Quand une spec prépare des données vite, sans cliquer (`page.request.post('/api/auth/signup', ...)` dans [session.ts](../e2e/support/session.ts)), elle passe aussi par Caddy, avec le cookie de session du navigateur.
- Deux exceptions sortent du navigateur : [restart.spec.ts](../e2e/tests/restart.spec.ts) redémarre le conteneur `api` avec `docker compose restart` pour vérifier que l'app s'en remet, et le Makefile supprime à la fin les comptes de test (`browser-…@example.com`) directement en SQL.

## 5. Qui lance quoi : le Makefile

Toutes ces commandes se lancent **dans le devcontainer**. Depuis un shell de la machine hôte, la plupart refusent de s'exécuter (`check-devcontainer`).

| Commande | Ce qu'elle fait |
| --- | --- |
| `make test` | Les tests unitaires seulement |
| `make ci` | Ce que fait la CI hors Docker : format, lint, typecheck, unitaires avec couverture, build, migrations, Supertest |
| `make playwright` | La suite Playwright sur Chromium, **contre la pile déjà démarrée**. Refuse de tourner si l'API utilise un vrai LLM (sauf `E2E_REAL_LLM=1`) |
| `make test-e2e` | Démarre la pile de prod avec le tuteur `fixture`, lance `make playwright`, puis redémarre la pile avec le provider de `.env` |
| `make playwright-all` | Comme `test-e2e`, sur les trois navigateurs |
| `make` (= `make all`) | Tout : `ci`, puis la pile de prod, puis Playwright, puis la preuve qu'aucun appel LLM n'a été fait |

Le déroulé de `make all` :

```mermaid
sequenceDiagram
  participant M as make all
  participant N as Outils natifs (pnpm, vitest)
  participant DC as Docker Compose
  participant PW as Playwright
  participant PR as Prometheus

  M->>DC: stores-up (db + redis seulement)
  M->>N: make ci : format, lint, typecheck, unitaires, build, Supertest
  M->>DC: make run LLM_PROVIDER=fixture : build + up --wait de la pile de prod
  M->>DC: db-ready : migrations + seed de la banque de questions
  M->>PR: monitoring-check : toutes les cibles et règles OK
  M->>PW: make playwright
  PW->>DC: vérifie que l'api tourne bien sur fixture
  PW->>PW: suite complète sur Chromium
  PW->>DC: restart.spec seul (redémarre l'api)
  PW->>DC: supprime les comptes browser-*
  M->>PR: llm-spend-check : aucun appel LLM depuis le début ?
  M->>DC: up : relance l'api avec le provider de .env
```

Pourquoi le tuteur `fixture` pendant les tests ? La suite passe des tests de placement, et ces tests font générer des questions à l'API. Avec une vraie clé Gemini, ça consommerait le quota gratuit (environ 20 requêtes par jour). Le provider `fixture` renvoie des réponses écrites à l'avance, sans réseau. `llm-spend-check` demande ensuite à Prometheus si `ft_llm_requests_total` a bougé pendant la suite, pour le prouver.

## 6. En CI (GitHub Actions)

Les mêmes trois familles tournent sur chaque pull request et sur `main`, dans deux workflows.

```mermaid
flowchart TD
  PR["push / pull request"] --> CI["ci.yml"]
  PR --> E2E["e2e.yml"]

  CI --> F["format, lint, typecheck, app-boundaries..."]
  CI --> UT["unit-tests (api, web)"]
  UT --> UT1["image Docker 'ci' de l'app + services postgres et redis"]
  UT1 --> UT2["api : migrate + unitaires avec couverture + Supertest"]
  UT1 --> UT3["web : unitaires avec couverture"]
  CI --> PK["package-tests : @ft/shared, @ft/ui"]
  CI --> B["build"]

  E2E --> MX["matrice : 3 navigateurs × 2 parties, + 1 sur Chromium, + 1 sur WebKit = 8 jobs"]
  MX --> J1["chaque job : compose prod up --build --wait"]
  J1 --> J2["make db-ready"]
  J2 --> J3["playwright-in-image.sh test --project=navigateur"]
  J3 --> J4["restart.spec (Chromium)"]
  J4 --> J5["rapport HTML en artefact, logs, compose down -v"]
  MX --> G["job 'playwright' : vert seulement si les 6 le sont"]
```

Quelques différences avec le local :

- **Chaque job e2e a sa propre pile.** Les 8 jobs tournent sur 8 machines, chacune avec son `compose up`. `E2E_PART` découpe la suite : les specs qui jouent des leçons, tout le reste, et sur Chromium seulement une partie `content` qui joue jusqu'à 12 leçons de français A1 de chaque type. Sur WebKit, le plus lent, « tout le reste » est coupé en deux jobs.
- **Playwright tourne dans l'image Docker officielle de Playwright** ([scripts/playwright-in-image.sh](../scripts/playwright-in-image.sh)), avec `--network host`. Elle contient déjà les navigateurs et leurs dépendances système, ce qui évite les installations `apt` lentes. Dans ce cas, `E2E_BASE_URL` vaut `https://localhost`.
- **Les secrets sont factices** (`SESSION_SECRET: ci-only-...`), parce que la CI n'a pas de `.env`.

## 7. Les réglages qui surprennent

- **Zéro retry.** Les specs vérifient la console. Un test qui passe au deuxième essai révèle une app instable, pas un test instable, et le relancer cacherait le problème.
- **Deux workers.** Chaque worker lance un navigateur à côté de toute la pile, et quatre Firefox suffisent à saturer une machine.
- **`ignoreHTTPSErrors: true`.** Caddy signe avec sa propre autorité de certification interne, que le navigateur de test ne connaît pas. Le TLS est bien utilisé, seule la vérification de la chaîne est sautée.
- **La limite d'inscriptions.** `POST /api/auth/signup` est limité à 20 par minute et par adresse. Comme toute la suite vient de la même adresse, [signup-budget.ts](../e2e/support/signup-budget.ts) fait patienter les specs pour rester sous la limite que l'API applique vraiment.
- **`forbidOnly` en CI.** Un `.only` oublié dans une spec réduirait la suite à un seul test, qui passerait au vert.

## 8. En résumé

- Les **unitaires** ne démarrent rien.
- Les tests **Supertest** démarrent l'API NestJS dans leur propre processus, avec un vrai Postgres et un vrai Redis en conteneurs.
- **Playwright** ne démarre rien non plus : Docker Compose démarre la pile de production, et Playwright pilote un vrai navigateur contre elle, via Caddy, comme un utilisateur.
- Le point d'entrée est le **Makefile** : `make playwright` si la pile tourne déjà, `make test-e2e` pour la démarrer et tester, `make` pour tout faire.
