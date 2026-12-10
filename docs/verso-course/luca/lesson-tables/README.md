# Les tables des leçons, et le seed des leçons sur chaque pile

> PR concernée : **#123** (issue #79), squash `c3b46826`, 1 commit d'origine, de moi (`lumattei`), 7 fichiers.
> Fichiers principaux : la migration [20261007134739_add_lessons](../../../../apps/api/prisma/migrations/20261007134739_add_lessons/migration.sql), les modèles `Lesson` et `LessonResult` de [schema.prisma](../../../../apps/api/prisma/schema.prisma), le service `migrate` de [compose.deploy.yml](../../../../compose.deploy.yml).
> **Pas à moi** : le seed lui-même est surtout d'Endrit (#58, #140, #142, #143). Ma première version de `seedLessons` a été réécrite par lui dans #140 ; il en reste le squelette. Les colonnes `content` (Endrit, #142) et `ready` (Bastian, #171), la table `LessonAttempt` (Anaïs, #190) et les colonnes XP (Anaïs, #180) sont arrivées après. Le seed est expliqué en détail dans [../../endrit/seed/README.md](../../endrit/seed/README.md).
> Module du sujet : [ORM](../../../modules/orm.md) (un schéma clair, des relations bien définies, des migrations).
> Partie voisine : [../finish-lesson/README.md](../finish-lesson/README.md), qui écrit dans ces tables.

## 1. À quoi ça sert

Avant #123, la base connaissait les utilisateurs, leurs cours et les questions du test de placement. Elle ne connaissait **aucune leçon**. Il fallait donc :

1. un endroit où ranger les leçons (table `Lesson`) ;
2. un endroit où ranger ce qu'un apprenant a fait sur une leçon (table `LessonResult`) ;
3. de quoi garder le streak (trois colonnes sur le cours, `UserLevel`) ;
4. que **chaque base** reçoive les leçons toute seule : celle du développeur, celle des tests, celle du serveur. Sinon le serveur démarre avec une liste de leçons vide.

Les leçons sont écrites par des humains, dans des fichiers JSON du dossier [content/](../../../../content/), rangés dans Git. Le **seed** est le script qui les copie dans la base.

### Mots techniques

| Mot | Explication simple |
|---|---|
| **Migration** | Un fichier SQL qui fait passer la base d'un état au suivant (créer une table, ajouter une colonne). Les migrations sont numérotées par date et jouées dans l'ordre. |
| **`prisma migrate deploy`** | La commande qui joue les migrations pas encore jouées. Elle ne crée rien de nouveau : elle applique ce qui est dans Git. |
| **Clé primaire** (PK) | La ou les colonnes qui désignent **une seule** ligne. La base refuse deux lignes avec la même clé. |
| **Clé étrangère** (FK) | Une colonne qui pointe vers la clé d'une autre table. La base refuse de pointer vers une ligne qui n'existe pas. |
| **`ON DELETE`** | Ce que fait la base quand la ligne pointée est supprimée. `CASCADE` : supprimer aussi. `RESTRICT` : refuser. |
| **Index** | Une liste triée à côté de la table, comme l'index d'un livre. Il rend certaines recherches rapides. |
| **Enum** | Un type qui n'accepte qu'une liste fermée de valeurs (`grammar`, `vocabulary`...). |
| **Seed** | Le script qui remplit la base avec les données de départ. |
| **Idempotent** | Le lancer une fois ou dix fois donne le même état. |
| **Pile** (stack) | Un ensemble de conteneurs qui tournent ensemble : dev, production locale, serveur déployé. |

## 2. Les fichiers

