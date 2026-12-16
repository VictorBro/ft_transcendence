# L'onboarding côté web : choisir une langue et un niveau

> **PR concernée :** #67 (issue #49), squash `2a8e485e`. Dix commits d'origine : **neuf de moi** (`lumattei`) et **un de Victor** (`efe02d68`, « the course starts one level above the learner »). Le squash est à mon nom, avec `Co-authored-by: VictorBro`.
> **Fichiers principaux :** [page.tsx](<../../../../apps/web/app/[locale]/(main)/onboarding/page.tsx>), [choose-course.tsx](<../../../../apps/web/app/[locale]/(main)/onboarding/choose-course.tsx>), [choose-level.tsx](<../../../../apps/web/app/[locale]/(main)/onboarding/choose-level.tsx>), [rocket.tsx](<../../../../apps/web/app/[locale]/(main)/onboarding/rocket.tsx>), [onboarding.ts](../../../../apps/web/lib/courses/onboarding.ts), [courses-client.ts](../../../../apps/web/lib/courses/courses-client.ts), [flag.tsx](../../../../apps/web/components/common/flag.tsx), [onboarding.spec.ts](../../../../e2e/tests/onboarding.spec.ts).
> **Pas à moi :** l'API des cours `POST /api/courses`, `PATCH /api/courses/:lang/level`, `GET /api/courses` (Anaïs, #60) ; le test de positionnement côté web (Anaïs et Victor, #104) ; toutes les **redirections vers `/onboarding`** et le paramètre `?lang=` (Victor, #99) ; la règle « le cours commence un niveau au-dessus », `LevelPicker` et [level.ts](../../../../apps/web/lib/courses/level.ts) (Victor, dans #67 puis dans #104).
> **Module du sujet :** « Framework » : [../../../modules/framework.md](../../../modules/framework.md). La page est aussi rendue côté serveur : [../../../modules/ssr.md](../../../modules/ssr.md).

## 1. À quoi ça sert

Un compte tout neuf n'a **aucun cours**. Il n'y a rien à lui montrer : pas de leçons, pas d'objectif. L'onboarding est l'écran d'accueil qui règle ça en **deux étapes** :

1. **Étape 1** : choisir une langue (anglais, français ou allemand) et un objectif quotidien (10, 30 ou 60 minutes).
2. **Étape 2** : donner un niveau. Soit en passant le test de positionnement, soit en disant soi-même ce qu'on sait déjà.

La même page sert plus tard à **ajouter une langue**.

L'idée la plus importante de cette partie : **la page ne retient pas à quelle étape on est**. Elle le **déduit** de ce qu'il y a en base. « Suivant » crée tout de suite le cours, sans niveau. Ensuite la règle est simple : s'il existe un cours sans niveau, on est à l'étape 2. Sinon, on est à l'étape 1. Résultat : recharger la page, revenir en arrière ou abandonner le test en plein milieu ramène toujours au bon endroit, sans code spécial pour chaque cas.

### Mots techniques

| Mot | Explication simple |
|---|---|
| **Onboarding** | Le parcours d'accueil d'un nouvel utilisateur. |
| **Composant serveur** | Un composant React exécuté sur le serveur Next.js. Il peut appeler l'API avec le cookie du visiteur, mais il ne réagit pas aux clics. |
| **Composant client** | Un composant marqué `'use client'`. Il tourne dans le navigateur et gère les clics et l'état. |
| **État React (`useState`)** | Une valeur gardée en mémoire par un composant. Elle disparaît si on recharge la page. |
| **`searchParams`** | Ce qui suit le `?` dans l'adresse, ici `?lang=de`. |
| **`router.replace`** | Change l'adresse **sans ajouter** d'entrée dans l'historique du navigateur. |
| **`router.refresh`** | Demande au serveur de recalculer la page affichée. |
| **`force-dynamic`** | Dit à Next.js : « ne mets jamais cette page en cache, recalcule-la à chaque requête ». |
| **CECRL (CEFR)** | L'échelle de niveaux de langue : A1, A2, B1, B2, C1, C2. |
| **409 Conflict** | Le statut HTTP « ça existe déjà ». Ici : ce cours a déjà été commencé. |
| **`sr-only`** | Une classe CSS qui cache un élément à l'œil mais le laisse aux lecteurs d'écran. |
| **Fixture (Playwright)** | Un objet préparé pour un test, ici une page déjà connectée à un compte. |

## 2. Les fichiers

