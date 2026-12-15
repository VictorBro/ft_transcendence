# Le fuseau horaire de l'apprenant : « aujourd'hui » dépend d'où on est

> **PR concernée :** #109 (issue #78), squash `f8736f66`. Les 4 commits de code d'origine sont de moi (`lumattei`). Victor n'a fait que des `Merge branch 'main'` dans la branche : c'est pour ça que le squash porte `Co-authored-by: VictorBro`.
> **Fichiers principaux :** la migration `add_user_time_zone`, [user.ts](../../../../packages/shared/src/schemas/user.ts) (`TimeZoneSchema`), [time-zone-sync.tsx](../../../../apps/web/components/sync/time-zone-sync.tsx), [time-zone.spec.ts](../../../../e2e/tests/time-zone.spec.ts). Le tableau de la section 2 les liste tous.
> **Pas à moi :** la route `PATCH /api/users/me` et `UsersService.updateProfile` (Victor, #5 : ma PR ne touche pas [users.service.ts](../../../../apps/api/src/users/users.service.ts)), le calcul du jour local `localDay` et `courseDay` (Anaïs, #120), les lectures `today` et `lessons` qui passent `user.timeZone` (Endrit, #128), le profil public (Victor, #193), les apprenants de démo (Endrit, #143).
> **Module du sujet :** « Standard user management » : [../../../modules/user-management.md](../../../modules/user-management.md) (le fuseau est un champ du profil, enregistré par `PATCH /api/users/me`). Le champ sert ensuite à l'objectif quotidien et au streak : [../../../modules/gamification.md](../../../modules/gamification.md) et [../finish-lesson/README.md](../finish-lesson/README.md).

## 1. À quoi ça sert

L'application a un **objectif quotidien** et un **streak** (une série de jours d'affilée). Les deux posent la même question : **« c'est quel jour, pour cet apprenant ? »**