| Fichier | Rôle | Auteur |
|---|---|---|
| [migration.sql](../../../../apps/api/prisma/migrations/20261007134739_add_lessons/migration.sql) | Crée les enums `LessonKind` et `Theme`, les tables `Lesson` et `LessonResult`, et ajoute le streak à `UserLevel`. Jamais modifiée depuis. | moi (#123) |
| [schema.prisma](../../../../apps/api/prisma/schema.prisma) | Les modèles Prisma. J'y ai ajouté `Lesson`, `LessonResult`, `LessonKind`, `Theme` et trois colonnes sur `UserLevel`. | fichier de Victor et Anaïs ; mes modèles (#123), complétés par Endrit (#142), Bastian (#171), Anaïs (#190, #180) |
| [seed.ts](../../../../apps/api/prisma/seed.ts) | Le script de seed. | **surtout Endrit** (#58, #140, #142, #143) ; un squelette de moi (#123) |
| [seed.e2e-spec.ts](../../../../apps/api/test/seed.e2e-spec.ts) | Tests du seed sur une vraie base. | Endrit (#58) ; mon bloc `seedLessons` (#123), adapté par Endrit (#140, #142), Bastian, Anaïs |
| [vitest.config.e2e.mts](../../../../apps/api/vitest.config.e2e.mts) | J'y ai mis `fileParallelism: false`. | Victor ; une option de moi (#123) |
| [compose.deploy.yml](../../../../compose.deploy.yml) | Le service `migrate` lance maintenant aussi le seed. | Victor ; la commande de `migrate` est de moi (#123) |
| [deployment.md](../../../operations/deployment.md) | La doc de déploiement (alors `docs/DEPLOYMENT.md`) : j'y ai décrit le seed au déploiement. Très étendue depuis. | Victor ; un paragraphe de moi (#123) |
| [Makefile](../../../../Makefile) | `db-ready` = `migrate` puis `seed`. C'est ce qui seede en local. | **pas à moi** : Victor, dans la PR #58 d'Endrit |

### Ce que #123 a posé, et ce qu'il en reste

| Ce que j'ai posé | Aujourd'hui |
|---|---|
| Table `Lesson` : 11 colonnes, clé `id`, index `(lang, level, position)` ; enums `LessonKind` (4 valeurs) et `Theme` (14 valeurs) | Intacte. Deux colonnes en plus : `content` (Endrit, #142) et `ready` (Bastian, #171). Une relation en plus vers `LessonAttempt` (Anaïs, #190). |
| Table `LessonResult` : clé `(userLevelId, lessonId)`, index `(userLevelId, day)`, deux clés étrangères | **Intacte, à la ligne près.** |
| `streak`, `bestStreak`, `lastGoalDay` sur `UserLevel` | Intactes. Anaïs a ajouté à côté `xp`, `lastChallengeDay`, `lastChallengeCode`, `challengesDone` (#180). |
| `seedLessons` qui lisait `content/lessons/*.json` (des « drafts ») | **Réécrite par Endrit** (#140) : elle lit maintenant les outlines, puis les briefs et les contenus (#142). Quand #123 a été fusionnée, `content/lessons/` était encore vide. |
| Dans `seedLessons` : refuser un id en double, refuser une leçon disparue des fichiers (sauf les ids `<lang>-test-`), n'écrire que les lignes nouvelles ou changées, tout dans une transaction | **Toujours là**, ce sont encore mes lignes (voir §3.5). |
| `findItemsDir()` devient `findContentDir(kind)` | Toujours là ; Endrit a ajouté le type `'outlines'`. |
| `migrate` du déploiement lance aussi `db:seed` ; `fileParallelism: false` pour les tests e2e | Toujours là, à l'identique. |

### Diagramme des fichiers et dépendances

```mermaid
flowchart LR
  CONTENT["content/ : outlines, briefs, lessons (fichiers JSON dans Git)"]
  SCHEMA["schema.prisma : modèles Lesson, LessonResult"]
  MIG["migrations/20261007134739_add_lessons/migration.sql"]
  SEED["prisma/seed.ts : seedLessons (Endrit, squelette de moi)"]
  DEPLOY["compose.deploy.yml : service migrate"]
  MAKE["Makefile : db-ready = migrate puis seed (Victor)"]
  DB[("PostgreSQL")]
  API["API : lessons.service.ts, goal.ts"]
  SPEC["test/seed.e2e-spec.ts"]

  SCHEMA -->|"prisma migrate dev écrit le SQL"| MIG
  MIG -->|"prisma migrate deploy"| DB
  CONTENT -->|"lu par"| SEED
  SEED -->|"upsert"| DB
  DEPLOY -->|"migrate deploy puis db:seed"| SEED
  MAKE -->|"migrate puis seed"| SEED
  API -->|"lit Lesson, écrit LessonResult"| DB
  SPEC --> SEED
```

## 3. Le code, morceau par morceau

### 3.1 La table `Lesson`

```sql
CREATE TABLE "Lesson" (
    "id" TEXT NOT NULL,
    "lang" "Language" NOT NULL,
    "level" "Level" NOT NULL,
    "position" INTEGER NOT NULL,
    "kind" "LessonKind" NOT NULL,
    "topic" "Topic",
    "theme" "Theme",
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "brief" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lesson_pkey" PRIMARY KEY ("id")
);
```

- **La clé primaire est un texte écrit par un humain**, par exemple `fr-greetings-and-goodbyes`. Pas un UUID tiré au hasard. Pourquoi : le seed doit retrouver « la même leçon » à chaque passage. Un UUID changerait à chaque création ; un id d'auteur ne change jamais. On peut donc changer le titre ou l'ordre d'une leçon sans perdre les résultats qui pointent dessus.
- `lang` et `level` réutilisent des enums qui existaient déjà (Anaïs, #29). `position` est la place de la leçon dans son niveau (1, 2, 3...).
- `topic` et `theme` n'ont pas `NOT NULL` : une leçon peut ne pas en avoir.
- `brief` est du `JSONB` (du JSON rangé dans une colonne) : le plan de la leçon a une forme riche, qu'on ne découpe pas en colonnes.
- `updatedAt` : Prisma le met à jour à chaque écriture. Il sert de preuve dans les tests : si le seed n'écrit rien, il ne bouge pas.

```sql
CREATE INDEX "Lesson_lang_level_position_idx" ON "Lesson"("lang", "level", "position");
```

La question que l'API pose tout le temps est : « les leçons de français A1, dans l'ordre ». L'index a exactement ces trois colonnes, dans cet ordre. PostgreSQL trouve les lignes et les rend déjà triées.

### 3.2 La table `LessonResult`

```sql
CREATE TABLE "LessonResult" (
    "userLevelId" UUID NOT NULL,
    "lessonId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "day" DATE NOT NULL,
    "finishedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LessonResult_pkey" PRIMARY KEY ("userLevelId","lessonId")
);
```

- **Une clé primaire à deux colonnes** : un cours + une leçon. Il ne peut donc exister qu'**une ligne par leçon et par cours**. Refaire une leçon met à jour la ligne, n'en ajoute pas. Pas de colonne `id` : la paire suffit.
- Le résultat pointe vers le **cours** (`UserLevel`), pas vers l'utilisateur. Un apprenant qui fait français et allemand a deux cours, donc deux séries de résultats.
- `day` est un `DATE` : le jour de l'apprenant, sans heure, déjà calculé dans son fuseau ([../time-zone/README.md](../time-zone/README.md)). `finishedAt` est l'instant exact.

```sql
CREATE INDEX "LessonResult_userLevelId_day_idx" ON "LessonResult"("userLevelId", "day");
```

Pour l'objectif quotidien, on compte « les résultats de ce cours pour ce jour » : c'est cet index. La clé primaire, elle, sert déjà d'index pour « tous les résultats de ce cours ».

```sql
ALTER TABLE "LessonResult" ADD CONSTRAINT "LessonResult_userLevelId_fkey" FOREIGN KEY ("userLevelId") REFERENCES "UserLevel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "LessonResult" ADD CONSTRAINT "LessonResult_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
```

Deux clés étrangères, et **deux choix différents** pour `ON DELETE` :

| Vers | `ON DELETE` | Pourquoi |
|---|---|---|
| `UserLevel` | `CASCADE` | Un compte supprimé emporte ses cours, et un cours emporte ses résultats. Personne ne garde les résultats d'un compte qui n'existe plus. |
| `Lesson` | `RESTRICT` | Supprimer une leçon qui a des résultats est **refusé**. Sinon, retirer un fichier effacerait en silence le travail des apprenants. |

### 3.3 Le streak sur `UserLevel`

```sql
ALTER TABLE "UserLevel" ADD COLUMN     "bestStreak" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastGoalDay" DATE,
ADD COLUMN     "streak" INTEGER NOT NULL DEFAULT 0;
```

`UserLevel` existait déjà (Anaïs, #29) et avait des lignes. Les deux compteurs ont `DEFAULT 0`, donc les cours existants reçoivent 0 sans erreur. `lastGoalDay` peut être vide : « l'objectif n'a encore jamais été atteint ». Qui écrit ces colonnes : [../finish-lesson/README.md](../finish-lesson/README.md).

### 3.4 Les mêmes tables, vues par Prisma

```prisma
model LessonResult {
  userLevelId String    @db.Uuid
  userLevel   UserLevel @relation(fields: [userLevelId], references: [id], onDelete: Cascade)
  lessonId    String
  lesson      Lesson    @relation(fields: [lessonId], references: [id], onDelete: Restrict)
  score       Int
  day         DateTime  @db.Date
  finishedAt  DateTime

  @@id([userLevelId, lessonId])
  @@index([userLevelId, day])
}
```

C'est **ce fichier-là que j'ai écrit**. Le SQL de la migration, Prisma l'a généré à partir du schéma. Correspondances : `@@id([...])` → `PRIMARY KEY`, `@@index` → `CREATE INDEX`, `@relation(..., onDelete: Restrict)` → `FOREIGN KEY ... ON DELETE RESTRICT`, `@db.Date` → `DATE`.

Avec `@@id([userLevelId, lessonId])`, Prisma crée une clé nommée `userLevelId_lessonId`. C'est elle qu'on voit dans le code : `tx.lessonResult.upsert({ where: { userLevelId_lessonId: key }, ... })`.

### 3.5 Le seed : ce qui reste de ma version

Ma `seedLessons` de #123 lisait `content/lessons/*.json`. Endrit a changé la source dans #140 et #142. Mais la deuxième moitié de la fonction est toujours celle que j'ai écrite :

```ts
  const removed = existing
    .filter((lesson) => !rows.has(lesson.id) && !lesson.id.startsWith(`${lesson.lang}-test-`))
    .map((lesson) => lesson.id);
  if (removed.length > 0) {
    throw new Error(
      `Lessons in the database but in no file: ${removed.join(', ')}. ` +
        'A shipped lesson is edited or moved, never deleted.',
    );
  }

  const existingById = new Map(existing.map((lesson) => [lesson.id, lesson]));
  const writes = [...rows.values()].filter((row) => {
    const current = existingById.get(row.id);
    if (current === undefined) return true;
    // isDeepStrictEqual ignores key order, which jsonb does not keep.
    const { id: _id, updatedAt: _updatedAt, ...currentFields } = current;
    const { id: _rowId, ...rowFields } = row;
    return !isDeepStrictEqual(currentFields, rowFields);
  });
```

Trois idées à savoir dire :

1. **Une leçon livrée ne disparaît pas.** Si la base contient une leçon qu'aucun fichier ne décrit, le seed s'arrête **avant d'écrire**. On modifie ou on déplace une leçon, on ne la supprime pas. Exception : les ids `<lang>-test-`, que les tests créent. Un test interrompu peut en laisser un ; il ne doit pas bloquer tous les seeds suivants.
2. **N'écrire que ce qui a changé.** On compare chaque ligne des fichiers avec la ligne en base. Identique : on ne l'écrit pas. Un deuxième passage écrit donc **zéro** ligne et renvoie 0.
3. **Tout ou rien.** Les `upsert` partent dans un seul `prisma.$transaction([...])`. Si un échoue, aucun n'est gardé.

Le reste (outlines, `validateLesson`, `ready`, suppression des tentatives non finies) n'est pas à moi : voir [../../endrit/seed/README.md](../../endrit/seed/README.md).

### 3.6 Lancer le seed sur chaque pile

Le titre de la PR dit « seed the lessons on every stack ». Deux choses le font :

- `seedLessons` est appelée par le **même** script que les questions (`db:seed`, c'est-à-dire `tsx prisma/seed.ts`). Donc tout ce qui lançait déjà le seed charge aussi les leçons.
- Le serveur déployé ne lançait **pas** le seed. C'est ce que j'ai changé dans `compose.deploy.yml` :

```yaml
  migrate:
    logging: *logging
    image: ghcr.io/victorbro/ft_transcendence/tooling:${IMAGE_TAG:-latest}
    profiles: [migrate]
    command:
      [
        "sh",
        "-c",
        "pnpm --filter @ft/api exec prisma migrate deploy && pnpm --filter @ft/api run db:seed",
      ]
```

Avant #123, la commande était seulement `prisma migrate deploy`. Le `&&` veut dire : le seed ne part que si les migrations ont réussi. L'ordre compte : le seed a besoin que les tables existent.

| Pile | Qui lance migration puis seed |
|---|---|
| Développement (`make dev`), production locale (`make run`), base remise à zéro (`make reset-db`) | `make db-ready`, qui fait `migrate` puis `seed` |
| Tests navigateur en CI (`e2e.yml`) | `make db-ready` aussi |
| Serveur déployé | le service `migrate`, lancé par `deploy.sh` (`dc run --rm migrate`) avant `up -d` |

`make db-ready` n'est pas à moi : Victor l'a écrit dans la PR #58 d'Endrit. `deploy.sh` est de Victor aussi. Ma part est la commande du service `migrate`.

Le service `migrate` est derrière un `profile` : `docker compose up` ne le démarre jamais tout seul. Il tourne une fois, puis s'arrête (`restart: "no"`). Il utilise l'image `tooling`, qui contient Prisma et le dossier `content/`. L'image de l'API en production n'a ni l'un ni l'autre.

### 3.7 Un test e2e à la fois

```ts
    // Specs insert and delete shared catalogue rows (fixture lessons, results
    // over a whole level), so two files at once would see each other's rows.
    fileParallelism: false,
```

Avec `Lesson`, les tests partagent un **catalogue** : un test qui ajoute une leçon de français A1 change ce que voit un autre test au même moment. J'ai donc demandé à vitest de lancer les fichiers e2e l'un après l'autre.

## 4. Diagrammes

### 4.1 Les tables et leurs liens

```mermaid
erDiagram
  User ||--o{ UserLevel : "a des cours"
  UserLevel ||--o{ LessonResult : "CASCADE"
  Lesson ||--o{ LessonResult : "RESTRICT"

  UserLevel {
    uuid id PK
    uuid userId FK
    Language lang
    int streak "ajouté par 123"
    int bestStreak "ajouté par 123"
    date lastGoalDay "ajouté par 123"
  }
  Lesson {
    text id PK "écrit par un auteur"
    Language lang
    Level level
    int position
    LessonKind kind
    Topic topic "peut être vide"
    Theme theme "peut être vide"
    text title
    text summary
    jsonb brief
    timestamp updatedAt
  }
  LessonResult {
    uuid userLevelId PK "aussi FK vers UserLevel"
    text lessonId PK "aussi FK vers Lesson"
    int score
    date day
    timestamp finishedAt
  }
```

### 4.2 Séquence : un déploiement

```mermaid
sequenceDiagram
  autonumber
  participant D as deploy.sh (Victor)
  participant M as service migrate (image tooling)
  participant P as prisma migrate deploy
  participant S as db:seed (seed.ts)
  participant DB as PostgreSQL
  participant A as API

  D->>M: docker compose --profile migrate run --rm migrate
  M->>P: lance les migrations
  P->>DB: lit la table des migrations déjà jouées
  P->>DB: joue celles qui manquent, dans l'ordre
  P-->>M: code 0
  M->>S: lance le seed (seulement si code 0)
  S->>DB: upsert des questions
  S->>DB: lit les leçons en base, compare avec content/
  S->>DB: upsert des leçons nouvelles ou changées, en une transaction
  S-->>M: code 0
  D->>A: docker compose up -d (nouvelle version de l'API)
  A->>DB: lit Lesson, écrit LessonResult
```

### 4.3 Décision : le seed écrit-il cette leçon ?

```mermaid
flowchart TD
  A["Pour chaque leçon en base"] --> B{"elle est dans les fichiers ?"}
  B -->|"oui"| OK1["on continue"]
  B -->|"non"| C{"son id commence par lang-test- ?"}
  C -->|"oui : reste d'un test"| OK1
  C -->|"non"| ERR["erreur : A shipped lesson is edited or moved, never deleted. Rien n'est écrit."]
  OK1 --> D["Pour chaque leçon des fichiers"]
  D --> E{"elle existe en base ?"}
  E -->|"non"| W["à écrire (création)"]
  E -->|"oui"| F{"tous les champs sont identiques ?"}
  F -->|"oui"| SKIP["rien à faire"]
  F -->|"non"| W2["à écrire (mise à jour, même id)"]
  W --> T["une seule transaction pour toutes les écritures"]
  W2 --> T
```

## 5. Un exemple concret pas à pas

**Un serveur tout neuf reçoit sa première version.**

1. `deploy.sh` lance `dc run --rm migrate`.
2. `prisma migrate deploy` voit une base vide. Il joue les 15 migrations du dossier, dans l'ordre des dates. La 7ᵉ est `20261007134739_add_lessons` : elle crée `Lesson` et `LessonResult`.
3. Le code de sortie est 0, donc `&&` laisse partir `db:seed`.
4. Le seed charge les questions, puis les leçons : une ligne `Lesson` par entrée d'outline, soit 3 990 lignes. Il affiche `seeded 3990 lessons from ...`.
5. `deploy.sh` démarre l'API. Elle trouve ses leçons.

**La semaine suivante, on redéploie sans toucher au contenu.**

1. `prisma migrate deploy` : toutes les migrations sont déjà notées comme jouées. Il ne fait rien.
2. Le seed compare les 3 990 lignes : toutes identiques. Il affiche `seeded 0 lessons from ...`. Aucun `updatedAt` ne bouge.

**Un auteur change le titre de `en-test-first` et l'échange de place avec `en-test-second`** (c'est le test « keeps the id and the results through a retitle and a reorder »).

1. Le seed trouve deux lignes différentes de la base : il renvoie 2.
2. `en-test-first` a maintenant `position: 2` et son nouveau titre. Son `id` n'a pas changé.
3. Le résultat d'un apprenant sur cette leçon (score 55) est toujours là : il pointe vers le même `id`.

## 6. Les tests

Tout est dans [seed.e2e-spec.ts](../../../../apps/api/test/seed.e2e-spec.ts), bloc `seedLessons (e2e)`, sur une vraie base PostgreSQL. J'ai écrit ces tests dans #123 ; Endrit les a adaptés aux outlines (#140).

| Test | Ce qu'il prouve |
|---|---|
| « writes nothing on a second run, so updatedAt stays the same » | Le seed est idempotent : le 2ᵉ passage renvoie 0 et `updatedAt` ne bouge pas. |
| « keeps the id and the results through a retitle and a reorder » | Changer le titre et l'ordre garde l'`id`, donc les résultats. |
| « refuses to delete a lesson that has a result (Restrict) » | `prisma.lesson.delete` échoue : c'est le `ON DELETE RESTRICT` de ma migration. |
| « fails on an entry removed from the outlines, names it, and writes nothing » | Une leçon retirée des fichiers arrête le seed, et les autres lignes ne sont pas touchées. |
| « ignores a leftover test- lesson that no file has » | Un reste de test `en-test-...` ne bloque pas le seed. |
| « seeds every outline entry, with positions 1..N per lang and level » | Sur le vrai contenu : positions de 1 à N dans chaque langue et niveau. |

Le `CASCADE` vers `UserLevel` sert dans le nettoyage de ces tests : ils suppriment l'utilisateur d'abord, ses résultats partent avec, et alors seulement les leçons peuvent être supprimées.

Commande (il faut une vraie base, migrée, et un Redis) :

```sh
pnpm --filter @ft/api run test:e2e
```

`make ci` prépare tout : il démarre `db` et `redis`, lance `prisma migrate deploy`, puis ce script. Un autre contrôle, `scripts/check-prisma-drift.sh` (Anaïs), vérifie que `schema.prisma` et les migrations disent la même chose.

## 7. Les concepts à savoir expliquer

**Migration.** On ne modifie jamais la base à la main. On change `schema.prisma`, puis `make migrate-new NAME=...` (qui lance `prisma migrate dev`) écrit un fichier SQL. Ce fichier est commité. Partout ailleurs, `prisma migrate deploy` le joue. Prisma note dans la base les migrations déjà jouées, donc chacune passe une seule fois.

**Une migration jouée ne se modifie plus.** Pour ajouter `content` ou `ready`, Endrit et Bastian ont écrit de **nouvelles** migrations. La mienne n'a pas changé depuis #123.

**Clé naturelle ou clé technique.** `Lesson.id` est une clé naturelle : un texte qui a un sens et que l'auteur choisit. `UserLevel.id` est une clé technique : un UUID généré automatiquement (`@default(uuid())`). J'ai pris la clé naturelle là où un script doit reconnaître la même ligne d'un passage à l'autre.

**Idempotence d'un seed.** Le seed tourne à **chaque** démarrage et à chaque déploiement. Il doit donc pouvoir tourner mille fois sans rien abîmer : pas de doublon, pas d'`id` qui change.

## 8. Questions possibles à la défense

**Q : C'est quoi une migration, et comment elle arrive sur le serveur ?**

R : Un fichier SQL daté, commité dans Git, qui change la structure de la base. Au déploiement, le service `migrate` lance `prisma migrate deploy`, qui joue seulement les migrations pas encore jouées, dans l'ordre.

**Q : Tu as écrit ce SQL à la main ?**

R : Non. J'ai écrit les modèles dans `schema.prisma`, et `prisma migrate dev` a généré le SQL. Il est commité avec le schéma.

**Q : Pourquoi la clé de `Lesson` est un texte et pas un UUID ?**

R : Le seed doit retrouver la même leçon à chaque passage pour la mettre à jour sans casser les résultats qui pointent dessus. Un id écrit par l'auteur ne change jamais. Un UUID généré changerait à chaque création.

**Q : Pourquoi `LessonResult` n'a pas de colonne `id` ?**

R : La paire cours + leçon désigne déjà une seule ligne. En faire la clé primaire garantit aussi la règle « un seul résultat par leçon et par cours » directement dans la base.

**Q : Pourquoi `Restrict` d'un côté et `Cascade` de l'autre ?**

R : Supprimer un compte doit supprimer ses résultats : `Cascade`. Supprimer une leçon ne doit jamais effacer le travail des apprenants : `Restrict`, la base refuse.

**Q : À quoi servent tes deux index ?**

R : `(lang, level, position)` sur `Lesson` : lister les leçons d'un niveau dans l'ordre. `(userLevelId, day)` sur `LessonResult` : compter les leçons finies par un cours un jour donné, pour l'objectif quotidien.

**Q : Pourquoi relancer le seed à chaque déploiement ? Ce n'est pas dangereux ?**

R : Non, parce qu'il est idempotent. Il compare, et n'écrit que ce qui a changé. Et c'est utile : une nouvelle leçon ajoutée dans Git arrive en base au déploiement suivant, sans geste à la main.

**Q : Pourquoi le contenu des leçons est dans des fichiers Git et pas seulement en base ?**

R : Dans Git, il est relu en pull request, il a un historique, et il est le même pour tout le monde. Une base se vide, se recrée, diffère d'une machine à l'autre. Le seed refait la copie à partir des fichiers.

**Q : Le seed, c'est toi ?**

R : Pas l'essentiel. Endrit l'a créé pour les questions (#58). J'ai ajouté la première `seedLessons` (#123). Endrit l'a réécrite pour lire les outlines puis les contenus (#140, #142). Il reste de moi la vérification « jamais supprimée », la comparaison avant d'écrire et la transaction.

**Q : Pourquoi les tests e2e ne tournent plus en parallèle ?**

R : Ils partagent maintenant des lignes de catalogue (les leçons). Deux fichiers en même temps verraient les leçons de test l'un de l'autre. `fileParallelism: false` les lance l'un après l'autre. C'est plus lent ; c'est la limite de ce choix.