| Fichier | Rôle | Auteur |
|---|---|---|
| [page.tsx](<../../../../apps/web/app/[locale]/(main)/onboarding/page.tsx>) | Composant **serveur**. Charge les cours, calcule l'étape, affiche l'un des deux composants client. | moi (#67). Victor : `loadCourses` (son commit dans #67), puis `requireCourses`, `?lang=` et `key` (#99). |
| [choose-course.tsx](<../../../../apps/web/app/[locale]/(main)/onboarding/choose-course.tsx>) | Étape 1, composant **client** : langue, objectif, bouton « Suivant ». | moi (#67). Victor : `preselected` et `router.replace` (#99). Bastian : un paramètre de traduction (#173). |
| [choose-level.tsx](<../../../../apps/web/app/[locale]/(main)/onboarding/choose-level.tsx>) | Étape 2, composant **client** : test ou niveau choisi, fusée, envoi du niveau. | moi (#67). Victor : `mastered` et `nextLevel` (son commit dans #67), puis `LevelPicker` et `PRIMARY_BUTTON` (dans #104). Ma retouche de #75 pour le téléphone portait sur la grille, partie dans `LevelPicker`. |
| [rocket.tsx](<../../../../apps/web/app/[locale]/(main)/onboarding/rocket.tsx>) | La fusée, dessinée en SVG. | moi (#67), jamais retouché |
| `level-ladder.tsx` | L'échelle des niveaux. **Supprimé.** | moi (#67), adapté par Victor dans la même PR. Victor l'a supprimé dans #104 : son contenu est maintenant dans [level-picker.tsx](../../../../apps/web/components/courses/level-picker.tsx). |
| [onboarding.ts](../../../../apps/web/lib/courses/onboarding.ts) | `resolveOnboardingStep` : la règle qui choisit l'étape. | moi (#67). Victor a ajouté le paramètre `wanted` (#99). `nextLevel` en est parti vers `level.ts` (#104). |
| [onboarding.test.ts](../../../../apps/web/lib/courses/onboarding.test.ts) | Tests unitaires de la règle. | moi : les 4 premiers. Victor : les 3 du second bloc (#99). |
| [courses-client.ts](../../../../apps/web/lib/courses/courses-client.ts), [courses-client.test.ts](../../../../apps/web/lib/courses/courses-client.test.ts) | `startCourse` et `setCourseLevel` : les deux appels à l'API depuis le navigateur. | moi (#67). Endrit a réécrit un commentaire (#215). |
| [flag.tsx](../../../../apps/web/components/common/flag.tsx) | Les trois drapeaux, dessinés en SVG. | moi (#67), jamais retouché |
| [form.tsx](../../../../apps/web/components/common/form.tsx) | La propriété `disabled` de `SubmitButton`. | Victor (#5) pour le fichier ; moi pour `disabled` (#67) ; `PRIMARY_BUTTON` vient de #104. |
| [globals.css](../../../../apps/web/app/globals.css) | Les animations `liftoff`, `launch` et `twinkle`. | moi pour ces trois blocs (#67) |
| [onboarding.spec.ts](../../../../e2e/tests/onboarding.spec.ts) | Les 13 tests navigateur. | moi : 6 parcours (#67). Victor : 4 des tests actuels dans #67, 3 dans #99, et les aides `enrol` / `atLevelStep` (dans #104). Bastian (#171, #186) et Endrit (#220) : retouches. |
| [session.ts](../../../../e2e/support/session.ts) | La fixture `freshLearner` : un compte neuf par test. | moi pour `freshLearner` (#67). Le reste : Endrit, Victor, Bastian. |

**Ce qui n'est pas à moi mais fait partie du parcours :**

| Fichier | Rôle | Auteur |
|---|---|---|
| [courses.controller.ts](../../../../apps/api/src/courses/courses.controller.ts), [courses.service.ts](../../../../apps/api/src/courses/courses.service.ts) | L'API des cours : créer un cours, fixer son niveau. | Anaïs (#60) |
| [course.ts](../../../../packages/shared/src/schemas/course.ts) | Les schémas `CourseSchema`, `StartCourseSchema`, `SetLevelSchema`. | moi (#59), expliqué dans [../shared-contracts/README.md](../shared-contracts/README.md) |
| [courses.ts](../../../../apps/web/lib/courses/courses.ts) | `requireCourses` (charger les cours ou rediriger vers `/login`) et `landingPath` (où envoyer l'apprenant). | Victor (#64, #99) |
| [signup-form.tsx](<../../../../apps/web/app/[locale]/(main)/signup/signup-form.tsx>), [learn/page.tsx](<../../../../apps/web/app/[locale]/(dashboard)/learn/page.tsx>) | Les redirections vers `/onboarding` (détail en 3.8). | Victor (#99) |
| [level-picker.tsx](../../../../apps/web/components/courses/level-picker.tsx), [level.ts](../../../../apps/web/lib/courses/level.ts) | Le choix du niveau (A0 à C2) et `nextLevel`. | Victor. Dans Git, ces fichiers sont au nom d'Anaïs : ils sont arrivés avec le squash de sa PR #104, mais le commit d'origine (`dc9acfb1`) est de Victor. |
| [placement/page.tsx](<../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/placement/page.tsx>) | Le test de positionnement. | Anaïs et Victor (#104) |
| [error-message.ts](../../../../apps/web/lib/i18n/error-message.ts) | `useErrorMessage` : transforme un code d'erreur en phrase traduite. | moi (#26), voir [../i18n/README.md](../i18n/README.md) |

### Diagramme des fichiers

```mermaid
flowchart LR
  PAGE["onboarding/page.tsx (serveur)"]
  COURSES["lib/courses/courses.ts (requireCourses) - Victor"]
  RULE["lib/courses/onboarding.ts (resolveOnboardingStep)"]
  CC["choose-course.tsx (client, étape 1)"]
  CL["choose-level.tsx (client, étape 2)"]
  CLIENT["lib/courses/courses-client.ts (startCourse, setCourseLevel)"]
  API["API NestJS /api/courses - Anaïs"]
  SHARED["@ft/shared (CourseSchema, LEARNABLE_LANGUAGES)"]
  FLAG["components/common/flag.tsx"]
  ROCKET["rocket.tsx + globals.css (launch)"]
  FORM["components/common/form.tsx (SubmitButton, FormError)"]
  ERR["lib/i18n/error-message.ts (useErrorMessage)"]
  PICKER["components/courses/level-picker.tsx + lib/courses/level.ts - Victor"]
  PLACE["learn/[lang]/placement - Anaïs et Victor"]

  PAGE --> COURSES
  COURSES -->|"GET /api/courses"| API
  PAGE --> RULE
  PAGE -->|"étape chooseCourse"| CC
  PAGE -->|"étape chooseLevel"| CL
  CC --> CLIENT
  CL --> CLIENT
  CLIENT -->|"POST et PATCH"| API
  CLIENT --> SHARED
  CC --> FLAG
  CL --> FLAG
  CL --> ROCKET
  CL --> PICKER
  CL -->|"lien"| PLACE
  CC --> FORM
  CL --> FORM
  CC --> ERR
  CL --> ERR
```

## 3. Le code, morceau par morceau

### 3.1 La page : un composant serveur qui charge et choisit

```tsx
// Renders one specific person's courses, so it must never be prerendered or cached.
export const dynamic = 'force-dynamic';

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string | string[] }>;
}) {
  const { courses, activeLang } = await requireCourses();
  // A hand-edited ?lang= is ignored rather than an error.
  const wanted = LanguageSchema.safeParse((await searchParams).lang);
  const step = resolveOnboardingStep(courses, wanted.success ? wanted.data : null);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-8">
      {step.step === 'chooseCourse' ? (
        <ChooseCourse
          // ...
        />
      ) : (
        <ChooseLevel course={step.course} />
      )}
    </div>
  );
}
```

Ce qui se passe, dans l'ordre :

1. La fonction est `async` et tourne **sur le serveur**. Elle n'a pas `'use client'`.
2. `requireCourses()` (de Victor) appelle `GET /api/courses` avec le cookie du visiteur. Pas de session : redirection vers `/login`. API en panne : une erreur est lancée, et Next.js affiche la page d'erreur.
3. `?lang=` est vérifié avec `LanguageSchema.safeParse`. Une valeur inventée (`?lang=zz`) est simplement ignorée : pas de page d'erreur.
4. `resolveOnboardingStep` dit quelle étape afficher.
5. La page rend **un seul** des deux composants client, avec les données dont il a besoin.

**Pourquoi un composant serveur ici ?** La décision « étape 1 ou étape 2 » dépend de la base. Prise sur le serveur, elle donne au navigateur le bon écran dès la première réponse, sans écran vide qui se remplit après coup.

**Pourquoi `force-dynamic` ?** La page montre les cours d'**une** personne. Une version mise en cache pourrait montrer l'étape de quelqu'un d'autre, ou une étape périmée.

**Ce qui a changé depuis ma version.** Dans mon commit, la page appelait `apiGet(CoursesSchema, '/api/courses')` et traitait elle-même les cas « pas connecté » et « API indisponible ». Victor a regroupé ça dans `requireCourses()` et a ajouté la lecture de `?lang=` (#99).

### 3.2 La règle : `resolveOnboardingStep`

```ts
export function resolveOnboardingStep(
  courses: readonly Course[],
  wanted: Language | null = null,
): OnboardingStep {
  const course = courses.find((candidate) => candidate.lang === wanted);

  if (wanted !== null && course === undefined) {
    return { step: 'chooseCourse', preselected: wanted };
  }
  if (course?.level === null) {
    return { step: 'chooseLevel', course };
  }

  const unfinished = courses.findLast((candidate) => candidate.level === null);

  return unfinished === undefined
    ? { step: 'chooseCourse', preselected: null }
    : { step: 'chooseLevel', course: unfinished };
}
```

C'est une **fonction pure** : elle reçoit la liste des cours et renvoie une étape. Pas d'appel réseau, pas de React : elle se teste en quelques lignes.

**Ma partie (les quatre dernières lignes)** : on cherche un cours **sans niveau** (`level === null`).

- Il y en a un : étape 2, pour ce cours.
- Il n'y en a pas : étape 1.

`findLast` prend le **dernier** de la liste. L'API renvoie les cours triés par date de création (`orderBy: { createdAt: 'asc' }`), donc le dernier est le plus récent : on reprend le cours qu'on vient de commencer, pas un vieux cours abandonné.

**La partie de Victor (#99)** : le paramètre `wanted`, c'est la langue de `?lang=`. Si l'apprenant arrive depuis un cours précis, c'est celui-là qu'on termine. S'il ne l'étudie pas encore, on ouvre l'étape 1 avec cette langue déjà cochée (`preselected`).

**Pourquoi déduire l'étape au lieu de la mémoriser ?** J'aurais pu écrire `const [step, setStep] = useState(1)`. Mais un état React vit dans la mémoire de l'onglet. Un rechargement le remet à 1, alors que le cours existe déjà en base : l'apprenant reverrait l'étape 1 avec une langue qu'il ne peut plus choisir. En lisant la base, il n'y a **qu'une seule vérité**.

**Pourquoi pas un booléen « a fini l'onboarding » sur l'utilisateur ?** Parce qu'on peut étudier plusieurs langues. L'apprenant qui a fini le français et commence l'allemand est « à moitié » en onboarding. La question se pose **par cours**, et la colonne `level` y répond déjà.

### 3.3 Étape 1 : `ChooseCourse`

```tsx
const available = LEARNABLE_LANGUAGES.filter((option) => !studied.includes(option));
const locked = available.length === 0;
// One language left means there is nothing to decide, so it starts selected.
const [lang, setLang] = useState<Language | null>(
  preselected ?? (available.length === 1 ? available[0] : null),
);
const [dailyGoal, setDailyGoal] = useState<DailyGoal | null>(null);
```

- `studied` vient du serveur : les langues déjà commencées. Leur bouton radio est `disabled`. On **empêche** le mauvais choix au lieu de le refuser après.
- `locked` : les trois langues sont prises. Le formulaire reste affiché, mais inerte, avec un lien « Revenir à mon cours ».
- Ici, un état React est le bon outil : ce que l'apprenant a coché mais pas encore envoyé n'existe nulle part ailleurs.

```tsx
const result = await startCourse({ lang, dailyGoal });

// A studied language cannot be picked, so course.alreadyStarted only
// reaches here when a second tab started the same one first.
if (!result.ok) {
  setError(errorMessage(result.code, result.status));
  return;
}

// A stale ?lang= would keep step one open when another language was picked.
router.replace(`/onboarding?lang=${result.data.lang}`);
// Without this the server never re-reads, and the page stays on step one.
router.refresh();
```

Au clic sur « Suivant » :

1. `startCourse` envoie `POST /api/courses`. Le cours est créé **tout de suite**, avec `level: null`.
2. Si l'API refuse, on affiche l'erreur (voir 3.5) et on s'arrête.
3. Sinon, `router.refresh()` : le serveur relit les cours, trouve un cours sans niveau, et rend l'étape 2. **Le composant ne passe pas lui-même à l'étape 2** : il demande au serveur de recalculer.

`router.refresh()` est de moi. `router.replace('/onboarding?lang=...')` a été ajouté par Victor (#99), avec `?lang=`.

**La validation.** Le formulaire a `noValidate` : on n'utilise pas les bulles du navigateur.

- **Côté client** : le bouton est désactivé tant que la langue ou l'objectif manque (`disabled={locked || lang === null || dailyGoal === null}`). Les choix sont des boutons radio construits à partir de `LEARNABLE_LANGUAGES` (paquet partagé) et de `DAILY_GOALS`, une constante typée `DailyGoal` : le formulaire ne peut produire que des valeurs autorisées. Il n'y a pas de `safeParse` Zod dans ce composant.
- **Côté serveur** : l'API (Anaïs) valide le corps avec `StartCourseDto`, qui enveloppe `StartCourseSchema`. Une langue inconnue donne `course.unknownLanguage`, un objectif hors liste `course.invalidGoal`. Et la base a une contrainte d'unicité `@@unique([userId, lang])` : un doublon donne un 409 `course.alreadyStarted`.
- **Au retour** : `startCourse` vérifie la réponse avec `CourseSchema`.

### 3.4 Les deux appels à l'API : `courses-client.ts`

```ts
export function startCourse(input: unknown): Promise<ApiResult<Course>> {
  return clientPost(CourseSchema, '/api/courses', input);
}

export function setCourseLevel(lang: Language, input: unknown): Promise<ApiResult<Course>> {
  return clientPatch(CourseSchema, `/api/courses/${lang}/level`, input);
}
```

Deux fonctions très courtes. `clientPost` et `clientPatch` viennent de [api-client.ts](../../../../apps/web/lib/api/api-client.ts) (Bastian, #57). Elles ne lancent **jamais** d'exception. Elles renvoient un `ApiResult` :

- `{ ok: true, data }` si la réponse est bonne **et** a la forme de `CourseSchema` ;
- `{ ok: false, code, status }` sinon. `code` est un code d'erreur comme `course.alreadyStarted`, jamais une phrase.

Si l'API répond un 201 avec un objet qui n'est pas un cours, le résultat est `ok: false` avec le code `server.unexpected`. Un test le vérifie.

### 3.5 Comment une erreur de l'API est affichée

Prenons le 409. Deux onglets ouverts sur l'étape 1, la même langue choisie dans les deux. Le second « Suivant » reçoit `409` avec `message: "course.alreadyStarted"`.

1. `clientPost` lit le code dans `message` et renvoie `{ ok: false, code: 'course.alreadyStarted', status: 409 }`.
2. `errorMessage(result.code, result.status)` (le hook `useErrorMessage`) cherche la traduction de ce code. En français : « Tu as déjà commencé un cours dans cette langue ».
3. `setError(...)` range la phrase dans l'état, et `<FormError message={error} />` l'affiche dans un `<p role="alert">`. Le rôle `alert` fait lire le message par un lecteur d'écran.

Le serveur ne renvoie donc **jamais de phrase**, seulement un code. La phrase est choisie dans le navigateur, dans la langue de l'interface. Voir [../i18n/README.md](../i18n/README.md) et [../../endrit/error-codes/README.md](../../endrit/error-codes/README.md).

### 3.6 Étape 2 : `ChooseLevel`

L'écran montre le drapeau, le nom de la langue et l'objectif choisi (lus dans le cours en base), puis deux chemins :

- un lien « Passer le test de positionnement » vers `/learn/<lang>/placement` (la page d'Anaïs et Victor, #104) ;
- un bouton « Je connais déjà mon niveau », qui ouvre le choix du niveau.

```tsx
const [picking, setPicking] = useState(false);
```

`picking` est un état React, et c'est voulu : ouvrir ou fermer le choix du niveau **ne change rien en base**. Si on recharge, on revient aux deux chemins, et rien n'est perdu.

```tsx
// Run together, so the launch costs nothing on a slow network.
const [result] = await Promise.all([
  // The course is one past what they have mastered: the column holds what
  // we teach, never what they already know.
  setCourseLevel(course.lang, { level: nextLevel(mastered) }),
  new Promise((resolve) => setTimeout(resolve, animated ? LAUNCH_MS : 0)),
]);

if (!result.ok) {
  // The rocket must not fly away from a level that was never saved.
  setLaunching(false);
  setError(errorMessage(result.code, result.status));
  return;
}

router.replace(`/learn/${course.lang}`);
router.refresh();
```

- `Promise.all` lance **en même temps** la requête et l'animation de la fusée (`LAUNCH_MS = 1500`, la durée de l'animation `launch` dans `globals.css`). On attend que les deux soient finies. L'animation ne rallonge donc pas l'attente si le réseau est lent.
- Si l'utilisateur a demandé moins d'animations (`prefers-reduced-motion`), `animated` est faux : pas de fusée, pas d'attente.
- En cas d'erreur, la fusée est retirée et le message s'affiche : on ne fête pas un niveau qui n'a pas été enregistré.
- En cas de succès, `router.replace` envoie vers le cours. `replace` et non `push` : le bouton « retour » ne ramène pas sur un formulaire déjà validé.

**Ce qui est de Victor dans ce composant.** `nextLevel(mastered)` et l'état `mastered` à trois valeurs (`undefined` : rien choisi ; `null` : « je débute » ; un niveau). L'apprenant dit ce qu'il **maîtrise**, et le cours enseigne le niveau **suivant**. Dans ma version, on envoyait le niveau choisi tel quel. La grille de boutons et l'échelle sont aujourd'hui dans son composant `LevelPicker`.

### 3.7 Les petits morceaux : drapeaux, fusée, bouton

- **`Flag`** : un `<svg>` par langue, dessiné dans le code. Pas de fichier image à servir, donc pas d'image qui peut manquer. `aria-hidden` : le drapeau est toujours à côté du nom de la langue, un lecteur d'écran n'a pas besoin de lui.
- **`Rocket`** : un SVG aussi. Pendant l'envoi du niveau, il traverse l'écran grâce à la classe `animate-launch`. L'animation utilise `top` en pourcentage : la fusée traverse son conteneur quelle que soit sa hauteur.
- **`SubmitButton`** : j'ai ajouté `disabled`. Avant, le bouton ne connaissait que `pending`, qui affiche « en cours ». Un formulaire incomplet aurait eu l'air occupé.

```tsx
<button type="submit" disabled={pending || disabled} className={PRIMARY_BUTTON}>
  {pending ? t('working') : children}
</button>
```

### 3.8 Le parcours complet aujourd'hui, et qui a écrit quoi

| Moment | Ce qui se passe | Code | Auteur |
|---|---|---|---|
| Inscription réussie | `router.replace('/onboarding')` | `signup-form.tsx` | Victor (#99) |
| Connexion réussie | `router.replace('/learn')`, puis `landingPath` : pas de cours → `/onboarding` ; cours sans niveau → `/onboarding?lang=xx` ; sinon `/learn/xx` | `login-form.tsx`, `learn/page.tsx`, `lib/courses/courses.ts` | Victor (#99) |
| Arrivée sur `/onboarding` | Chargement des cours, choix de l'étape | `page.tsx`, `resolveOnboardingStep` | moi (#67), Victor (#99) |
| Étape 1 | Langue, objectif, `POST /api/courses` | `choose-course.tsx`, `courses-client.ts` | moi (#67) ; l'API : Anaïs (#60) |
| Étape 2, chemin A | Test de positionnement. Tant que le cours n'a pas de niveau, la sortie du test ramène à `/onboarding?lang=xx` | `learn/[lang]/placement` (`placement-exam.tsx`) | Anaïs et Victor (#104) ; l'API du test : PR #71 de Bastian |
| Étape 2, chemin B | Niveau choisi, `PATCH /api/courses/:lang/level` | `choose-level.tsx`, `level-picker.tsx` | moi (#67) ; Victor pour `nextLevel` et `LevelPicker` |
| Fin | `/learn/<lang>` : la page du cours | `learn/[lang]/page.tsx` | Victor, puis toute l'équipe |
| Garde | Un cours absent ou sans niveau renvoie vers `/onboarding?lang=xx` | `learn/[lang]/page.tsx` | Victor (#99) |

Cette garde est **dans la page du cours, pas dans un layout** : le test de positionnement, rangé sous le même dossier, doit rester accessible à un cours sans niveau (commentaire du code).

Dans ma PR d'origine, **rien ne redirigeait** vers l'onboarding. L'inscription menait à `/profile`. La page d'un cours non commencé affichait une carte avec un lien vers `/onboarding`.

## 4. Diagrammes

### 4.1 Séquence : de « Suivant » au cours

```mermaid
sequenceDiagram
  autonumber
  participant B as Navigateur
  participant P as OnboardingPage (serveur Next)
  participant A as API NestJS
  participant D as PostgreSQL

  B->>P: GET /fr/onboarding
  P->>A: GET /api/courses
  A-->>P: courses vide
  P-->>B: étape 1 (ChooseCourse)
  B->>A: POST /api/courses avec lang de et dailyGoal 30
  A->>D: INSERT UserLevel (level NULL)
  alt la langue est déjà commencée
    D-->>A: violation de la contrainte unique
    A-->>B: 409 course.alreadyStarted
    B->>B: FormError affiche la phrase traduite
  else cours créé
    A-->>B: 201 cours de, level null
    B->>P: router.replace puis router.refresh
    P->>A: GET /api/courses
    A-->>P: un cours de sans niveau
    P-->>B: étape 2 (ChooseLevel)
    B->>A: PATCH /api/courses/de/level avec level A2
    A->>D: UPDATE UserLevel et User.activeLang
    A-->>B: 200 cours de, level A2
    B->>B: la fusée finit (1500 ms)
    B->>P: router.replace vers /learn/de
  end
```

### 4.2 Décision : quelle étape afficher ? (`resolveOnboardingStep`)

```mermaid
flowchart TD
  A["Cours de l'apprenant + langue de ?lang= (wanted)"] --> B{"wanted est une langue valide ?"}
  B -->|"oui"| C{"L'apprenant a un cours dans cette langue ?"}
  C -->|"non"| S1P["Étape 1, cette langue déjà cochée"]
  C -->|"oui"| D{"Ce cours a un niveau ?"}
  D -->|"non"| S2W["Étape 2 pour ce cours"]
  D -->|"oui"| E{"Il existe un cours sans niveau ?"}
  B -->|"non ou absent"| E
  E -->|"oui"| S2["Étape 2 pour le plus récent"]
  E -->|"non"| S1["Étape 1, rien de coché"]
```

### 4.3 Décision : où va un apprenant connecté ? (code de Victor)

```mermaid
flowchart TD
  A["Connexion, ou lien vers /learn"] --> B{"Session valide ?"}
  B -->|"non"| L["/login"]
  B -->|"oui"| C{"Au moins un cours ?"}
  C -->|"non"| O1["/onboarding"]
  C -->|"oui"| D{"Le cours retenu a un niveau ?"}
  D -->|"non"| O2["/onboarding?lang=xx"]
  D -->|"oui"| K["/learn/xx"]
```

## 5. Un exemple concret pas à pas

Noé vient de créer son compte. L'interface est en français.

1. Il arrive sur `/fr/onboarding`. Le serveur appelle `GET /api/courses`, qui répond `{ "courses": [], "activeLang": null }`.
2. `resolveOnboardingStep([], null)` renvoie `{ step: 'chooseCourse', preselected: null }`. Il voit « Que veux-tu apprendre ? ». Le bouton « Suivant » est grisé.
3. Il coche « Deutsch » puis « 30 min ». Le bouton s'active. Il clique.
4. Le navigateur envoie `POST /api/courses` avec `{"lang":"de","dailyGoal":30}`. Réponse `201` : `{"lang":"de","level":null,"dailyGoal":30}`.
5. L'adresse devient `/fr/onboarding?lang=de` et le serveur recalcule. Les cours sont maintenant `[{ lang: 'de', level: null, dailyGoal: 30 }]`, et `wanted` vaut `'de'`. Le cours `de` a `level === null` : étape 2.
6. Il voit le drapeau allemand, « Deutsch », « Objectif quotidien : 30 min ».
7. **Il recharge la page.** Le serveur refait les étapes 1 et 5 : même cours sans niveau, donc **même écran**. Rien n'a été perdu.
8. Il clique « Je connais déjà mon niveau », choisit `A1`, puis « Commencer à apprendre ».
9. `nextLevel('A1')` vaut `'A2'`. Le navigateur envoie `PATCH /api/courses/de/level` avec `{"level":"A2"}`. La fusée décolle.
10. Réponse `200` : `{"lang":"de","level":"A2","dailyGoal":30}`. Après 1,5 seconde, il arrive sur `/fr/learn/de`.
11. S'il retourne sur `/fr/onboarding` : tous ses cours ont un niveau, donc étape 1, avec « Deutsch » désactivé.

## 6. Les tests

**Tests unitaires** ([onboarding.test.ts](../../../../apps/web/lib/courses/onboarding.test.ts), [courses-client.test.ts](../../../../apps/web/lib/courses/courses-client.test.ts))

| Test | Ce qu'il prouve | Auteur |
|---|---|---|
| aucun cours → étape 1 | Le point de départ. | moi |
| un cours sans niveau → étape 2 | Là où arrivent le rechargement, le retour arrière et le test abandonné. | moi |
| tous les cours ont un niveau → étape 1 | On peut ajouter une langue. | moi |
| deux cours sans niveau → le plus récent | `findLast`, pas `find`. | moi |
| `wanted` : ce cours-là, une langue précochée, ou le comportement habituel | Le paramètre `?lang=`. | Victor (#99) |
| `startCourse` renvoie le cours créé, sans niveau | Le cas normal. | moi |
| un 409 devient `{ ok: false, code: 'course.alreadyStarted', status: 409 }` | L'erreur arrive comme un **code**. | moi |
| une réponse qui n'est pas un cours → `server.unexpected` | La réponse est validée par `CourseSchema`. | moi |
| `setCourseLevel` met la langue dans le chemin, et un 404 devient `course.notFound` | L'appel du niveau. | moi |

**Tests navigateur** ([onboarding.spec.ts](../../../../e2e/tests/onboarding.spec.ts))

| Test | Ce qu'il prouve | Auteur |
|---|---|---|
| `a learner with no courses starts at the language step` | Étape 1 pour un compte sans cours. | moi |
| `refreshing at the level step keeps the language and the daily goal` | **Le test clé** : après un rechargement, on est toujours à l'étape 2. | moi |
| `switching to setting the level yourself needs no reload` | Ouvrir et fermer le choix du niveau ne change pas l'adresse. | moi |
| `picking a level explains what it means` | Chaque niveau affiche sa phrase d'explication. | moi (les phrases ont changé avec #104) |
| `a language already studied cannot be picked again` | La langue étudiée est désactivée, les autres non. | moi |
| `every language studied leaves the form inert, with a way back` | Trois cours : tout est désactivé, et le lien de retour est là. | moi |
| `the course starts one level above...`, `the start button stays disabled...`, `a complete beginner gets the A1 course`, `the switcher can add a language` | La règle du niveau suivant, et l'ajout d'une langue depuis le cours. | Victor (dans #67) |
| les trois tests sur `?lang=` | Langue précochée, valeur inconnue ignorée, autre langue choisie. | Victor (#99) |

Deux choix que j'ai faits dans ces tests :

- **La fixture `freshLearner`** : un compte neuf pour chaque test qui crée un cours. Un cours ne peut pas être supprimé. Avec un compte partagé, un test laisserait un cours derrière lui, et le test suivant dépendrait de l'ordre d'exécution. Les tests qui ne font que regarder utilisent aujourd'hui les comptes partagés `signedIn` et `onboarded` (changement de Victor).
- **L'aide `pick`** : les boutons radio sont `sr-only`, donc leur étiquette reçoit le clic à leur place. Le test clique sur le texte de l'étiquette, comme une vraie personne.

```ts
const pick = (page: Page, group: string, option: string) =>
  page.getByRole('group', { name: group }).getByText(option, { exact: true }).click();
```

Les commandes :

```sh
pnpm --filter @ft/web test                                   # tous les tests unitaires du web
pnpm --filter @ft/web exec vitest run lib/courses/onboarding.test.ts # un seul fichier
make playwright                                              # tests navigateur, pile déjà lancée
```

## 7. Les concepts à savoir expliquer

**Rendu côté serveur (SSR).** La page est construite sur le serveur, avec les données du visiteur, puis envoyée en HTML. Le navigateur affiche le bon écran dès la première réponse.

**Composant serveur et composant client.** `page.tsx` charge et décide. `ChooseCourse` et `ChooseLevel` gèrent les clics. Le serveur passe des données simples en propriétés (`studied`, `course`).

**État déduit et état local.** Ce qui doit survivre à un rechargement vit en base (le cours, son niveau). Ce qui ne concerne que l'écran du moment vit dans `useState` (ce qui est coché, le choix du niveau ouvert ou non).

**Union discriminée (TypeScript).** `OnboardingStep` vaut soit `{ step: 'chooseCourse', preselected }`, soit `{ step: 'chooseLevel', course }`. Après `step.step === 'chooseCourse'`, TypeScript sait quels champs existent.

**Valider des deux côtés.** Le navigateur empêche l'envoi d'un formulaire incomplet. Le serveur revalide tout, parce qu'une requête peut être envoyée sans passer par le formulaire. La base ajoute la contrainte d'unicité.

**Accessibilité.** `fieldset` et `legend` nomment chaque groupe de boutons radio. `role="alert"` annonce une erreur. Les images décoratives ont `aria-hidden`. `prefers-reduced-motion` coupe la fusée.

## 8. Questions possibles à la défense

**Q : Comment la page sait-elle à quelle étape est l'apprenant ?**

R : Elle ne le retient pas, elle le déduit. Le serveur charge les cours et appelle `resolveOnboardingStep`. Un cours sans niveau : étape 2. Sinon : étape 1.

**Q : Que se passe-t-il s'il recharge la page à l'étape 2 ?**

R : Rien ne change. « Suivant » a déjà créé le cours en base, sans niveau. Le serveur le retrouve et rend de nouveau l'étape 2. Un test Playwright le vérifie.

**Q : Et s'il revient en arrière, ou quitte le test de positionnement ?**

R : Même réponse : tant que le cours n'a pas de niveau, `/onboarding` montre l'étape 2. Une fois le niveau fixé, elle montre l'étape 1 avec cette langue désactivée. Et sans `router.refresh()` après « Suivant », le serveur ne relirait rien : l'écran resterait sur l'étape 1.

**Q : Pourquoi ne pas garder l'étape dans un `useState` ? Et pourquoi créer le cours dès l'étape 1 ?**

R : Un état React disparaît au rechargement : l'apprenant retomberait sur l'étape 1 alors que son cours existe déjà. En créant le cours tout de suite, la langue et l'objectif sont en base. C'est ce qui permet à l'étape 2 de survivre à un rechargement ou à un test abandonné.

**Q : Qui redirige vers l'onboarding un compte sans cours ?**

R : Pas mon code. C'est Victor (#99) : `signup-form.tsx` après l'inscription, `landingPath` dans `lib/courses/courses.ts` pour `/learn`, et une garde dans la page du cours. La garde est dans la page, pas dans un layout, pour que le test de positionnement reste accessible.

**Q : Pourquoi un composant serveur pour la page et des composants client pour les étapes ?**

R : Charger les cours demande le cookie et l'API : c'est le travail du serveur. Cocher une case et envoyer un formulaire demandent un état et des événements : c'est le travail du navigateur.

**Q : Comment une erreur comme le 409 `course.alreadyStarted` est-elle affichée ?**

R : `startCourse` renvoie `{ ok: false, code, status }`. `useErrorMessage` traduit le code, et `FormError` l'affiche dans un `<p role="alert">`. Ce 409 n'arrive que si un autre onglet a créé le même cours avant.

**Q : La validation est-elle faite des deux côtés ?**

R : Oui, mais pas de la même façon. Côté client, le bouton est désactivé tant que la langue ou l'objectif manque, et les choix viennent de listes fixes. Côté serveur, l'API valide avec le schéma Zod partagé `StartCourseSchema`, et la base refuse un doublon.

**Q (piège) : As-tu écrit la règle « le cours commence un niveau au-dessus » ?**

R : Non. C'est le commit de Victor dans ma PR (`efe02d68`). Ma version envoyait le niveau choisi tel quel. Aujourd'hui `nextLevel` est dans `lib/courses/level.ts` et la grille dans `LevelPicker`, tous deux de Victor.

**Q (piège) : `level-ladder.tsx` est dans ta PR. Où est-il ?**

R : Supprimé dans #104 par Victor. L'échelle existe toujours, dans `components/courses/level-picker.tsx`. Dans Git, ce fichier est au nom d'Anaïs parce que le squash de #104 est le sien.

**Q (piège) : Y a-t-il un niveau A0 en base ?**

R : Non. Dans ma PR, j'ai d'abord ajouté `A0` à l'enum, puis je l'ai retiré (commits `698f72af` et `3467ff25`), pour ne pas contredire le travail en cours sur le test de positionnement. Aujourd'hui, `A0` est seulement une étiquette d'affichage (`BEGINNER`, code de Victor) pour « je débute ». La base stocke de `A1` à `C2`.

**Q (piège) : Une limite de ton code ?**

R : `choose-course.tsx` a sa propre liste `DAILY_GOALS` (`[10, 30, 60]`), alors que le paquet partagé exporte la même. Elle est typée `DailyGoal`, donc une valeur que le schéma refuse ne compilerait plus, mais c'est une copie. Autre limite : pas de `safeParse` côté client avant l'envoi, la vraie validation est celle du serveur.
