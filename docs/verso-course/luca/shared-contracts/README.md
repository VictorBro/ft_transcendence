# Les contrats des cours et du placement dans `@ft/shared`

> PR concernée : **#59** « feat(shared): course and placement contracts » (squash `694673f`, 2026-09-18), 8 fichiers.
> Fichiers principaux, dans `packages/shared/src/schemas/` : `course.ts`, `placement.ts`, six codes dans `errors.ts`, les blocs `course` et `placement` de `schemas.test.ts`. Plus les phrases de ces codes dans `apps/web/messages/{en,fr,de}.json`.
> **Pas à moi** : dans #59, le commit `4160d1f` est de Victor (une assertion de test, un commentaire). Depuis, Anaïs (#60), Victor (#64, et un commit dans #104), Bastian (#71) et Endrit (#126) ont complété les deux fichiers. Le pipe de validation est d'Endrit (#126).
> Module du sujet : [Framework](../../../modules/framework.md) (majeur), et l'exigence obligatoire « validation des deux côtés ».

## 1. À quoi ça sert

Le site est fait de deux programmes : le **web** (Next.js) et l'**API** (NestJS). Ils se parlent en JSON. Pour démarrer un cours, le web envoie `{ "lang": "de", "dailyGoal": 30 }` et l'API répond `{ "lang": "de", "level": null, "dailyGoal": 30 }`.

Si chacun décrit ces objets de son côté, les deux descriptions finissent par différer. Un **contrat** est la description unique de ce qui passe sur le réseau. Elle vit dans un troisième paquet, `packages/shared`, que les deux programmes importent. On la change à un seul endroit, et le compilateur montre quoi corriger des deux côtés.

Le sujet l'exige (cité dans [two-factor-auth.md](../../../modules/two-factor-auth.md)) : « All forms and user inputs must be properly validated in both the frontend and backend. »

**Pourquoi le contrat avant le reste.** J'ai écrit #59 **avant** qu'il existe une API des cours ou une page. Ensuite, trois personnes ont travaillé en même temps sans s'attendre :

| PR | Qui | Quoi | Fusion |
|---|---|---|---|
| #59 | moi | les contrats | 2026-09-18, 02 h 23 |
| #60 | Anaïs | l'API des cours | 2026-09-18, 12 h 37 |
| #67 | moi | la page d'onboarding, qui appelle cette API | 2026-09-23 |
| #71 | Bastian | l'API du test de placement | 2026-09-27 |

### Mots techniques

| Mot | Explication simple |
|---|---|
| **Contrat** | La forme fixée d'un message entre le web et l'API. Comme un formulaire officiel : les cases sont décidées d'avance. |
| **Schéma (Zod)** | Un contrat écrit avec la bibliothèque Zod : `z.object({ lang: ..., dailyGoal: ... })`. |
| **`parse` / `safeParse`** | Vérifier une valeur avec un schéma. `parse` lance une erreur. `safeParse` renvoie `{ success: false, error }`. |
| **`z.infer`** | Donne le type TypeScript qui correspond au schéma. |
| **DTO** | La classe que NestJS attend comme corps de requête. Ici, elle est fabriquée à partir du schéma. |
| **Pipe** | Dans NestJS, un contrôle des données d'une requête **avant** la méthode du contrôleur. |
| **Code d'erreur** | Un mot comme `course.invalidGoal` à la place d'une phrase. Le web le traduit. |

## 2. Les fichiers

