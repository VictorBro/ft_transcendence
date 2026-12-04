# Finir une leçon, atteindre l'objectif quotidien, garder le streak

> PR concernée : **#141** (issue #82), squash `603d286a`, 2 commits d'origine, tous les deux de moi (`lumattei`).
> Fichiers principaux : [goal.ts](../../../../apps/api/src/lessons/goal.ts) et son test, `setGoal` dans [courses.service.ts](../../../../apps/api/src/courses/courses.service.ts), [finish.e2e-spec.ts](../../../../apps/api/test/finish.e2e-spec.ts).
> **À dire tout de suite** : la route que j'avais écrite, `PUT /api/courses/:lang/lessons/:id/result`, **n'existe plus**. Anaïs l'a supprimée dans #190, avec `lesson-stub.guard.ts` et la variable `LESSON_STUB`. Aujourd'hui une leçon se finit par la dernière page d'une tentative (`POST .../attempt/pages/:index`, code d'Anaïs). Mon code qui tourne encore, c'est ce qui se passe **dans la transaction** : le verrou, le calcul du jour, l'objectif et le streak. Voir [§2](#2-ce-qui-reste-de-mon-code).
> **Pas à moi** : les règles pures [roadmap.rules.ts](../../../../apps/api/src/lessons/roadmap.rules.ts) (Anaïs, #120), les tentatives [attempts.service.ts](../../../../apps/api/src/lessons/attempts.service.ts) (Anaïs, #190), les XP [gamification.ts](../../../../apps/api/src/lessons/gamification.ts) (Anaïs, #180), [course-lookup.ts](../../../../apps/api/src/lessons/course-lookup.ts) (Endrit, #128), le lecteur de leçon dans le navigateur (Bastian, #192).
> Modules du sujet : [Gamification](../../../modules/gamification.md) (le streak et l'objectif nourrissent les XP d'Anaïs) et [ORM](../../../modules/orm.md) (transaction et verrou `FOR UPDATE`).
> Parties voisines : [../lesson-tables/README.md](../lesson-tables/README.md) (les tables que j'utilise ici), [../time-zone/README.md](../time-zone/README.md) (le fuseau de l'apprenant).
> Suite de ce fichier : [concepts.md](concepts.md) (les concepts et les questions de défense).

## 1. À quoi ça sert

Un apprenant choisit un **objectif quotidien** : 10, 30 ou 60 minutes par jour. Une leçon vaut 10 minutes. Donc l'objectif, c'est **1, 3 ou 6 leçons par jour**.

Le **streak**, c'est le nombre de **jours d'affilée** où l'objectif a été atteint. Si on rate un jour, il repart de zéro.

Quand l'apprenant finit une leçon, le serveur doit faire quatre choses, toujours ensemble :

1. garder le résultat de la leçon (le **meilleur** score reste) ;
2. compter combien de leçons sont finies **aujourd'hui** ;
3. si le compte atteint l'objectif pour la première fois aujourd'hui : avancer le streak ;
4. donner les XP (code d'Anaïs).

Sans ce code, trois choses iraient mal :

- **Deux onglets en même temps.** Deux fins de leçon arrivent au même instant. Chacune lit « 5 leçons faites », aucune ne voit la 6ᵉ, et l'objectif n'est jamais atteint. Ou les deux le voient atteint et il est récompensé deux fois.
- **Le jour qui change.** « Aujourd'hui » n'est pas le même à Zurich et à Tokyo. Il faut le jour de l'apprenant, pas celui du serveur.
- **Le navigateur qui triche.** Si le navigateur disait lui-même « objectif atteint », n'importe qui pourrait l'envoyer à la main.

### Mots techniques

| Mot | Explication simple |
|---|---|
| **Cours** | Une langue pour un apprenant : une ligne de la table `UserLevel`. Un apprenant qui fait français et allemand a deux cours, donc deux streaks. |
| **Objectif quotidien** (`dailyGoal`) | 10, 30 ou 60 (minutes). `target(goal)` le change en nombre de leçons : `goal / LESSON_MINUTES`, avec `LESSON_MINUTES = 10`. |
| **Streak** | Trois colonnes de `UserLevel` : `streak` (jours d'affilée), `bestStreak` (le record), `lastGoalDay` (le dernier jour où l'objectif a été atteint). |
| **`CourseDay`** | Un jour écrit en texte : `"2026-10-12"`. Pas d'heure. |
| **Transaction** | Un groupe d'écritures que la base fait **en entier ou pas du tout**. Comme un virement : on ne retire pas l'argent sans le déposer. |
| **Verrou de ligne** (`FOR UPDATE`) | « Je prends cette ligne, les autres attendent que j'aie fini. » Comme la clé unique d'une salle : le suivant attend devant la porte. |
| **Condition de course** (race condition) | Deux requêtes lisent la même valeur en même temps, puis écrivent chacune de leur côté. Le résultat dépend de qui arrive en premier. |
| **`upsert`** | « update or insert » : la ligne existe, on la met à jour ; sinon on la crée. |
| **Idempotent** | Faire l'action deux fois donne le même état que la faire une fois. |
| **`tx`** | Le client Prisma **d'une transaction**. Toutes les requêtes faites avec `tx` sont dans la même transaction. |
| **Fonction pure** | Une fonction sans base de données ni horloge : mêmes entrées, même sortie. Facile à tester. |
| **SQL brut** (`$queryRaw`) | Une requête SQL écrite à la main et envoyée par Prisma, quand Prisma n'a pas de fonction pour ça. |

## 2. Ce qui reste de mon code

#141 date du 21 octobre 2026. Depuis, Anaïs a construit les tentatives de leçon (#190) et les XP (#180) par-dessus. Voici, morceau par morceau, ce qui est encore à moi.

| Ce que #141 a ajouté | État aujourd'hui |
|---|---|
| `goal.ts` : `lockCourse`, `currentDay`, `meetGoal`, `latestDay`, le type `GoalOutcome` | **Toujours là, presque à l'identique.** Seul changement : Victor (#193) a sorti trois de mes lignes dans une petite fonction `storedStreak`, pour s'en servir ailleurs. |
| `dayOf` et `latestDay` dans `goal.ts` | `dayOf` : je l'ai **déplacée**, pas écrite. Elle était dans `lessons.service.ts` (Endrit, #128). `latestDay` : j'ai réécrit en fonction une boucle qu'Endrit avait dans `load`, et `load` l'appelle maintenant. |
| Le corps de `LessonsService.finish` (résultat, puis objectif) | **Déplacé par Anaïs** (#190) dans une fonction `applyFinish`, presque ligne pour ligne. Elle y a ajouté `best`, puis l'appel à `award` pour les XP (#180). Bastian a ajouté `readyOnly: true` (#171). |
| La méthode `LessonsService.finish` | Elle existe encore, en quelques lignes, mais **aucune route ne l'appelle**. Seul le seed des apprenants de démo d'Endrit s'en sert ([demo.ts](../../../../apps/api/src/demo/demo.ts)). |
| La route `PUT .../lessons/:id/result`, `FinishLessonDto`, `FinishResultDto` | **Supprimés** par Anaïs (#190). |
| `lesson-stub.guard.ts` et `LESSON_STUB` (`.env.example`, `compose.yml`, `ci.yml`, `vitest.config.e2e.mts`) | **Supprimés** par Anaïs (#190). |
| `setGoal` dans `courses.service.ts` (transaction, verrou, `meetGoal`) | **Toujours à moi.** Victor a ajouté l'envoi du message temps réel après le commit (#181). Anaïs a ajouté `award` (#180). |
| `courses.controller.ts` | Une ligne de moi, toujours là : `this.courses.setGoal(user, lang, body, new Date())`. |
| `goal.spec.ts` | À moi. Anaïs a ajouté 4 champs XP à la ligne de test (#180). |
| `courses.service.spec.ts`, bloc `setGoal` | À moi, complété par Victor (sockets, #181) et Anaïs (XP, #180). |
| `finish.e2e-spec.ts` | Les histoires sont les miennes. Anaïs l'a **réécrit** (#190) pour jouer les leçons par les tentatives, puisque ma route n'existe plus. |

En une phrase : **la porte d'entrée a changé, la pièce derrière est restée**. La route et le garde sont partis. Le verrou, le jour, l'objectif et le streak sont mon code, et ils tournent à chaque leçon finie.

## 3. Les fichiers

| Fichier | Rôle | Auteur |
|---|---|---|
| [goal.ts](../../../../apps/api/src/lessons/goal.ts) | Le verrou du cours (`lockCourse`), le jour du cours (`currentDay`), l'objectif et le streak (`meetGoal`). | moi (#141), retouché par Victor (#193) |
| [goal.spec.ts](../../../../apps/api/src/lessons/goal.spec.ts) | Tests unitaires de `lockCourse`, `meetGoal`, `latestDay`. | moi (#141), 4 champs d'Anaïs (#180) |
| [lessons.service.ts](../../../../apps/api/src/lessons/lessons.service.ts) | `applyFinish` : écrit le résultat, appelle `meetGoal` puis `award`. `finish` : pour la démo seulement. Le reste du fichier (`today`, `lessons`...) est d'Endrit (#128). | mon code de #141, déplacé par Anaïs (#190, #180) |
| [courses.service.ts](../../../../apps/api/src/courses/courses.service.ts) | `setGoal` : changer l'objectif sous le même verrou. Le reste du fichier est d'Anaïs (#60). | moi pour `setGoal` (#141), Victor (#181), Anaïs (#180) |
| [courses.controller.ts](../../../../apps/api/src/courses/courses.controller.ts) | `PATCH /api/courses/:lang` : passe l'utilisateur entier et `new Date()` à `setGoal`. | Anaïs (#60), une ligne de moi |
| [courses.service.spec.ts](../../../../apps/api/src/courses/courses.service.spec.ts) | Tests unitaires du service, dont le bloc `setGoal`. | Anaïs (#60), moi (#141), Victor, Anaïs |
| [finish.e2e-spec.ts](../../../../apps/api/test/finish.e2e-spec.ts) | Tests sur une vraie base : une journée à objectif 30, deux fins en même temps, baisse de l'objectif. | moi (#141), réécrit par Anaïs (#190), retouché par Bastian (#171) et Anaïs (#180) |
| [roadmap.rules.ts](../../../../apps/api/src/lessons/roadmap.rules.ts) | Les règles pures : `target`, `isMet`, `merge`, `metOn`, `courseDay`, `localDay`. | **pas à moi** : Anaïs (#120) |
| [attempts.service.ts](../../../../apps/api/src/lessons/attempts.service.ts), [attempts.controller.ts](../../../../apps/api/src/lessons/attempts.controller.ts) | Les routes de tentative. `submit` appelle `lockCourse` puis `applyFinish` à la dernière page. | **pas à moi** : Anaïs (#190) |
| [gamification.ts](../../../../apps/api/src/lessons/gamification.ts) | `award` : XP, défi du jour, succès. Lit le `GoalOutcome` que `meetGoal` renvoie. | **pas à moi** : Anaïs (#180) |
| [course-lookup.ts](../../../../apps/api/src/lessons/course-lookup.ts) | `checkCourse` (404, 409) et `findLesson` (404). | **pas à moi** : Endrit (#128), Bastian (#171) |
| [schema.prisma](../../../../apps/api/prisma/schema.prisma) | Les colonnes `streak`, `bestStreak`, `lastGoalDay` et la table `LessonResult`. | moi (#123), voir [../lesson-tables/README.md](../lesson-tables/README.md) |

### Diagramme des fichiers et dépendances

```mermaid
flowchart LR
  AC["attempts.controller.ts (Anaïs)"]
  AS["attempts.service.ts : submit (Anaïs)"]
  CC["courses.controller.ts : PATCH :lang"]
  CS["courses.service.ts : setGoal (moi)"]
  LS["lessons.service.ts : applyFinish (mon code, déplacé par Anaïs)"]
  GOAL["goal.ts : lockCourse, currentDay, meetGoal (moi)"]
  RULES["roadmap.rules.ts : isMet, metOn, merge, courseDay (Anaïs)"]
  GAM["gamification.ts : award (Anaïs)"]
  LOOK["course-lookup.ts : checkCourse, findLesson (Endrit)"]
  DB[("PostgreSQL : UserLevel, LessonResult")]
  DEMO["demo.ts : rejoue des leçons (Endrit)"]

  AC --> AS
  AS -->|"lockCourse"| GOAL
  AS -->|"dernière page"| LS
  AS --> LOOK
  CC --> CS
  CS -->|"lockCourse, currentDay, meetGoal"| GOAL
  CS --> LOOK
  CS --> GAM
  LS -->|"currentDay, meetGoal"| GOAL
  LS --> GAM
  LS -->|"merge, target"| RULES
  GOAL -->|"isMet, metOn, courseDay"| RULES
  GOAL --> DB
  LS --> DB
  DEMO -->|"finish"| LS
```

## 4. Le code, morceau par morceau

### 4.1 Pourquoi des fonctions simples et pas un service

`goal.ts` ne contient pas de classe Nest. Ce sont des fonctions qui reçoivent `tx` en premier paramètre. Le commentaire en tête du fichier dit pourquoi :

```ts
/*
 * The writes on a course's day: the lock, and the goal it protects.
 * Plain functions, not a service: finish (lessons.service.ts) and setGoal
 * (courses.service.ts) both call them with their own `tx`, so CoursesModule
 * needs no new provider and the two modules never import each other.
 */
```

Deux appelants (finir une leçon, changer l'objectif) ont chacun leur transaction. Ils me passent leur `tx`, et mon code écrit **dans leur transaction**. Pas de module à importer dans l'autre.

### 4.2 `lockCourse` : un seul à la fois par cours

```ts
export async function lockCourse(
  tx: Prisma.TransactionClient,
  userId: string,
  lang: Language,
): Promise<UserLevel | null> {
  await tx.$queryRaw`
    SELECT id FROM "UserLevel"
    WHERE "userId" = ${userId}::uuid AND "lang" = ${lang}::"Language"
    FOR UPDATE`;
  return tx.userLevel.findUnique({ where: { userId_lang: { userId, lang } } });
}
```

- `SELECT ... FOR UPDATE` lit la ligne du cours **et la verrouille** jusqu'à la fin de la transaction. Une deuxième transaction qui fait le même `SELECT ... FOR UPDATE` sur la même ligne **attend**. Quand la première a fini, la deuxième continue et lit ce que la première a écrit.
- **Pourquoi du SQL brut ?** Prisma n'a pas de fonction pour `FOR UPDATE`. C'est une des trois requêtes brutes du projet (voir [le module ORM](../../../modules/orm.md)).
- **Pourquoi deux requêtes ?** La première ne sert qu'au verrou (`SELECT id`). La deuxième relit la ligne **par Prisma**. Ainsi les colonnes gardent leurs noms et leurs types, même quand `UserLevel` gagne des colonnes (les XP d'Anaïs sont arrivés après, sans rien casser ici). C'est une correction de la relecture : mon premier commit faisait `SELECT *` en brut.
- `${userId}` dans un gabarit `$queryRaw` est un **paramètre** envoyé à part, pas du texte collé dans le SQL. Pas d'injection possible.
- Pas de cours : la fonction renvoie `null`. C'est `checkCourse` (Endrit) qui décide de l'erreur.
- Le verrou tient **une ligne** : un cours. Deux apprenants différents ne s'attendent jamais. Le français et l'allemand du même apprenant non plus.

### 4.3 `currentDay` : c'est quoi « aujourd'hui » ?

```ts
export async function currentDay(
  tx: Prisma.TransactionClient,
  course: UserLevel,
  timeZone: string,
  now: Date,
): Promise<CourseDay> {
  const newest = await tx.lessonResult.findFirst({
    where: { userLevelId: course.id },
    orderBy: { day: 'desc' },
    select: { day: true },
  });
  return courseDay(now, timeZone, latestDay([newest?.day, course.lastGoalDay]));
}
```

Trois idées :

1. **Le jour est celui de l'apprenant.** `timeZone` vient de `user.timeZone`, la colonne que j'ai ajoutée dans #109 ([../time-zone/README.md](../time-zone/README.md)). `courseDay` (Anaïs) appelle `localDay`, qui demande à `Intl.DateTimeFormat` quel jour il est dans ce fuseau. À 23 h 30 UTC, c'est déjà demain à Zurich.
2. **Le jour ne recule jamais.** Si l'apprenant prend l'avion vers l'ouest, son heure locale recule. Il pourrait retomber sur un jour déjà fait. `latestDay` donne le jour le plus récent qu'on connaît (dernier résultat, dernier objectif atteint), et `courseDay` ne descend jamais en dessous.
3. **`now` est un paramètre.** Le contrôleur fait `new Date()` une fois par requête et le passe. Un test peut donc donner n'importe quelle date.

Les deux petites fonctions à côté :

```ts
export function dayOf(date: Date): CourseDay {
  return date.toISOString().slice(0, 10);
}

export function latestDay(dates: (Date | null | undefined)[]): CourseDay | null {
  const days = dates.filter((date) => date != null).map(dayOf);
  return days.sort().at(-1) ?? null;
}
```

Les colonnes `day` et `lastGoalDay` sont de type `@db.Date` : un jour sans heure. Prisma les rend comme une `Date` à minuit UTC. `dayOf` garde les 10 premiers caractères. Les jours écrits `"2026-10-12"` se trient comme du texte : l'ordre alphabétique est l'ordre des dates.

### 4.4 `meetGoal` : l'objectif est-il atteint, et pour la première fois ?

```ts
  // One row per lesson, so this counts each lesson finished that day once.
  const doneCount = await tx.lessonResult.count({
    where: { userLevelId: course.id, day: new Date(day) },
  });
  let streak = storedStreak(course);

  // metOn moves lastGoalDay only onto a new day: never for a day already met,
  // nor for a day before it, so lastGoalDay can never go back.
  const met = metOn(streak, day);
  const justMet =
    isMet(doneCount, DailyGoalSchema.parse(course.dailyGoal)) &&
    met.lastGoalDay !== streak.lastGoalDay;
  if (justMet) {
    streak = met;
    await tx.userLevel.update({
      where: { id: course.id },
      data: { ...streak, lastGoalDay: new Date(day) },
    });
  }

  return { justMet, doneCount, streak: streak.streak, bestStreak: streak.bestStreak };
```

Pas à pas :

1. **Compter.** Combien de lignes `LessonResult` ce cours a-t-il pour ce jour ? Il y a **une ligne par leçon** (clé primaire `userLevelId` + `lessonId`). Une leçon refaite six fois dans la journée compte donc une fois. Le score ne compte pas ici : une leçon ratée est quand même une leçon faite.
2. **Calculer le streak d'après.** `metOn` (Anaïs) dit ce que deviendrait le streak si ce jour était atteint : le jour suivant `lastGoalDay` → `streak + 1` ; un trou → `1` ; le même jour ou un jour d'avant → rien ne change.
3. **Décider.** `justMet` est vrai si le compte atteint l'objectif (`isMet`) **et** si `metOn` a vraiment déplacé `lastGoalDay`. La deuxième moitié empêche d'atteindre deux fois le même jour, et empêche `lastGoalDay` de reculer. Elle vient de la relecture : ma première version comparait seulement `streak.lastGoalDay !== day`.
4. **Écrire seulement si c'est nouveau.** Sinon, aucune écriture.
5. **Renvoyer `GoalOutcome`.** Anaïs le lit dans `award` pour donner `GOAL_XP` (20) quand `justMet` est vrai, et les succès de streak avec `bestStreak`.

Cette fonction lit puis écrit. Ce n'est sûr **que** parce que l'appelant tient le verrou de `lockCourse`. Le paramètre `course` doit être la ligne lue après le verrou.

### 4.5 `applyFinish` : le résultat, puis l'objectif

C'était le corps de ma méthode `finish`. Anaïs l'a déplacé ici (#190) pour l'appeler depuis ses tentatives.

```ts
  const day = await currentDay(tx, course, timeZone, now);
  const key = { userLevelId: course.id, lessonId: lesson.id };
  const old = await tx.lessonResult.findUnique({
    where: { userLevelId_lessonId: key },
    select: RESULT_SELECT,
  });

  const result = merge(old ? toRuleResult(old) : undefined, lesson, score, day, now);
  const data = { score: result.score, day: new Date(day), finishedAt: now };
  await tx.lessonResult.upsert({
    where: { userLevelId_lessonId: key },
    create: { ...key, ...data },
    update: data,
  });

  const goal = await meetGoal(tx, course, day);
  // A lesson finished twice in a day counts once: the first time.
  const countedToday = old === null || dayOf(old.day) !== day;
```

- `merge` (Anaïs) garde le **meilleur score** : `Math.max(old?.score ?? 0, score)`. Mais `day` et `finishedAt` passent toujours à cette fin-ci, même si le score est moins bon.
- `upsert` sur la clé `userLevelId_lessonId` : jamais deux lignes pour la même leçon du même cours.
- `countedToday` : vrai si cette leçon n'avait pas encore de résultat aujourd'hui.
- Ensuite viennent `award(...)` et la réponse (Anaïs, #180) : `countedToday`, `doneCount`, `target`, `goalJustMet`, `best`, puis `xpGained`, `challengeJustDone`, `newAchievements`.

### 4.6 Par où passe la fin d'une leçon aujourd'hui (code d'Anaïs)

```ts
    const { closed, page } = await this.prisma.$transaction(async (tx) => {
      const course = checkCourse(await lockCourse(tx, user.id, lang), { placed: true });
      const { lesson, source } = await findSource(tx, lang, id, { share: true });
      // ...
      if (result.closed) {
        // ...
        const score = shared.player.storedScore(total);
        const finish = await applyFinish(tx, course, lesson, score, user.timeZone, now);
        results = { ...sheet, finish };
      }
```

C'est `AttemptsService.submit`, la route `POST /api/courses/:lang/lessons/:id/attempt/pages/:index`. Ce qu'il faut retenir :

- La transaction commence par **mon** `lockCourse`. Tout le reste se passe sous le verrou.
- Le score n'est **pas dans la requête**. Le serveur le calcule avec les réponses qu'il a gardées. Le commentaire du contrôleur dit : « No route takes a score. »
- Si la page n'est pas la dernière, `applyFinish` n'est pas appelé.

### 4.7 `setGoal` : baisser l'objectif peut l'atteindre

```ts
    const course = await this.prisma.$transaction(async (tx) => {
      const locked = checkCourse(await lockCourse(tx, user.id, lang));
      const course = await tx.userLevel.update({
        where: { id: locked.id },
        data: { dailyGoal: dto.dailyGoal },
      });
      await tx.user.update({ where: { id: user.id }, data: { activeLang: lang } });

      const day = await currentDay(tx, course, user.timeZone, now);
      const goal = await meetGoal(tx, course, day);
      await award(tx, course, day, { type: 'goal', goal });
      return CourseSchema.parse(course);
    });
```

L'apprenant a fait 3 leçons avec un objectif de 60 (6 leçons). Il passe à 30 (3 leçons). Son jour est atteint **sans finir de leçon**. Donc `setGoal` doit aussi appeler `meetGoal`, et sous le **même verrou** : sinon un changement d'objectif et une fin de leçon au même moment pourraient atteindre le jour deux fois.

- `meetGoal` reçoit `course`, la ligne **après** l'écriture du nouvel objectif. C'est ce que demande son commentaire.
- Monter l'objectif ne retire jamais un jour atteint : `meetGoal` n'écrit que pour avancer.
- Avant #141, `setGoal` prenait `userId` et écrivait l'objectif sans verrou ni calcul du jour (code d'Anaïs, #60). J'ai changé sa signature pour recevoir `user` (pour `user.timeZone`) et `now`.
- La ligne `award` est d'Anaïs. L'envoi `course:updated` après le commit est de Victor.

### 4.8 Ce que #141 avait ajouté et qui a disparu

À savoir expliquer si on me demande « c'était quoi, `LESSON_STUB` ? ».

Quand j'ai écrit #141, la page de leçon n'existait pas encore. Ma route recevait le score dans le corps : `PUT .../result { score }`. Un score envoyé par le navigateur, ce n'est pas sûr. Je l'ai donc cachée derrière un garde, `LessonStubGuard` : si `process.env.LESSON_STUB` ne valait pas `'true'`, la route répondait `404 lesson.notFound`. Le serveur déployé ne mettait jamais cette variable.

Les quatre réglages que #141 a ajoutés (lus dans `git show 603d286a`), tous retirés par #190 :

| Fichier | Ce que #141 avait mis |
|---|---|
| `.env.example` | `LESSON_STUB=true`, avec un commentaire : ne jamais la mettre sur le serveur déployé. |
| `compose.yml` | `LESSON_STUB: ${LESSON_STUB:-true}` dans l'environnement du service `api`. |
| `.github/workflows/ci.yml` | `-e LESSON_STUB=true` sur le conteneur qui lance les tests de l'API. |
| `apps/api/vitest.config.e2e.mts` | `LESSON_STUB: 'true'` dans `env`, pour que le test tourne quelle que soit la façon de lancer vitest. |

Aujourd'hui aucun de ces fichiers ne contient `LESSON_STUB`.

## 5. Diagrammes

### 5.1 Séquence : la dernière page d'une leçon

```mermaid
sequenceDiagram
  autonumber
  participant B as Navigateur (lecteur de Bastian)
  participant C as AttemptsController (Anaïs)
  participant S as AttemptsService.submit (Anaïs)
  participant G as goal.ts (moi)
  participant F as applyFinish
  participant A as award (Anaïs)
  participant DB as PostgreSQL

  B->>C: POST .../attempt/pages/:index avec attemptId et answers
  C->>S: submit(user, lang, id, index, body, new Date())
  S->>DB: BEGIN
  S->>G: lockCourse(tx, userId, lang)
  G->>DB: SELECT id FROM UserLevel ... FOR UPDATE
  G->>DB: userLevel.findUnique
  DB-->>S: la ligne du cours, verrouillée
  S->>S: note la page, calcule le score (serveur)
  S->>F: applyFinish(tx, course, lesson, score, timeZone, now)
  F->>G: currentDay
  G->>DB: dernier jour de résultat
  G-->>F: day
  F->>DB: lessonResult.upsert (meilleur score)
  F->>G: meetGoal(tx, course, day)
  G->>DB: lessonResult.count pour ce jour
  alt objectif atteint pour la première fois ce jour
    G->>DB: userLevel.update (streak, bestStreak, lastGoalDay)
  end
  G-->>F: GoalOutcome
  F->>A: award(tx, course, day, finish)
  A->>DB: xp, défi, succès
  F-->>S: finish (doneCount, goalJustMet, xpGained...)
  S->>DB: lessonAttempt.update puis COMMIT (le verrou tombe)
  S-->>B: 200, la page de résultats
```

### 5.2 Décision : `meetGoal`

```mermaid
flowchart TD
  A["meetGoal(tx, course, day)"] --> B["doneCount = nombre de LessonResult du cours pour ce jour"]
  B --> C{"doneCount >= objectif / 10 ?"}
  C -->|"non"| N["justMet = false, rien n'est écrit"]
  C -->|"oui"| D{"day est après lastGoalDay ?"}
  D -->|"non : jour déjà atteint, ou jour plus ancien"| N
  D -->|"oui"| E{"day est le lendemain de lastGoalDay ?"}
  E -->|"oui"| F["streak + 1"]
  E -->|"non : premier jour ou trou"| G["streak = 1"]
  F --> H["bestStreak = max(bestStreak, streak)"]
  G --> H
  H --> I["UPDATE UserLevel : streak, bestStreak, lastGoalDay = day"]
  I --> J["justMet = true"]
```

### 5.3 Deux fins de leçon en même temps

```mermaid
flowchart TD
  A["Requête 1 : fin de la 5e leçon"] --> L1["SELECT ... FOR UPDATE : obtient le verrou"]
  B["Requête 2 : fin de la 6e leçon"] --> L2["SELECT ... FOR UPDATE : attend"]
  L1 --> W1["écrit son résultat, compte 5, objectif 6 pas atteint"]
  W1 --> C1["COMMIT : le verrou tombe"]
  C1 --> L2
  L2 --> R2["lit le cours à jour"]
  R2 --> W2["écrit son résultat, compte 6"]
  W2 --> M2["objectif atteint : streak écrit une fois"]
  M2 --> C2["COMMIT"]
```

### 5.4 Les erreurs avant d'écrire

```mermaid
flowchart TD
  A["Requête de fin de page"] --> S{"session valide ?"}
  S -->|"non"| E401["401 auth.sessionRequired"]
  S -->|"oui"| L{"le cours existe ? (lockCourse puis checkCourse)"}
  L -->|"non"| E404a["404 course.notFound"]
  L -->|"oui"| P{"le cours a un niveau ?"}
  P -->|"non"| E409a["409 course.notPlaced"]
  P -->|"oui"| F{"la leçon existe, dans cette langue, et prête ?"}
  F -->|"non"| E404b["404 lesson.notFound"]
  F -->|"oui"| T{"bonne tentative, bonne page, pas déjà envoyée ?"}
  T -->|"non"| E409b["409 attempt.stale"]
  T -->|"oui"| V{"réponses au bon format ?"}
  V -->|"non"| E400["400 attempt.invalidAnswer"]
  V -->|"oui"| OK["200 : page notée, et applyFinish si c'est la dernière"]
```

Les deux derniers losanges sont le code d'Anaïs. Les deux d'avant viennent de `checkCourse` et `findLesson` d'Endrit. Une erreur lancée dans la transaction l'**annule** : rien n'est écrit.

## 6. Un exemple concret pas à pas

Les valeurs sont celles de [goal.spec.ts](../../../../apps/api/src/lessons/goal.spec.ts). Léa apprend le français. Son cours : `dailyGoal: 30`, `streak: 2`, `bestStreak: 5`, `lastGoalDay: 2026-10-11`. Son fuseau est `Europe/Paris`. Elle a déjà fini 2 leçons aujourd'hui. Elle envoie la dernière page de la 3ᵉ, le 12 octobre 2026 à 12 h 00 UTC.

1. Le contrôleur fait `new Date()` : `2026-10-12T12:00:00.000Z`.
2. `submit` ouvre une transaction. `lockCourse(tx, userId, 'fr')` verrouille sa ligne `UserLevel` et la relit.
3. `checkCourse(..., { placed: true })` : le cours existe et a un niveau. On continue.
4. Le serveur note la page et calcule le score de la leçon. Disons 80.
5. `applyFinish` appelle `currentDay`. Le dernier résultat est du `2026-10-12`, `lastGoalDay` du `2026-10-11` : `latestDay` donne `"2026-10-12"`. À Paris il est 14 h le 12 : `localDay` donne `"2026-10-12"`. Le jour du cours est `"2026-10-12"`.
6. Pas d'ancien résultat pour cette leçon : `merge` donne `score: 80`. `upsert` crée la ligne. `countedToday` vaut `true`.
7. `meetGoal` compte : 3 lignes pour ce jour. `target(30)` vaut 3. `isMet(3, 30)` est vrai.
8. `metOn({ streak: 2, bestStreak: 5, lastGoalDay: '2026-10-11' }, '2026-10-12')` : le 11 est la veille du 12, donc `streak: 3`, `bestStreak: 5`, `lastGoalDay: '2026-10-12'`. `lastGoalDay` a bougé : `justMet` est vrai.
9. `userLevel.update` écrit `{ streak: 3, bestStreak: 5, lastGoalDay: 2026-10-12 }`.
10. `meetGoal` renvoie `{ justMet: true, doneCount: 3, streak: 3, bestStreak: 5 }`.
11. `award` (Anaïs) ajoute les XP : la leçon, plus `GOAL_XP` parce que `justMet` est vrai.
12. La réponse contient `countedToday: true`, `doneCount: 3`, `target: 3`, `goalJustMet: true`, `best: 80`. La transaction est validée, le verrou tombe.

Si Léa refait la même leçon une heure plus tard et obtient 60 : la ligne garde `score: 80`, `countedToday` est `false`, `doneCount` reste 3, `metOn` ne bouge pas (`day <= lastGoalDay`), `goalJustMet` est `false`. Rien n'est compté deux fois.

## 7. Les tests

| Test | Ce qu'il prouve |
|---|---|
| `goal.spec.ts` : « locks the row with FOR UPDATE, then reads it through Prisma » | Le SQL contient `FOR UPDATE`, et il part **avant** le `findUnique`. |
| `goal.spec.ts` : « meets the day after the last one met... » | 3 leçons, objectif 30, lendemain du dernier jour atteint : streak 2 → 3, écrit en base. |
| `goal.spec.ts` : « writes nothing while the goal is not reached » | 2 leçons sur 3 : aucun `update`. |
| `goal.spec.ts` : « never meets the same day twice » | Jour déjà atteint : `justMet` faux, aucun `update`. |
| `goal.spec.ts` : « never moves lastGoalDay back to a day before it » | Un jour plus ancien ne fait pas reculer `lastGoalDay`. |
| `goal.spec.ts` : `latestDay` (2 tests) | Le jour le plus récent, en sautant `null` et `undefined` ; `null` sans aucun jour. |
| `courses.service.spec.ts` : « locks the course, then writes the goal alone on it » | `setGoal` verrouille avant d'écrire. |
| `courses.service.spec.ts` : « meets the day when the lower goal is already reached » | 60 → 30 avec 3 leçons faites : le streak est écrit. |
| `finish.e2e-spec.ts` : « a day at goal 30 » (5 tests) | Sur une vraie base : première fin comptée ; même leçon refaite = une seule ligne, meilleur score ; 3ᵉ leçon = objectif atteint, streak 1 ; refaite en moins bien = score gardé, jour pas atteint deux fois ; un streak par cours. |
| `finish.e2e-spec.ts` : « meets the day once when two finishes arrive at the same time » | **Le test du verrou.** Le test prend lui-même le verrou, envoie les deux dernières pages, attend que les deux soient en file (`pg_blocking_pids`), puis lâche. Résultat : `goalJustMet` vaut `[false, true]`, `doneCount` `[5, 6]`, `streak: 1`. |
| `finish.e2e-spec.ts` : « meets the day when the goal drops under what is done, and keeps it when it rises » | `PATCH` 60 → 30 atteint le jour ; 30 → 60 ne le retire pas. |
| `finish.e2e-spec.ts` : « has no route that takes a score » | Mon ancienne route `PUT .../result` répond 404. |

Les règles pures (`metOn`, `courseDay`, `merge`...) sont testées dans [roadmap.rules.spec.ts](../../../../apps/api/src/lessons/roadmap.rules.spec.ts), d'Anaïs.

Commandes :

```sh
pnpm --filter @ft/api exec vitest run src/lessons/goal.spec.ts
pnpm --filter @ft/api exec vitest run src/courses/courses.service.spec.ts
pnpm --filter @ft/api run test:e2e
```

La troisième lance tous les tests e2e de l'API. Il lui faut une vraie base et un vrai Redis, et les migrations appliquées. `make ci` fait tout ça : il démarre `db` et `redis`, lance `prisma migrate deploy`, puis `test:e2e`.

## 8. Les concepts à savoir expliquer

Dans [concepts.md](concepts.md#8-les-concepts-à-savoir-expliquer) : transaction interactive, verrou de ligne, niveau d'isolation, contrainte d'unicité, idempotence, horloge passée en paramètre, type `DATE`.

## 9. Questions possibles à la défense

Dans [concepts.md](concepts.md#9-questions-possibles-à-la-défense) : 16 questions avec leur réponse courte.