Le serveur ne peut pas répondre seul. Son horloge est en UTC (l'heure de référence mondiale). Pour un apprenant à Honolulu, il est 10 heures de moins. Quand il est 20 h le 5 novembre chez lui, il est déjà 6 h le 6 novembre en UTC. Si le serveur comptait en UTC, sa leçon du soir tomberait sur « demain », et son streak casserait sans qu'il ait rien raté.

Ce que fait mon code :

1. Il ajoute une colonne `timeZone` sur l'utilisateur, avec `UTC` par défaut.
2. Le navigateur dit dans quel fuseau il est. Un petit composant invisible, `TimeZoneSync`, envoie ce fuseau à l'API **seulement s'il est différent** de celui en base.
3. L'API vérifie que c'est un vrai nom de fuseau, puis l'enregistre.
4. À chaque requête, l'utilisateur connecté arrive avec son `timeZone`. Le code des leçons s'en sert pour trouver son jour.

L'apprenant ne voit rien : pas de formulaire, pas de menu. Il voit seulement que sa journée finit à **son** minuit.

### Mots techniques

| Mot | Explication simple |
|---|---|
| **UTC** | L'heure de référence, la même partout sur Terre. La base de données stocke les instants en UTC. |
| **Fuseau IANA** | Un nom de région comme `Europe/Zurich` ou `Pacific/Honolulu`. Ce n'est pas un nombre d'heures : c'est le nom d'une règle (« à Zurich, on est à +1 l'hiver et +2 l'été »). |
| **Décalage** | Un nombre d'heures par rapport à UTC, comme `+02:00`. Il change avec l'heure d'été. |
| **`Intl`** | Un outil fourni par JavaScript (navigateur et Node.js) qui connaît les langues, les dates et les fuseaux. |
| **ICU** | La bibliothèque de données derrière `Intl`. C'est elle qui contient la liste des fuseaux. Deux machines peuvent avoir deux versions différentes. |
| **Migration** | Un fichier SQL qui change la forme de la base (ici : ajouter une colonne). Prisma les applique dans l'ordre. |
| **Schéma Zod** | Une liste de règles pour vérifier une donnée. Le même schéma sert au navigateur et à l'API. |
| **`PATCH`** | La méthode HTTP pour modifier une partie d'une ressource. |
| **Composant client** | Un composant React qui tourne dans le navigateur (`'use client'`). Lui seul peut lire le fuseau du navigateur. |
| **`useEffect`** | Du code React qui s'exécute **après** l'affichage, dans le navigateur. |
| **`useRef`** | Une petite boîte qui garde une valeur entre deux rendus, sans redessiner la page quand elle change. |
| **`router.refresh()`** | Demande à Next.js de relire les données du serveur pour la page affichée, sans la recharger en entier. |

## 2. Les fichiers

| Fichier | Rôle | Auteur |
|---|---|---|
| [migration.sql](../../../../apps/api/prisma/migrations/20261003124401_add_user_time_zone/migration.sql) | Ajoute la colonne `"timeZone" TEXT NOT NULL DEFAULT 'UTC'` à la table `User`. | moi (#109) |
| [schema.prisma](../../../../apps/api/prisma/schema.prisma) | La ligne `timeZone String @default("UTC")` dans le modèle `User`. Le reste du fichier est à toute l'équipe. | moi pour cette ligne (#109) |
| [user.ts](../../../../packages/shared/src/schemas/user.ts) | `TimeZoneSchema` (la validation), `timeZone` dans `UserSchema` et dans `UpdateProfileSchema`. | moi (#109) pour ces trois morceaux ; Endrit a ajouté le message dans `z.string(...)` (#126). Le reste du fichier : surtout Victor. |
| [errors.ts](../../../../packages/shared/src/schemas/errors.ts) | Le code d'erreur `profile.invalidTimeZone` dans `ERROR_CODES`. | moi pour cette ligne (#109) |
| [auth.service.ts](../../../../apps/api/src/auth/auth.service.ts) | `toSessionUser` copie `timeZone` de la ligne `User` vers l'utilisateur de session. | Victor (#5) ; moi pour la ligne `timeZone` (#109) |
| [users.service.ts](../../../../apps/api/src/users/users.service.ts) | `updateProfile` écrit les champs reçus avec Prisma. | Victor (#5). **Pas touché par #109** : il écrit ce que le schéma a validé. |
| [users.controller.ts](../../../../apps/api/src/users/users.controller.ts) | La route `PATCH /api/users/me`. | Victor (#5) |
| [time-zone-sync.tsx](../../../../apps/web/components/sync/time-zone-sync.tsx) | Le composant invisible qui envoie le fuseau du navigateur. | moi (#109), jamais retouché |
| [layout.tsx](<../../../../apps/web/app/[locale]/(dashboard)/layout.tsx>) | Monte `<TimeZoneSync storedTimeZone={user.timeZone} />` pour un utilisateur connecté. | Victor ; moi pour `currentUser()` et le montage (#109), puis `LocaleSync` (#212) ; Endrit (#220) |
| [fr.json](../../../../apps/web/messages/fr.json), `en.json`, `de.json` | La phrase de `profile.invalidTimeZone` dans les trois langues. | moi pour cette clé (#109) |
| [playwright.config.ts](../../../../e2e/playwright.config.ts) | `timezoneId: 'UTC'` pour tous les tests navigateur. | Victor ; moi pour ces trois lignes (#109) ; Bastian et Victor ensuite |
| [time-zone.spec.ts](../../../../e2e/tests/time-zone.spec.ts) | Les trois tests navigateur de la synchronisation. | moi (#109) ; Bastian (#177 : la deuxième visite dans un nouvel onglet, #169 : `settle`) ; Endrit (#220 : `openMenu`) |
| [schemas.test.ts](../../../../packages/shared/src/schemas/schemas.test.ts), [users.e2e-spec.ts](../../../../apps/api/test/users.e2e-spec.ts), [auth.e2e-spec.ts](../../../../apps/api/test/auth.e2e-spec.ts) | Les tests de la validation et de la route. | moi pour les blocs sur le fuseau (#109) |

### Où le fuseau est utilisé (surtout le code des autres)

| Fichier | Ce qu'il fait avec `timeZone` | Auteur |
|---|---|---|
| [roadmap.rules.ts](../../../../apps/api/src/lessons/roadmap.rules.ts) | `localDay(at, timeZone)` : le jour du calendrier dans ce fuseau. `courseDay(now, timeZone, latestDay)` : ce jour, mais jamais avant un jour déjà enregistré. | Anaïs (#120) |
| [goal.ts](../../../../apps/api/src/lessons/goal.ts) | `currentDay(tx, course, timeZone, now)` : lit le dernier jour connu en base puis appelle `courseDay`. | moi (#141), voir [../finish-lesson/README.md](../finish-lesson/README.md) ; Victor a ajouté `storedStreak` (#193) |
| [lessons.controller.ts](../../../../apps/api/src/lessons/lessons.controller.ts) | `today` et `listLessons` passent `user.timeZone` au service. | Endrit (#128), voir [../../endrit/lessons-api/README.md](../../endrit/lessons-api/README.md) |
| [lessons.service.ts](../../../../apps/api/src/lessons/lessons.service.ts) | `today` et `lessons` reçoivent le fuseau pour trouver le jour. `finish` passe `user.timeZone` à `applyFinish`, qui appelle `currentDay`. | Endrit (#128) pour les lectures ; moi (#141) pour `finish` ; Anaïs en a sorti `applyFinish` (#190). D'après le commentaire du code, `finish` ne sert plus qu'au seed de démo. |
| [courses.service.ts](../../../../apps/api/src/courses/courses.service.ts) | `setGoal` recalcule le jour avec `user.timeZone` quand l'objectif baisse. | Anaïs (#60) ; moi pour ce calcul (#141) |
| [attempts.service.ts](../../../../apps/api/src/lessons/attempts.service.ts) | Finir une tentative appelle `applyFinish` avec `user.timeZone`. | Anaïs (#190) |
| [users.service.ts](../../../../apps/api/src/users/users.service.ts) | `profile` lit le `timeZone` du propriétaire pour calculer son streak, sans jamais le renvoyer. | Victor (#193) |
| `apps/api/src/demo/` | Les apprenants de démo ont chacun un fuseau (`Europe/Zurich`, `Asia/Tokyo`...). | Endrit (#143), Victor ; voir [../../endrit/demo/README.md](../../endrit/demo/README.md) |

### Diagramme des fichiers

```mermaid
flowchart LR
  MIG["migration add_user_time_zone (colonne timeZone, défaut UTC)"]
  PRISMA["schema.prisma (User.timeZone)"]
  SHARED["shared/schemas/user.ts (TimeZoneSchema, UpdateProfileSchema)"]
  ERR["shared/schemas/errors.ts (profile.invalidTimeZone)"]
  DTO["auth.dto.ts (UpdateProfileDto) - Victor"]
  CTRL["users.controller.ts (PATCH /api/users/me) - Victor"]
  SVC["users.service.ts (updateProfile) - Victor"]
  AUTH["auth.service.ts (toSessionUser, findById)"]
  GUARD["auth.guard.ts (relit le User à chaque requête) - Victor"]
  LAYOUT["(dashboard)/layout.tsx"]
  SYNC["time-zone-sync.tsx (TimeZoneSync)"]
  CLIENT["lib/auth/auth-client.ts (updateProfile) - Victor"]
  RULES["roadmap.rules.ts (localDay, courseDay) - Anaïs"]
  GOAL["goal.ts (currentDay)"]

  MIG --> PRISMA
  SHARED -.->|"renvoie ce code"| ERR
  DTO -->|"createZodDto"| SHARED
  CTRL --> DTO
  CTRL --> SVC
  SVC -->|"prisma.user.update"| PRISMA
  SVC --> AUTH
  GUARD --> AUTH
  LAYOUT -->|"storedTimeZone"| SYNC
  SYNC --> CLIENT
  CLIENT -->|"PATCH /api/users/me"| CTRL
  GUARD -.->|"user.timeZone"| GOAL
  GOAL --> RULES
```

## 3. Le code, morceau par morceau

### 3.1 La colonne en base

```sql
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "timeZone" TEXT NOT NULL DEFAULT 'UTC';
```

Et dans `schema.prisma` :

```prisma
  timeZone     String   @default("UTC")
```

- `TEXT` : on stocke un **nom** (`Europe/Zurich`), pas un nombre.
- `NOT NULL DEFAULT 'UTC'` : la colonne n'est jamais vide. Les comptes d'avant la migration reçoivent `UTC`, un compte neuf aussi. Le code qui calcule le jour n'a jamais à gérer « pas de fuseau ».
- **Pourquoi `UTC` comme défaut ?** Tant que le navigateur n'a rien dit, on ne sait pas où est l'apprenant. `UTC` est l'heure de référence, celle dans laquelle les instants sont déjà rangés.

**Pourquoi un nom et pas un décalage ?** À cause de l'heure d'été. Zurich est à `+01:00` l'hiver et à `+02:00` l'été. Si je stockais `+02:00` en juillet, il serait faux en décembre : une leçon faite à 23 h 30 serait rangée au lendemain. Le nom `Europe/Zurich` contient la règle complète. `Intl` sait quel décalage appliquer à **chaque date**.

### 3.2 La validation : `TimeZoneSchema`

```ts
export const TimeZoneSchema = z
  .string('profile.invalidTimeZone')
  // Aborts, so a long value neither reaches Intl nor reports the code twice.
  .max(64, { error: 'profile.invalidTimeZone', abort: true })
  .refine((timeZone) => {
    try {
      new Intl.DateTimeFormat('en', { timeZone });
      return true;
    } catch {
      return false;
    }
  }, 'profile.invalidTimeZone');
```

Le fuseau vient du navigateur, donc **du client** : on ne lui fait pas confiance. Trois vérifications, dans l'ordre :

1. `z.string(...)` : ce doit être une chaîne. (Le message entre parenthèses a été ajouté par Endrit dans #126, pour qu'un mauvais type renvoie aussi un code.)
2. `.max(64, { ..., abort: true })` : 64 caractères au plus. `abort: true` veut dire « si ça échoue, on s'arrête là ». Une valeur trop longue n'arrive donc jamais jusqu'à `Intl`, et l'erreur n'est signalée qu'une fois.
3. `.refine(...)` : on demande à `Intl` de construire un formateur de date avec ce fuseau. Si le nom n'existe pas (`Mars/Olympus`), le constructeur lance une erreur. Le `try/catch` la transforme en `false`.

**Pourquoi demander à `Intl` et pas comparer à une liste ?** Le commentaire du code le dit : `Intl.supportedValuesOf('timeZone')` donnerait une liste, mais sur Node 24 elle ne contient ni `UTC` (la valeur par défaut de la colonne) ni `Europe/Kyiv`. Le constructeur accepte les deux. La règle devient : « un fuseau est valide si `Intl` sait calculer avec ». Et `localDay` fait ensuite le même appel pour calculer le jour.

Les trois échecs renvoient le même code, `profile.invalidTimeZone`. C'est une entrée de `ERROR_CODES` : voir [../../endrit/error-codes/README.md](../../endrit/error-codes/README.md).

### 3.3 Vérifié à l'écriture, pas à la lecture

Le fuseau apparaît dans deux schémas, avec deux règles différentes :

```ts
export const UserSchema = z.object({
  // ...
  // Checked on write only: a zone the API accepted may be newer than the ICU of
  // whoever reads the session, and failing that parse would break login.
  timeZone: z.string(),
  // ...
});
```

```ts
export const UpdateProfileSchema = z
  .object({
    displayName: DisplayNameSchema.optional(),
    locale: LocaleSchema.optional(),
    timeZone: TimeZoneSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'profile.noChanges');
```

- `UpdateProfileSchema` (ce qu'on **écrit**) utilise `TimeZoneSchema` : contrôle complet.
- `UserSchema` (ce qu'on **lit**) accepte n'importe quelle chaîne.

Pourquoi cette différence ? Le navigateur relit l'utilisateur de session avec `SessionUserSchema` (dérivé de `UserSchema`). Imaginons un fuseau accepté par l'API mais inconnu de la version d'ICU du lecteur. Si la lecture le refusait, la réponse de connexion serait rejetée : **l'utilisateur ne pourrait plus se connecter**, pour un champ qu'il ne voit même pas. J'ai corrigé ça pendant la revue (commit `20acb49b`).

`PublicUserSchema` ne contient **pas** `timeZone` : il ne prend que `id`, `displayName` et `avatarUrl`. Son commentaire dit que les autres utilisateurs voient seulement ce que la page de confidentialité annonce. Le fuseau n'en fait pas partie.

### 3.4 L'API : le fuseau voyage avec l'utilisateur

```ts
static toSessionUser(user: User): SessionUser {
  return {
    id: user.id,
    // ...
    locale: user.locale,
    timeZone: user.timeZone,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}
```

`toSessionUser` (de Victor) transforme une ligne `User` de la base en « utilisateur de session ». J'y ai ajouté une ligne. Cette seule ligne suffit, parce que tout passe par cette fonction :

- `AuthGuard` (de Victor) relit l'utilisateur en base **à chaque requête** avec `findById`, qui appelle `toSessionUser`. Le résultat est posé sur `request.user`.
- `@CurrentUser()` donne ce `request.user` au contrôleur.

Donc n'importe quelle route peut écrire `user.timeZone`, et la valeur est **fraîche** : si le fuseau vient de changer, la requête suivante le voit, sans se reconnecter.

Côté écriture, je n'ai rien eu à changer dans le service. `UsersService.updateProfile` (de Victor) fait `prisma.user.update({ where: { id: userId }, data: input })`, et `input` a déjà été validé par `UpdateProfileDto`, qui enveloppe `UpdateProfileSchema`. En ajoutant `timeZone` au schéma partagé, la route l'accepte et Prisma l'écrit. C'est l'avantage d'avoir **une seule source de règles** dans `@ft/shared`. La valeur est stockée **telle qu'elle a été envoyée** : le schéma ne la transforme pas.

### 3.5 Le navigateur : `TimeZoneSync`

```tsx
export function TimeZoneSync({ storedTimeZone }: { storedTimeZone: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const inFlight = useRef(false);
  const rejected = useRef(false);

  useEffect(() => {
    // Older browsers may not resolve a zone: there is nothing to send then.
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!timeZone || timeZone === storedTimeZone || inFlight.current || rejected.current) {
      return;
    }

    inFlight.current = true;
    // A failure needs no message: the next page tries again, unless it was a 400.
    void updateProfile({ timeZone }).then((result) => {
      inFlight.current = false;
      if (result.ok) {
        router.refresh();
      } else if (result.status === 400) {
        rejected.current = true;
      }
    });
  }, [storedTimeZone, router, pathname]);

  return null;
}
```

Le composant **n'affiche rien** (`return null`). Il sert seulement à lancer un effet.

- **D'où vient le fuseau ?** `Intl.DateTimeFormat().resolvedOptions().timeZone`. C'est le fuseau réglé dans le système de l'appareil, que le navigateur expose. Seul le navigateur le connaît : c'est pour ça que le composant est un composant client (`'use client'`) et que le code est dans un `useEffect`.
- **Quand est-il envoyé ?** Seulement si quatre conditions sont réunies : le navigateur donne un fuseau, il est **différent** de `storedTimeZone` (la valeur en base, passée par le layout), aucun envoi n'est déjà en cours, et le serveur ne l'a pas déjà refusé. Si rien n'a changé : zéro requête.
- **Après un succès : `router.refresh()`.** Le serveur relit la session. Le layout reçoit le nouveau fuseau, `storedTimeZone` devient égal à celui du navigateur, et l'effet ne renvoie plus rien. Les pages sont aussi recalculées avec le bon jour. Sans ce `refresh()`, `storedTimeZone` resterait `UTC` et **chaque page** enverrait un nouveau `PATCH`.

Les trois détails ajoutés après coup, chacun pour un bug précis :

| Détail | Problème réglé | Commit |
|---|---|---|
| `pathname` dans les dépendances de l'effet | Le layout reste monté quand on change de page côté client. Sans `pathname`, un `PATCH` raté n'était retenté qu'après un rechargement complet. Avec lui, chaque nouvelle page revérifie. | `620b47b0` |
| `inFlight` | Avec `pathname`, changer de page pendant qu'un `PATCH` est en route en envoyait un deuxième. | `32dc267e` |
| `rejected` | Un 400 veut dire « le serveur ne connaît pas ce fuseau ». Le navigateur donnera le même à la page suivante : inutile de réessayer. Une erreur 500 ou une panne réseau, elles, sont retentées à la page suivante. | `32dc267e` |

**Pourquoi des `useRef` et pas des `useState` ?** Changer un `useState` redessine le composant. Ici il n'y a rien à dessiner : je veux juste garder deux drapeaux entre deux pages.

**Pourquoi envoyer le fuseau tel quel ?** Le commentaire du fichier l'explique : ICU transforme `Europe/Kyiv` en `Europe/Kiev`. Si le serveur stockait la version « normalisée », elle ne serait jamais égale à ce que le navigateur renvoie, et chaque page enverrait un `PATCH`. La comparaison `timeZone === storedTimeZone` ne marche que si on stocke la chaîne exacte.

### 3.6 Le branchement dans le layout

```tsx
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  // Only reads the session: the pages decide what a signed-out visitor gets.
  const user = await currentUser();

  return (
    <>
      {user ? <TimeZoneSync storedTimeZone={user.timeZone} /> : null}
      {user ? <LocaleSync storedLocale={user.locale} /> : null}
      <Shell
        // ...
```

- Le layout est un **composant serveur** : il lit la session avec `currentUser()` et donne `user.timeZone` au composant client. Pas de session, pas de synchronisation.
- Il entoure les pages du groupe `(dashboard)` : la page d'un cours, les leçons, le test de positionnement. C'est là qu'on a besoin du bon jour. L'onboarding est dans le groupe `(main)` : un nouveau compte est donc synchronisé quand il arrive sur son cours ou sur le test, juste après l'[onboarding](../onboarding/README.md).
- `LocaleSync`, à côté, suit le même modèle pour la langue de l'interface. Je l'ai écrit plus tard (#212) : voir [../i18n/README.md](../i18n/README.md).

### 3.7 À quoi sert la valeur : UTC en base, heure locale pour décider du jour

Ce code est celui d'Anaïs (#120). Je l'explique parce qu'il montre pourquoi ma colonne existe.

```ts
export function localDay(at: Date, timeZone: string): CourseDay {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(at);
  // ...
  return `${part('year')}-${part('month')}-${part('day')}`;
}
```

`at` est un instant (le contrôleur passe `new Date()`), `timeZone` est **ma** colonne, et le résultat est un jour du calendrier, par exemple `2026-11-05`.

La règle est donc : **on stocke les instants en UTC, et on ne convertit en heure locale qu'au moment de décider « quel jour »**. Le résultat (un jour, sans heure) est rangé dans des colonnes de type date (`@db.Date`), comme `LessonResult.day` : voir [../lesson-tables/README.md](../lesson-tables/README.md).

**Et si l'apprenant voyage ?** Deux mécanismes :

1. Son appareil change de fuseau. À la page suivante, `TimeZoneSync` voit que le fuseau du navigateur est différent de celui en base et envoie le nouveau.
2. En volant vers l'ouest, son jour local peut **reculer**. `courseDay` (Anaïs) l'empêche : si un jour plus récent est déjà enregistré pour lui, c'est ce jour qui reste. `currentDay` (moi, #141) va chercher ce « dernier jour connu » en base. Détails dans [../finish-lesson/README.md](../finish-lesson/README.md).

## 4. Diagrammes

### 4.1 Séquence : première visite d'un compte en `UTC` depuis Honolulu

```mermaid
sequenceDiagram
  autonumber
  participant B as Navigateur
  participant L as DashboardLayout (serveur Next)
  participant T as TimeZoneSync (client)
  participant A as API NestJS
  participant D as PostgreSQL

  B->>L: GET /fr/learn/fr
  L->>A: GET /api/auth/me (cookie de session)
  A->>D: SELECT User
  D-->>A: timeZone = UTC
  A-->>L: SessionUser avec timeZone UTC
  L-->>B: HTML + TimeZoneSync storedTimeZone=UTC
  B->>T: useEffect après affichage
  T->>T: Intl donne Pacific/Honolulu, différent de UTC
  T->>A: PATCH /api/users/me avec timeZone Pacific/Honolulu
  A->>A: UpdateProfileSchema puis TimeZoneSchema
  A->>D: UPDATE User SET timeZone
  D-->>A: ligne mise à jour
  A-->>T: 200 SessionUser avec timeZone Pacific/Honolulu
  T->>L: router.refresh()
  L->>A: GET /api/auth/me
  A-->>L: timeZone Pacific/Honolulu
  L-->>T: storedTimeZone=Pacific/Honolulu
  T->>T: égal au navigateur, rien à envoyer
```

### 4.2 Décision : faut-il envoyer un `PATCH` ?

```mermaid
flowchart TD
  A["L'effet tourne (montage, nouvelle page, ou storedTimeZone a changé)"] --> B{"Le navigateur donne un fuseau ?"}
  B -->|"non"| STOP["Rien à envoyer"]
  B -->|"oui"| C{"Égal à storedTimeZone ?"}
  C -->|"oui"| STOP
  C -->|"non"| D{"Un PATCH est déjà en cours (inFlight) ?"}
  D -->|"oui"| STOP
  D -->|"non"| E{"Le serveur a déjà répondu 400 (rejected) ?"}
  E -->|"oui"| STOP
  E -->|"non"| F["inFlight = true, PATCH /api/users/me"]
  F --> G{"Réponse ?"}
  G -->|"200"| H["inFlight = false, router.refresh()"]
  G -->|"400"| I["inFlight = false, rejected = true : plus d'essai jusqu'au prochain montage"]
  G -->|"500 ou réseau coupé"| J["inFlight = false : nouvel essai à la page suivante"]
```

### 4.3 Décision : le serveur accepte-t-il ce nom ?

```mermaid
flowchart TD
  A["Corps reçu sur PATCH /api/users/me"] --> B{"Au moins un champ ?"}
  B -->|"non"| E1["400 profile.noChanges"]
  B -->|"oui"| C{"timeZone est une chaîne ?"}
  C -->|"non"| E2["400 profile.invalidTimeZone"]
  C -->|"oui"| D{"64 caractères au plus ?"}
  D -->|"non, on s'arrête (abort)"| E2
  D -->|"oui"| F{"new Intl.DateTimeFormat accepte ce fuseau ?"}
  F -->|"non, il lance une erreur"| E2
  F -->|"oui"| G["prisma.user.update : la chaîne est stockée telle quelle"]
  G --> H["200 avec le SessionUser à jour"]
```

## 5. Un exemple concret pas à pas

Lani habite Honolulu. Elle vient de créer son compte et de finir l'onboarding.

1. **En base**, sa ligne `User` a `timeZone = 'UTC'` : c'est la valeur par défaut de la colonne. L'inscription n'envoie pas de fuseau.
2. Elle arrive sur `/fr/learn/fr`. Le layout serveur lit sa session et rend `<TimeZoneSync storedTimeZone="UTC" />`.
3. Dans son navigateur, l'effet lit `Intl.DateTimeFormat().resolvedOptions().timeZone` : `'Pacific/Honolulu'`.
4. `'Pacific/Honolulu' !== 'UTC'`, rien en cours, rien de refusé : le composant envoie

   ```http
   PATCH /api/users/me
   Content-Type: application/json

   {"timeZone":"Pacific/Honolulu"}
   ```

5. L'API valide : c'est une chaîne, 16 caractères, et `new Intl.DateTimeFormat('en', { timeZone: 'Pacific/Honolulu' })` ne lance pas d'erreur. Prisma écrit la colonne. Réponse `200` avec l'utilisateur de session, dont `"timeZone": "Pacific/Honolulu"`.
6. `router.refresh()` : le serveur relit tout. Le layout rend maintenant `storedTimeZone="Pacific/Honolulu"`. L'effet retourne tout de suite : plus aucun `PATCH`, ni maintenant ni à la prochaine visite.
7. **Le soir**, à 20 h le 5 novembre à Honolulu, elle finit une leçon. Pour le serveur, l'instant est `2026-11-06T06:00:00Z`.
   - `localDay(now, 'UTC')` donnerait `2026-11-06`.
   - `localDay(now, 'Pacific/Honolulu')` donne `2026-11-05`.

   La leçon compte pour le **5 novembre**, son vrai jour. Avec `UTC`, elle aurait compté pour le 6, et le 5 serait resté vide.

Le cas d'erreur : quelqu'un envoie à la main `{"timeZone":"Mars/Olympus"}`. `Intl` lance une erreur, le `refine` renvoie `false`, et l'API répond :

```json
{ "statusCode": 400, "message": ["profile.invalidTimeZone"] }
```

Rien n'est écrit en base.

## 6. Les tests

| Fichier | Test | Ce qu'il prouve |
|---|---|---|
| [schemas.test.ts](../../../../packages/shared/src/schemas/schemas.test.ts) | `TimeZoneSchema` garde `UTC`, `Etc/UTC`, `Europe/Kyiv`, `Pacific/Honolulu` tels quels | Les vrais fuseaux passent, même les deux que `Intl.supportedValuesOf` oublie, sans être réécrits. |
| même fichier | rejette `Mars/Olympus`, la chaîne vide et une valeur trop longue, avec **un seul** message ; `stops a long value at the length check` | Un faux fuseau est refusé avec le bon code. Pour la valeur trop longue, c'est le contrôle de longueur qui arrête (`too_big`), pas `Intl`. |
| même fichier | `UserSchema` lit `Mars/Olympus` sans erreur | La lecture ne vérifie pas le fuseau : un fuseau inconnu ne casse pas la connexion. |
| [auth.e2e-spec.ts](../../../../apps/api/test/auth.e2e-spec.ts) | l'inscription, puis `GET /api/auth/me` après connexion, renvoient `timeZone: 'UTC'` | Un compte neuf a la valeur par défaut. |
| [users.e2e-spec.ts](../../../../apps/api/test/users.e2e-spec.ts) | `stores a time zone exactly as sent` | `UTC`, `Etc/UTC` et `Europe/Kyiv` sont acceptés, et la **ligne en base** contient `Europe/Kyiv`, pas `Europe/Kiev`. |
| même fichier | `rejects an unknown time zone with a code` | `Mars/Olympus` donne un 400 avec `message: ['profile.invalidTimeZone']`. |
| [time-zone.spec.ts](../../../../e2e/tests/time-zone.spec.ts) | `stores the browser zone once, then never again` | Un seul `PATCH` à la première visite, puis **aucun** à la suivante. Il échoue si on retire `router.refresh()`. |
| même fichier | `retries on the next page when the PATCH fails` | Un faux 500, puis un changement de cours côté client : le `PATCH` est retenté et passe. |
| même fichier | `does not retry a zone the server rejects` | Un faux 400, puis un changement de cours : toujours un seul `PATCH`. |

Dans [auth.service.spec.ts](../../../../apps/api/src/auth/auth.service.spec.ts), [users.service.spec.ts](../../../../apps/api/src/users/users.service.spec.ts), [api.test.ts](../../../../apps/web/lib/api/api.test.ts) et [auth-client.test.ts](../../../../apps/web/lib/auth/auth-client.test.ts), je n'ai ajouté qu'une ligne : `timeZone: 'UTC'` dans le faux utilisateur (`SessionUserSchema` exige maintenant ce champ). Le test du streak dans le fuseau `America/Los_Angeles`, dans `users.service.spec.ts`, est de Victor (#193).

**Comment on teste un fuseau dans Playwright.** Playwright peut donner un fuseau au navigateur qu'il pilote, avec l'option `timezoneId`.

```ts
    // The column default, so a new account never syncs its zone mid-test. The
    // spec that tests the sync sets its own.
    timezoneId: 'UTC',
```

- Dans [playwright.config.ts](../../../../e2e/playwright.config.ts), **tous** les tests tournent en `UTC`, la valeur par défaut de la colonne. Navigateur et base sont d'accord : aucun autre test ne déclenche de `PATCH` au milieu de ce qu'il vérifie.
- Dans `time-zone.spec.ts`, `test.use({ timezoneId: 'Pacific/Honolulu' })` change le fuseau pour ce fichier seulement.
- Pour simuler une panne, le test intercepte la requête avec `page.route('**/api/users/me', ...)` et répond lui-même 500 ou 400.

Les commandes :

```sh
pnpm --filter @ft/shared test                                    # schemas.test.ts
pnpm --filter @ft/api test                                       # tests unitaires de l'API
pnpm --filter @ft/api run test:e2e                               # users.e2e-spec.ts, auth.e2e-spec.ts (vraie base, vrai Redis)
pnpm --filter @ft/web test                                       # api.test.ts, auth-client.test.ts
make playwright                                                  # tests navigateur, pile déjà lancée
```

## 7. Les concepts à savoir expliquer

**Instant et jour du calendrier.** Un instant est le même pour toute la planète (`2026-11-06T06:00:00Z`). Un jour du calendrier dépend de l'endroit (`2026-11-05` à Honolulu). On stocke les instants en UTC, et on calcule le jour avec le fuseau de la personne.

**Schéma partagé (Zod).** Les règles sont dans `@ft/shared`. L'API les utilise pour valider le corps de la requête (`createZodDto`), le navigateur pour valider la réponse. Ajouter un champ au schéma l'ajoute des deux côtés.

**Valider à l'écriture, tolérer à la lecture.** On est strict sur ce qui entre en base, souple sur ce qu'on relit, pour qu'une différence de version entre deux machines ne bloque personne.

**Composant serveur et composant client (Next.js).** Le layout tourne sur le serveur : il peut lire la session. `TimeZoneSync` tourne dans le navigateur : lui seul connaît le fuseau de l'appareil. Le serveur lui passe une propriété (`storedTimeZone`).

**`AuthGuard` et `@CurrentUser()` (NestJS).** Le guard (de Victor) relit l'utilisateur en base à chaque requête et le pose sur `request.user`. Le décorateur `@CurrentUser()` le donne au contrôleur. Un changement de fuseau est donc vu dès la requête suivante.

## 8. Questions possibles à la défense

**Q : Pourquoi stocker `Europe/Zurich` et pas `+02:00` ?**

R : À cause de l'heure d'été. Zurich est à +1 l'hiver et +2 l'été. Un décalage stocké en juillet serait faux en décembre. Le nom contient la règle, et `Intl` applique le bon décalage pour chaque date.

**Q : D'où vient le fuseau, et quand est-il envoyé ?**

R : Du navigateur : `Intl.DateTimeFormat().resolvedOptions().timeZone`, le fuseau réglé sur l'appareil. Il part quand une page du groupe `(dashboard)` s'affiche et qu'il est différent de celui en base. Si rien n'a changé, aucune requête ne part.

**Q : Comment le serveur vérifie un nom envoyé par le client ?**

R : `TimeZoneSchema` : une chaîne de 64 caractères au plus, que `new Intl.DateTimeFormat('en', { timeZone })` accepte sans lancer d'erreur. Sinon, 400 avec le code `profile.invalidTimeZone`.

**Q : Pourquoi pas une liste de fuseaux autorisés ?**

R : `Intl.supportedValuesOf('timeZone')` en donne une, mais sur Node 24 elle ne contient ni `UTC` ni `Europe/Kyiv`. Le constructeur les accepte, et c'est le même appel que `localDay` fait ensuite.

**Q : Quel fuseau a un compte qui n'en a jamais envoyé ?**

R : `UTC`, la valeur par défaut de la colonne (`NOT NULL DEFAULT 'UTC'`). Sa journée finit à minuit UTC jusqu'à sa première page sous le layout du tableau de bord.

**Q : Que se passe-t-il si l'apprenant voyage ?**

R : Son appareil change de fuseau. À la page suivante, `TimeZoneSync` voit la différence et envoie le nouveau. Si son jour local recule (vol vers l'ouest), `courseDay` garde le jour le plus récent déjà enregistré. `courseDay` est d'Anaïs (#120) ; `currentDay`, qui lui donne ce dernier jour, est de moi (#141).

**Q : Pourquoi `router.refresh()` après le `PATCH` ?**

R : Pour que le serveur relise la session. Sinon le layout garderait `storedTimeZone = UTC` et chaque page enverrait un nouveau `PATCH`. Un test Playwright échoue si on retire cette ligne.

**Q : Pourquoi un 400 n'est pas retenté, mais un 500 oui ?**

R : Un 400 dit « je ne connais pas ce fuseau ». Le navigateur donnera le même à la page suivante, donc réessayer ne sert à rien. Un 500 ou une coupure réseau sont passagers : la page suivante retente.

**Q : Pourquoi `UserSchema` ne valide pas le fuseau ?**

R : La version d'ICU peut être différente entre l'API et celui qui lit la session. Si la lecture refusait un fuseau que l'API a accepté, la connexion serait cassée. On valide à l'écriture seulement.

**Q : Les autres utilisateurs voient-ils mon fuseau ?**

R : Non. `PublicUserSchema` ne garde que `id`, `displayName` et `avatarUrl`. Le profil public (Victor, #193) lit le fuseau pour calculer le streak, mais ne le renvoie pas. Un test e2e vérifie les clés de la réponse.

**Q (piège) : As-tu écrit le calcul du jour local, ou la route `PATCH /api/users/me` ?**

R : Non. `localDay` et `courseDay` sont d'Anaïs (#120). La route est de Victor (#5) : ma PR ne touche ni `users.controller.ts` ni `users.service.ts`. J'ai ajouté la colonne, `timeZone` dans le schéma partagé, le transport du champ et la synchronisation. J'ai utilisé le champ plus tard dans #141 (`currentDay`, `finish`, `setGoal`).

**Q (piège) : Quelles sont les limites ?**

R : Trois. Le fuseau n'est synchronisé que sous le layout `(dashboard)`, pas sur les pages du groupe `(main)`. Le tout premier rendu d'un compte neuf se fait encore en `UTC`, puis `router.refresh()` le corrige. Et l'utilisateur ne peut pas choisir un fuseau à la main : c'est toujours celui de son appareil.