| Fichier | Rôle | Auteur |
|---|---|---|
| [course.ts](../../../../packages/shared/src/schemas/course.ts) | Les schémas d'un cours. | moi (#59), puis Anaïs (#60), Victor (#64), Endrit (#126) |
| [placement.ts](../../../../packages/shared/src/schemas/placement.ts) | Les schémas du test de placement. | moi (#59), puis Bastian (#71), Victor (dans #104), Endrit (#126) |
| [errors.ts](../../../../packages/shared/src/schemas/errors.ts), [index.ts](../../../../packages/shared/src/schemas/index.ts) | `ERROR_CODES`, la liste de tous les codes ; les ré-exports. | équipe ; à moi : six codes et les lignes `./course`, `./placement` (#59) |
| [schemas.test.ts](../../../../packages/shared/src/schemas/schemas.test.ts) | Les tests des schémas. | équipe ; mes 7 tests de #59 |
| [item.ts](../../../../packages/shared/src/schemas/item.ts), [language.ts](../../../../packages/shared/src/schemas/language.ts) | `LevelSchema`, `OPTIONS_PER_ITEM`, `LanguageSchema`... : les briques que je réutilise. | pas à moi |
| [validation.pipe.ts](../../../../apps/api/src/validation.pipe.ts) | `CodeValidationPipe` : répond 400 avec des codes. | Endrit (#126) |
| [courses.dto.ts](../../../../apps/api/src/courses/courses.dto.ts), [placement.dto.ts](../../../../apps/api/src/placement/placement.dto.ts) | Les DTO fabriqués à partir des schémas. | Anaïs (#60), Bastian (#71) |
| [courses-client.ts](../../../../apps/web/lib/courses/courses-client.ts) | Les appels du navigateur vers l'API des cours. | moi (#67), voir [../onboarding/README.md](../onboarding/README.md) |

```mermaid
flowchart LR
  ITEM["item.ts, language.ts"]
  COURSE["course.ts"]
  PLACE["placement.ts"]
  ERR["errors.ts (ERROR_CODES)"]
  IDX["index.ts, compilé vers dist/"]
  DTO["API : courses.dto.ts, placement.dto.ts"]
  PIPE["API : CodeValidationPipe (Endrit)"]
  SVC["API : services (CourseSchema.parse)"]
  WEB["web : courses-client.ts"]
  MSG["web : messages en, fr, de"]

  COURSE --> ITEM
  PLACE --> ITEM
  IDX --> COURSE
  IDX --> PLACE
  IDX --> ERR
  DTO -->|"import @ft/shared"| IDX
  SVC -->|"import @ft/shared"| IDX
  WEB -->|"import @ft/shared"| IDX
  PIPE -->|"valide le corps avec"| DTO
  MSG -.->|"une phrase par code"| ERR
```

## 3. Le code, morceau par morceau

Qui a écrit quoi, schéma par schéma : [section 7](#7-ce-qui-reste-de-mon-code).

### 3.1 `course.ts`

```ts
export const DAILY_GOALS = [10, 30, 60] as const;
export const DailyGoalSchema = z.literal(DAILY_GOALS, 'course.invalidGoal');
export type DailyGoal = z.infer<typeof DailyGoalSchema>;
```

L'objectif du jour vaut 10, 30 ou 60 minutes, rien d'autre : chaque valeur est un bouton dans l'interface. `z.infer` donne le type `10 | 30 | 60`. *(Ma règle ; `DAILY_GOALS` est de Victor, le code d'Endrit.)*

```ts
export const CourseSchema = z.object({
  lang: LanguageSchema,
  /** Null until the placement exam decides one. */
  level: LevelSchema.nullable(),
  dailyGoal: DailyGoalSchema,
});
export type Course = z.infer<typeof CourseSchema>;

/** No level here: only the placement exam sets it. */
export const StartCourseSchema = z.object({
  lang: LanguageSchema,
  dailyGoal: DailyGoalSchema,
});
```

*(À moi, inchangés.)* Un cours, c'est une langue, un niveau, un objectif. `level` est `nullable` : un cours tout neuf n'a pas encore de niveau. `StartCourseSchema` est le corps de `POST /api/courses`. Il n'a pas de `level` : on ne se donne pas un niveau en démarrant un cours.

### 3.2 `placement.ts`

```ts
export const PLACEMENT_ROUNDS = { perCategory: 2, maxMistakes: 1 } as const;
```

*(À moi, inchangé.)* Les règles du test : 2 questions par catégorie, 1 erreur permise par niveau. L'API les lit dans [placement-question.service.ts](../../../../apps/api/src/placement/placement-question.service.ts) : `PLACEMENT_ROUNDS.perCategory * QUESTION_CATEGORIES.length`, soit 2 × 3 = 6.

```ts
export const PlacementQuestionSchema = z
  .strictObject({
    lang: LanguageSchema,
    questionId: z.uuid(),
    // ...
    options: z.array(z.string().min(1)).length(OPTIONS_PER_ITEM),
    /** Two clocks, so a reload resumes the countdown instead of restarting it. */
    timeLimitS: z.number().int().positive(),
    remainingS: z.number().int().min(0),
    // ...
  })
```

*(Ma structure ; retouchée par Bastian et Victor.)* C'est une question **telle que le navigateur la reçoit**. Le point important : **la bonne réponse n'y est pas**. En base, la ligne de la question contient `answer`. Un objet Zod normal retire les champs en trop sans rien dire. Un objet **strict** les refuse : si l'API envoie `answer` par erreur, le `parse` échoue. La fuite devient une erreur visible. Les deux horloges servent au rechargement de page : le compte à rebours reprend au lieu de repartir de zéro.

```ts
/** Nullable but not optional: null is a timeout, scored wrong; absent is a broken client. */
export const SubmitAnswerSchema = z.object({
  questionId: z.uuid('placement.questionMismatch'),
  choice: z.string('placement.invalidChoice').min(1, 'placement.invalidChoice').nullable(),
});
```

*(À moi ; les codes sont d'Endrit.)* `choice` est `nullable` mais **pas** `optional`. `null` veut dire « temps écoulé » (compté faux). Un champ absent veut dire « le client est cassé » : c'est refusé, pas compté comme une mauvaise réponse.

`PlacementReportEntrySchema` (une ligne du bilan) et `PlacementResultSchema` (le verdict) sont le seul endroit où une bonne réponse est publiée.

### 3.3 Les six codes d'erreur

Dans #59 j'ai ajouté à `ERROR_CODES` : `course.alreadyStarted`, `course.notFound`, `placement.inProgress`, `placement.notFound`, `placement.expired`, `placement.poolExhausted`. L'API les lève elle-même, par exemple `throw new ConflictException('course.alreadyStarted')` dans [courses.service.ts](../../../../apps/api/src/courses/courses.service.ts).

J'ai écrit en même temps leurs phrases en trois langues. C'est obligatoire : [messages.test.ts](../../../../apps/web/lib/i18n/messages.test.ts) exige que les codes et les clés du groupe `Errors` soient **exactement** les mêmes. Pourquoi des codes : une phrase écrite par le serveur ne peut plus être traduite une fois envoyée. Voir [../../endrit/error-codes/README.md](../../endrit/error-codes/README.md) et [../i18n/README.md](../i18n/README.md).

### 3.4 Où ces contrats sont utilisés

1. **L'API fabrique un DTO** ([courses.dto.ts](../../../../apps/api/src/courses/courses.dto.ts), Anaïs) : `export class StartCourseDto extends createZodDto(StartCourseSchema) {}`.
2. **Le pipe global vérifie chaque corps** : `app.useGlobalPipes(new CodeValidationPipe())` dans [app.setup.ts](../../../../apps/api/src/app.setup.ts). Quand le contrôleur déclare `@Body() body: StartCourseDto`, le corps passe dans `StartCourseSchema`. En cas d'échec, le pipe d'Endrit transforme chaque problème en code :

   ```ts
   isErrorCode(issue.message) ? issue.message : 'request.invalid',
   ```

3. **L'API vérifie ce qu'elle renvoie** : `return CourseSchema.parse(course);` dans `CoursesService`. `CourseSchema` n'est pas strict : ce `parse` garde les trois champs du contrat et retire le reste.
4. **Le web vérifie la réponse** ([courses-client.ts](../../../../apps/web/lib/courses/courses-client.ts), à moi) :

   ```ts
   export function startCourse(input: unknown): Promise<ApiResult<Course>> {
     return clientPost(CourseSchema, '/api/courses', input);
   }
   ```

   `clientPost` ([api-client.ts](../../../../apps/web/lib/api/api-client.ts), Bastian #57) passe la réponse dans `schema.safeParseAsync`. Une réponse hors contrat donne `{ ok: false, code: 'server.unexpected' }`.
5. **Le web utilise les types** ([choose-course.tsx](<../../../../apps/web/app/[locale]/(main)/onboarding/choose-course.tsx>)) : `const DAILY_GOALS: readonly DailyGoal[] = [10, 30, 60];`. Si le contrat retire une valeur, ce fichier ne compile plus.

### 3.5 Comment `@ft/shared` est construit et importé

Dans [package.json](../../../../packages/shared/package.json) : le script `build` est `tsc -p tsconfig.build.json`, qui compile `src/` vers `dist/`. `main` pointe sur `./dist/index.js`, `types` sur `./dist/index.d.ts`.

Les deux applications déclarent `"@ft/shared": "workspace:*"` : pnpm relie le dossier local. Comme elles lisent `dist/`, le paquet doit être compilé **avant** elles. `turbo.json` s'en charge (`"dependsOn": ["^build"]`), et les deux `Dockerfile` lancent `pnpm --filter @ft/shared run build`.

## 4. Diagrammes

### 4.1 Séquence : démarrer un cours

```mermaid
sequenceDiagram
  autonumber
  participant F as Formulaire (choose-course.tsx)
  participant C as courses-client.ts
  participant P as CodeValidationPipe
  participant S as CoursesService
  participant DB as PostgreSQL

  F->>C: startCourse({ lang: de, dailyGoal: 30 })
  C->>P: POST /api/courses
  P->>P: StartCourseSchema vérifie le corps
  alt corps invalide
    P-->>C: 400, message = tableau de codes
    C-->>F: ok false, code = premier code
  else corps valide
    P->>S: createCourse(userId, dto)
    S->>DB: userLevel.create (level null)
    DB-->>S: la ligne créée
    S->>S: CourseSchema.parse(ligne)
    S-->>C: 201 { lang, level, dailyGoal }
    C->>C: CourseSchema.safeParseAsync(réponse)
    C-->>F: ok true, data = Course
  end
```

### 4.2 Décision : que fait le pipe d'un corps de requête ?

```mermaid
flowchart TD
  A["Corps JSON reçu"] --> B{"Respecte le schéma du DTO ?"}
  B -->|"oui"| OK["La méthode du contrôleur reçoit un objet typé"]
  B -->|"non"| I["Zod donne une liste de problèmes"]
  I --> M{"Le message du problème est dans ERROR_CODES ?"}
  M -->|"oui"| K["On garde ce code"]
  M -->|"non"| R["On met request.invalid"]
  K --> D["Doublons retirés (Set)"]
  R --> D
  D --> E["400 avec message = tableau de codes"]
```

## 5. Un exemple concret pas à pas

Quelqu'un envoie à la main `POST /api/courses` avec `{ "lang": "de", "dailyGoal": 45 }`.

1. Le pipe passe le corps dans `StartCourseSchema`. `lang: "de"` est bon. `45` n'est pas dans `DAILY_GOALS`.
2. Zod produit un problème : chemin `dailyGoal`, message `course.invalidGoal`.
3. `isErrorCode('course.invalidGoal')` est vrai. Le pipe lance `BadRequestException(['course.invalidGoal'])`.
4. Réponse : statut **400**, `"message": ["course.invalidGoal"]`. `createCourse` n'est pas appelé, rien n'est écrit en base.
5. Côté web, `readCode` prend le premier code du tableau, et `useErrorMessage` le traduit : « Objectif quotidien possible : 10, 30 ou 60 minutes ».

Preuve : [courses.e2e-spec.ts](../../../../apps/api/test/courses.e2e-spec.ts) vérifie ce **400**. Le tableau de codes dans `message` est vérifié sur `/api/auth/signup` dans [error-codes.e2e-spec.ts](../../../../apps/api/test/error-codes.e2e-spec.ts).

## 6. Les tests

Mes tests de #59, dans [schemas.test.ts](../../../../packages/shared/src/schemas/schemas.test.ts) :

| Test | Ce qu'il prouve |
|---|---|
| `accepts the three goals the interface offers` | 10, 30 et 60 passent. |
| `rejects a goal nobody can pick` | 15 est refusé, seul et dans `StartCourseSchema`. |
| `accepts a course that has no level yet` | `level: null` est un cours valide. |
| `serves a question with no answer attached` | Le schéma n'a pas de clé `answer`. L'assertion actuelle est de Victor (`4160d1f`). |
| `rejects a question payload carrying the answer` | Une question qui porte `answer` est refusée (le strict). |
| `reads an explicit null choice as a timeout`, `rejects a missing choice` | `choice: null` est accepté, `choice` absent est refusé. |

Les autres tests du bloc `placement` sont de Bastian (#71) et de Victor (dans #104). Dans le bloc `validation messages`, les lignes de mes schémas sont d'Endrit (#126) : chaque refus doit porter un code.

```sh
pnpm --filter @ft/shared test
pnpm --filter @ft/shared exec vitest run src/schemas/schemas.test.ts
```

## 7. Ce qui reste de mon code

| Élément de #59 | Aujourd'hui |
|---|---|
| `CourseSchema`, `StartCourseSchema`, `PLACEMENT_ROUNDS` | Inchangés. |
| `DailyGoalSchema` | Même règle. Mon `z.union` de trois `z.literal` est devenu `z.literal(DAILY_GOALS)` (Victor, #64), avec un code (Endrit, #126). |
| `SetLevelSchema` | Même forme. Mon `LevelSchema` est devenu `z.enum(LEVELS, 'course.invalidLevel')` (Endrit, #126). |
| `PlacementQuestionSchema` | Ma structure et le strict restent. Bastian (#71) : `.strictObject`, `maxQuestionsRemaining` à la place de mon `total`, un `.refine` (`readText` obligatoire en lecture, interdit sinon). Victor (dans #104) : `lang`. |
| `SubmitAnswerSchema` | Même règle « nullable, pas optionnel ». Codes ajoutés par Endrit (#126). |
| `PlacementReportEntrySchema`, `PlacementResultSchema` | Mes champs `questionId`, `question`, `chosen`, `correct`, `wasCorrect`, `report` restent. Bastian : `options`, et `level` renommé `targetLevel`. Victor : `lang`, `applied`, et par ligne `level`, `readText`. |
| Ajoutés par d'autres | `CoursesSchema`, `SetGoalSchema` (Anaïs, #60). `StartPlacementSchema` (Bastian, #71). |
| Les six codes | Tous encore dans `ERROR_CODES`, tous utilisés par l'API. |
| Les phrases | Anglais, allemand : mon texte. Français : cinq sur six passées au « tu » (Endrit, #125). |
| Mes 7 tests | Encore là. |

## 8. Les concepts à savoir expliquer

- **Validation à l'exécution.** TypeScript vérifie le code à la compilation, puis disparaît. Ce qui arrive du réseau n'a pas de type : il faut le vérifier quand le programme tourne, avec `parse`.
- **Pipe et DTO (NestJS).** Le pipe global s'exécute avant chaque méthode de contrôleur. `createZodDto` (bibliothèque `nestjs-zod`) attache le schéma à la classe : le pipe sait quoi vérifier, Swagger sait quoi afficher.
- **400, 404, 409 (HTTP).** 400 : la requête est mal formée. 409 : elle est bien formée mais en conflit (`course.alreadyStarted`). 404 : `course.notFound`.

## 9. Questions possibles à la défense

**Q : C'est quoi un contrat, et pourquoi dans un paquet partagé ?**

R : La description unique de ce qui passe sur le réseau : les champs, leurs types, leurs valeurs permises. Deux copies finiraient par différer. Avec une seule, un changement fait échouer la compilation des deux applications tant qu'elles ne suivent pas.

**Q : Pourquoi Zod plutôt que de simples interfaces TypeScript ?**

R : Une interface n'existe plus quand le programme tourne. Zod vérifie la vraie valeur reçue, et `z.infer` donne le type en plus.

**Q : Pourquoi avoir écrit le contrat avant l'API et la page ?**

R : Pour travailler en parallèle (tableau de la section 1). L'API d'Anaïs (#60) est fusionnée dix heures après mon contrat. Chacun codait contre la même forme.

**Q : Que se passe-t-il si le corps d'une requête ne respecte pas le schéma ?**

R : Le pipe répond 400, avec dans `message` un tableau de codes, par exemple `["course.invalidGoal"]`. La méthode du contrôleur n'est pas appelée.

**Q : Pourquoi `PlacementQuestionSchema` est strict ?**

R : La ligne en base contient la bonne réponse. Si elle part vers le navigateur par erreur, le `parse` échoue au lieu de retirer le champ en silence.

**Q : Pourquoi `choice` est `nullable` et pas `optional` ?**

R : `null` veut dire « temps écoulé », compté faux. Un champ absent est un bug du client. Je ne veux pas qu'un bug coûte une mauvaise réponse à l'apprenant.

**Q : Pourquoi des codes d'erreur et pas des phrases ?**

R : Une phrase écrite par le serveur ne peut plus être traduite une fois envoyée. Il envoie donc un code, et le web a une phrase par code et par langue. Un test refuse un code sans ses trois traductions.

**Q : Le formulaire du web vérifie-t-il aussi avec `StartCourseSchema` ?** (piège)

R : Non, pas avec ce schéma. Le formulaire ne propose que des boutons radio typés avec `DailyGoal` et `Language`, et le bouton reste désactivé tant qu'un choix manque. Le schéma est appliqué par l'API. Côté web, ces contrats typent les choix et vérifient les **réponses**.

**Q : Tout `course.ts` et `placement.ts` est de toi ?** (piège)

R : Non. J'ai écrit la première version des deux fichiers. La section 7 dit qui a ajouté quoi. Et le 400 en tableau de codes vient du pipe d'Endrit (#126) : à l'époque de #59, mes règles ne portaient pas de code.
