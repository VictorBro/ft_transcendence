# La page « toutes les leçons » : recherche, filtres, tri, groupes et pages

> PR concernées : **#196** (la page, squash `7d26dc5`, 21 commits d'origine, tous de moi), puis deux corrections à moi : **#227** (issue #223 : filtres qui ne pouvaient donner que 0 leçon, compteurs à côté des cases) et **#228** (issue #226 : un clic sur un lien annulé par un changement de filtre).
> Fichiers principaux : [page.tsx](<../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/page.tsx>), [lesson-list.tsx](<../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/lesson-list.tsx>), [live-form.tsx](<../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/live-form.tsx>), [fold-details.tsx](<../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/fold-details.tsx>), [lib/lesson/list.ts](../../../../apps/web/lib/lesson/list.ts), [e2e/tests/lessons.spec.ts](../../../../e2e/tests/lessons.spec.ts).
> **Pas à moi** : l'API de recherche `GET /api/courses/:lang/lessons` et `searchLessons` sont d'Endrit (#128, voir [../../endrit/lessons-api/README.md](../../endrit/lessons-api/README.md)). Le schéma `LessonQuerySchema`, `LESSONS_PAGE_SIZE` et `foldText` sont de Bastian (#103). Le client `apiGet` est de Bastian (#57). J'ai seulement **ajouté** des choses dans ces fichiers : je dis lesquelles plus bas.
> Modules du sujet : [Advanced search](../../../modules/advanced-search.md) (Minor) et [Server-Side Rendering](../../../modules/ssr.md) (Minor).
> Suite : [live-form.md](live-form.md) (le détail de `LiveForm`), [tests.md](tests.md), [concepts.md](concepts.md) (concepts et questions).

## 1. À quoi ça sert

Un niveau contient beaucoup de leçons. La page du cours n'en montre que quelques-unes (celles du jour). Ma page, `/learn/fr/lessons`, les montre **toutes**, et permet de s'y retrouver :

- **chercher** un mot dans le titre ou le résumé ;
- **filtrer** avec des cases à cocher : Statut, Type, Points de grammaire (Topics), Thèmes ;
- **trier** (Ordre, Score, Dernière fois finie), dans un sens ou dans l'autre ;
- **grouper** (aucun, statut, jour, type) : un titre apparaît là où le groupe change ;
- **changer de page** : 20 leçons par page.

L'idée centrale : **toute la vue est écrite dans l'adresse de la page**. Par exemple `/en/learn/fr/lessons?kind=grammar&sort=score&dir=desc&page=2`. Il n'y a pas d'état caché dans React. Ça donne quatre choses d'un coup :

1. **Partage** : je copie l'adresse, un autre onglet montre exactement la même liste.
2. **Bouton retour** : chaque changement est une nouvelle adresse dans l'historique, donc Retour annule un changement.
3. **Rendu serveur** : le serveur lit l'adresse et fabrique le HTML complet. Pas besoin d'attendre du JavaScript pour voir la liste.
4. **Sans JavaScript** : la page est un simple formulaire HTML. Elle marche avec JavaScript coupé.

### Ce que la page démontre pour chaque module

| Module | Ce que la page montre |
| --- | --- |
| [Advanced search](../../../modules/advanced-search.md) : « filters, sorting, and pagination » | Une recherche texte, quatre blocs de filtres, trois tris dans deux sens, quatre groupes, des pages de 20. C'est la seule page avec laquelle on réclame ce module. Ma part : toute l'interface. La recherche côté API est d'Endrit. |
| [SSR](../../../modules/ssr.md) | `page.tsx` est un composant serveur. Il appelle l'API **pendant le rendu** et envoie un HTML déjà rempli. Avec JavaScript coupé : les filtres (bouton **Apply**), les puces, **Clear filters**, les numéros de page, les compteurs et le panneau de filtres du téléphone marchent tous. Trois tests navigateur le prouvent avec `javaScriptEnabled: false`. |

### Mots techniques

| Mot | Explication simple |
| --- | --- |
| **Query string** | La partie de l'adresse après le `?` : `?kind=grammar&page=2`. Des paires nom=valeur. |
| **`searchParams`** | Ce que Next.js donne à une page : la query string déjà découpée en objet. |
| **Formulaire `GET`** | Un `<form method="get">`. Quand on l'envoie, le navigateur met les champs dans la query string et charge cette adresse. Aucun JavaScript. |
| **Composant serveur** | Un composant React qui tourne **seulement sur le serveur**. Il peut appeler l'API et attendre la réponse. Il n'envoie pas son code au navigateur, juste son HTML. |
| **Composant client** | Un fichier qui commence par `'use client'`. Son code part aussi dans le navigateur. Il peut réagir aux clics (`onChange`, `useState`...). |
| **Hydratation** | Le navigateur reçoit d'abord le HTML. Ensuite React se « branche » dessus : il attache les gestionnaires d'événements. Avant ce moment, la page est visible mais pas encore vivante. |
| **Amélioration progressive** | On construit d'abord la version qui marche sans JavaScript. Puis JavaScript ajoute du confort par-dessus, sans rien casser. |
| **Debounce** | Attendre que la personne arrête de taper avant d'agir. Ici 250 ms. |
| **Pagination côté serveur** | C'est le serveur qui coupe la liste en pages. Le navigateur ne reçoit que 20 leçons, pas tout le niveau. |
| **Schéma Zod** | Une description de la forme attendue d'une donnée. `parse` la vérifie et la nettoie. |
| **Puce (chip)** | Le petit bouton arrondi « Grammar × » au-dessus de la liste, qui enlève un filtre. |
| **`:target`** | Un sélecteur CSS : il vise l'élément dont l'`id` est dans l'adresse après le `#`. `#filters` ouvre le panneau des filtres sans JavaScript. |
| **Transition** (`useTransition`) | Un outil React : « lance cette navigation, et dis-moi tant qu'elle n'est pas finie ». Sert à griser la liste pendant le chargement. |

## 2. Les fichiers

### Ce que j'ai écrit

| Fichier | Rôle | Auteur |
| --- | --- | --- |
| [page.tsx](<../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/page.tsx>) | Composant serveur. Vérifie la session et le cours, lit `searchParams`, appelle l'API, assemble la page. | Moi (#196). Une ligne changée dans #227 (passer `counts` aux filtres). |
| [lesson-list.tsx](<../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/lesson-list.tsx>) | Les morceaux de la page, tous rendus sur le serveur : `LessonFilters`, `LessonToolbar`, `ActiveFilters`, `LessonRows`, `LessonPager`. | Moi (#196, puis #227 pour les compteurs et les cases désactivées). |
| [live-form.tsx](<../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/live-form.tsx>) | Composant client. Le `<form method="get">`, et ce que JavaScript ajoute : appliquer chaque changement tout de suite. | Moi (#196, #227, #228). Endrit y a ajouté **deux lignes de commentaire** dans #203 (voir plus bas). |
| [fold-details.tsx](<../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/fold-details.tsx>) | Composant client. Le pli `<details>` de Topics et Themes, qui ne se referme pas sous la souris. | Moi (#196). |
| [lib/lesson/list.ts](../../../../apps/web/lib/lesson/list.ts) | Logique pure, sans React : écrire la vue dans une URL (`lessonQueryParams`, `lessonsHref`), grouper les lignes (`groupKey`, `groupRows`), `previousDay`. | Moi (#196). |
| [lib/lesson/list.test.ts](../../../../apps/web/lib/lesson/list.test.ts) | Les tests unitaires de ce fichier. | Moi (#196). |
| [e2e/tests/lessons.spec.ts](../../../../e2e/tests/lessons.spec.ts) | Les tests navigateur de la page. | Moi (#196, #227, #228). |
| `apps/web/messages/en.json`, `fr.json`, `de.json` | #196 y ajoute les blocs `Lessons`, `Topics` et `Themes` (les textes de la page, en trois langues). | Fichiers partagés par toute l'équipe ; ces blocs sont de moi. |

### Ce que j'ai modifié chez les autres

| Fichier | À qui | Ce que j'y ai changé |
| --- | --- | --- |
| [lib/lesson/lessons.ts](../../../../apps/web/lib/lesson/lessons.ts) | Bastian (#186 : `loadToday`, `lessonPath`) | #196 ajoute `loadLessonPage` : l'appel serveur à `GET /api/courses/:lang/lessons`. |
| [packages/shared/src/schemas/lesson.ts](../../../../packages/shared/src/schemas/lesson.ts) | Bastian (#103), Endrit (#128), Anaïs | #196 : le champ `ready` sur `LessonCardSchema`, `LESSON_ROW_STATUSES`, `rowStatus`, et le filtre `status` accepte `soon`. #227 : `LessonCountsSchema` et le champ `counts` de `LessonPageSchema`. Plus les tests dans [lesson.test.ts](../../../../packages/shared/src/schemas/lesson.test.ts). |
| [lesson-search.ts](../../../../apps/api/src/lessons/lesson-search.ts) et [son test](../../../../apps/api/src/lessons/lesson-search.spec.ts) | Endrit (#128) | #196 : le statut `soon` dans les filtres, les groupes et les tris. #227 : Topics et Themes deviennent un seul filtre (un OU), et la fonction `filterCounts`. Détail en 3.8. |
| [course-lookup.ts](../../../../apps/api/src/lessons/course-lookup.ts) et [son test](../../../../apps/api/src/lessons/course-lookup.spec.ts) | Endrit (#128), Bastian (#171) | #196 : une ligne, `ready: true` dans `LESSON_SELECT`. |
| [lessons.service.ts](../../../../apps/api/src/lessons/lessons.service.ts) | Endrit (#128), puis Bastian, Anaïs, Victor et moi | #196 : `load()` ne fabrique plus deux listes (`lessons` et `ruleLessons`), une seule suffit puisque la carte porte `ready`. #227 : `counts: filterCounts(...)` dans la réponse. |
| [lessons.e2e-spec.ts](../../../../apps/api/test/lessons.e2e-spec.ts) | Endrit (#128) | #196 : le test « lists a lesson not ready as soon, never as todo ». #227 : deux tests sur les compteurs et le OU. |
| [e2e/tests/today.spec.ts](../../../../e2e/tests/today.spec.ts) | Bastian (#186) | #196 enlève l'utilitaire local `finishBlank` et appelle `finishThroughApi(..., { share: 0 })`, écrit par Bastian dans #192, qui fait la même chose. |
| [e2e/support/routes.ts](../../../../e2e/support/routes.ts) | Victor, puis toute l'équipe | #196 : une ligne, la route `all lessons` dans `PAGE_ROUTES`. `console.spec.ts` visite chaque route de cette liste et échoue si la console du navigateur affiche quelque chose. |

### Ce qu'Endrit a retouché dans mon code

Dans #203 (sa PR de la leçon de lecture), Endrit a ajouté deux lignes à `moveHash` dans `live-form.tsx` : un commentaire et un `eslint-disable-next-line`. Le code ne change pas. L'outil de vérification (lint) signalait `window.location.href = ...` ; son commit explique que c'est voulu, puisque seule la partie après `#` bouge.

### Sur quoi je m'appuie

- **L'API de recherche d'Endrit** (#128) : elle garde, trie et coupe les leçons. Ma page lui envoie la vue et affiche sa réponse.
- **`apiGet` de Bastian** (#57), dans [lib/api/api.ts](../../../../apps/web/lib/api/api.ts) (fichier commencé par Victor) : l'appel du serveur Next vers NestJS, avec le cookie.
- **`requireCourses` et `findCourse` de Victor**, dans [lib/courses/courses.ts](../../../../apps/web/lib/courses/courses.ts) : savoir qui est connecté et quels cours il suit.
- **Le lien « See all lessons »** de la page du cours est de Bastian (#186). Le défi du jour d'Anaïs envoie aussi vers ma page avec un filtre déjà posé (`?kind=...&group=status`, dans `components/courses/gamification.tsx`).

### Diagramme des fichiers

```mermaid
flowchart TD
    PAGE["page.tsx (serveur)"]
    LIST["lesson-list.tsx (serveur)"]
    LIVE["live-form.tsx (client)"]
    FOLD["fold-details.tsx (client)"]
    LL["lib/lesson/list.ts (logique pure)"]
    LES["lib/lesson/lessons.ts : loadLessonPage"]
    API["lib/api/api.ts : apiGet (Bastian, Victor)"]
    CRS["lib/courses/courses.ts (Victor)"]
    SH["packages/shared : schemas/lesson.ts"]
    NEST["NestJS : lessons.controller, lessons.service"]
    SEARCH["lesson-search.ts (Endrit, plus mes ajouts)"]

    PAGE --> CRS
    PAGE --> LES
    PAGE --> LIST
    PAGE --> LIVE
    LIST --> FOLD
    LIST --> LL
    LIVE --> LL
    LES --> LL
    LES --> API
    API -->|"HTTP, avec le cookie"| NEST
    NEST --> SEARCH
    PAGE --> SH
    LIVE --> SH
    LL --> SH
    SEARCH --> SH
```

## 3. Le code, morceau par morceau

### 3.1 `page.tsx` : le serveur lit l'adresse et fabrique la page

```tsx
/** Reads the session, the courses and the learner's results on every request. */
export const dynamic = 'force-dynamic';
```

`force-dynamic` dit à Next.js : ne garde jamais cette page en cache, refais-la à chaque demande. Normal : elle montre les résultats **d'une personne précise**.

```tsx
  // First, so an anonymous visitor gets /login and not a 404 or onboarding.
  const { courses } = await requireCourses();

  const { lang } = await params;
  const parsed = LanguageSchema.safeParse(lang);
  if (!parsed.success) {
    notFound();
  }

  // #52 guards the course home only, not the pages below it.
  const course = findCourse(courses, parsed.data);
  if (course === null || course.level === null) {
    redirect(`/onboarding?lang=${parsed.data}`);
  }
```

Trois contrôles, dans cet ordre :

1. `requireCourses()` : pas connecté → page de connexion. C'est fait **en premier**, pour qu'un visiteur anonyme ne voie ni une 404 ni l'onboarding.
2. La langue de l'adresse (`fr` dans `/learn/fr/lessons`) est-elle une langue qu'on peut apprendre ? Sinon `notFound()` : une 404.
3. Est-ce que j'étudie cette langue, et est-ce que j'ai un niveau ? Sinon, direction l'onboarding avec cette langue déjà choisie.

```tsx
  // Every field falls back to its default, so a hand-edited URL shows the
  // default view, and the form shows what the API applies.
  const query = LessonQuerySchema.parse(await searchParams);
  const page = await loadLessonPage(course.lang, query);
  if (page === 'signed-out') {
    redirect('/login');
  }
  // The page really shown: past the end, the API gives the last one.
  const shown = { ...query, page: page.page };
```

- `LessonQuerySchema.parse` transforme la query string en un objet propre (`query`). Il **ne plante jamais** (voir 3.2).
- `loadLessonPage` appelle l'API (voir 3.3) et le composant **attend** la réponse avec `await`. C'est possible parce que c'est un composant serveur.
- `shown` : si je demande `?page=99` et qu'il n'y a que 6 pages, l'API répond la page 6. J'utilise ce numéro **réel** pour construire les liens, pas le 99 de l'adresse.

Le rendu ensuite : `LiveForm` (le formulaire) entoure tout. Dedans : `LessonFilters` à gauche, puis `LessonToolbar`, `ActiveFilters`, et soit le message « No lesson matches these filters. » (quand `page.total === 0`), soit `LessonRows` et `LessonPager`.

**Pourquoi un seul formulaire autour de tout ?** Parce que les cases (à gauche) et la recherche, le tri, le groupe (en haut) doivent partir **ensemble** dans la même adresse.

### 3.2 La validation de l'adresse : `LessonQuerySchema`

Le schéma est dans [packages/shared/src/schemas/lesson.ts](../../../../packages/shared/src/schemas/lesson.ts). Il est de Bastian (#103) ; Endrit y a ajouté la lecture d'une clé répétée (#128) ; moi, la valeur `soon` (#196).

```ts
export const LessonQuerySchema = z.object({
  q: z
    .string()
    // Cut by code point, so an emoji is never split, and trim again after the cut.
    .transform((q) => [...q.trim()].slice(0, LESSON_QUERY_MAX).join('').trim())
    .catch(''),
  status: commaList(LESSON_ROW_STATUSES),
  kind: commaList(LESSON_KINDS),
  topic: commaList(TOPICS),
  theme: commaList(THEMES),
  sort: z.enum(LESSON_SORTS).catch('position'),
  dir: z.enum(SORT_DIRECTIONS).catch('asc'),
  group: z.enum(LESSON_GROUPS).catch('none'),
  // Digits only: Number() would read 0x10 as 16 and 1e2 as 100.
  page: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1)).catch(1),
});
```

Le mot-clé est `.catch(...)` : « si la valeur est mauvaise, prends celle-ci à la place ». Donc :

| Dans l'adresse | Ce que la page lit |
| --- | --- |
| `?page=abc` | `page = 1` (pas que des chiffres, la règle `^\d+$` échoue) |
| `?page=0` | `page = 1` (le minimum est 1) |
| `?sort=foo` | `sort = 'position'` |
| `?kind=grammar,foo` | `kind = ['grammar']` (la valeur inconnue est jetée, pas refusée) |
| `?truc=1` (clé inconnue) | ignorée |
| `?q=` suivi de 150 lettres | coupé à 100 (`LESSON_QUERY_MAX`) |
| `?page=99`, 6 pages en tout | `page = 99` ici, puis l'API répond la dernière page |

**Le même schéma sert des deux côtés.** Ma page l'utilise pour remplir le formulaire. L'API l'utilise aussi (`LessonQueryDto`, d'Endrit). Résultat : une adresse modifiée à la main ne donne jamais d'erreur 400, et le formulaire montre toujours exactement ce que l'API a appliqué.

Une liste peut s'écrire de deux façons, lues pareil : `kind=grammar,reading` (ce que mes liens écrivent) ou `kind=grammar&kind=reading` (ce qu'un formulaire de cases à cocher envoie tout seul).

### 3.3 L'appel à l'API pendant le rendu : `loadLessonPage`

Dans [lib/lesson/lessons.ts](../../../../apps/web/lib/lesson/lessons.ts) :

```ts
export async function loadLessonPage(
  lang: Language,
  query: LessonQuery,
): Promise<LessonPage | 'signed-out'> {
  const result = await apiGet(
    LessonPageSchema,
    `/api/courses/${lang}/lessons`,
    lessonQueryParams(query),
  );

  if (result.status === 'unavailable') {
    throw new Error(`Could not load the lessons: ${result.reason}`);
  }
  return result.status === 'signed-out' ? 'signed-out' : result.data;
}
```

Le navigateur ne parle pas à l'API ici. C'est **le serveur Next.js** qui appelle NestJS, pendant qu'il fabrique la page. Trois points à savoir sur `apiGet` (de Bastian, dans [lib/api/api.ts](../../../../apps/web/lib/api/api.ts)) :

- **Le cookie est recopié.** `apiGet` lit les cookies de la requête du navigateur (`cookies()` de Next) et les met dans l'en-tête `cookie` de son propre appel. Sans ça, l'API ne saurait pas qui demande. Il recopie aussi `x-forwarded-for` (l'adresse du visiteur), pour que la limite de débit compte la bonne personne.
- **L'adresse est interne** : `API_INTERNAL_URL`, ou `http://api:3001` par défaut (le réseau Docker). Avec `cache: 'no-store'` : jamais de réponse gardée.
- **La réponse est vérifiée** avec `LessonPageSchema`. Trois issues : `ok`, `signed-out` (l'API a répondu 401), `unavailable` (tout le reste).

Ma fonction traite les deux échecs différemment : `signed-out` → la page redirige vers `/login`. `unavailable` → je lance une erreur, et la page d'erreur s'affiche. Je ne redirige pas vers le login dans ce cas : une panne de l'API ne doit pas ressembler à une déconnexion.

### 3.4 Écrire la vue dans une adresse : `lib/lesson/list.ts`

```ts
/** What a query reads as when the URL says nothing: the API's defaults. */
const DEFAULTS = LessonQuerySchema.parse({});

export function lessonQueryParams(query: LessonQuery): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) {
    const text = Array.isArray(value) ? value.join(',') : String(value);
    const fallback = DEFAULTS[key as keyof LessonQuery];
    if (text !== (Array.isArray(fallback) ? fallback.join(',') : String(fallback))) {
      params[key] = text;
    }
  }
  return params;
}

/** The all lessons page at this query. */
export function lessonsHref(lang: string, query: LessonQuery): string {
  const search = new URLSearchParams(lessonQueryParams(query)).toString();
  return `/learn/${lang}/lessons${search === '' ? '' : `?${search}`}`;
}
```

C'est l'inverse du schéma : le schéma **lit** une adresse, ces deux fonctions en **écrivent** une.

- `DEFAULTS` : je demande au schéma ce qu'il lit quand l'adresse est vide. Je n'ai donc pas à recopier les valeurs par défaut : elles viennent d'un seul endroit.
- `lessonQueryParams` : pour chaque champ, s'il vaut sa valeur par défaut, je ne l'écris pas. La vue par défaut est donc l'adresse nue `/learn/fr/lessons`, et les liens restent courts.
- Les listes sont écrites avec des virgules, parce que `apiGet` ne pose chaque clé qu'une fois.

Tout le monde passe par `lessonsHref` : les puces, les numéros de page, `LiveForm`, et l'appel à l'API. Une seule façon d'écrire une vue, donc deux vues identiques ont toujours la même adresse.

Ce fichier contient aussi le groupement :

```ts
export function groupKey(card: LessonCard, group: LessonQuery['group']): string {
  switch (group) {
    case 'none':
      return '';
    case 'status':
      return rowStatus(card);
    case 'kind':
      return card.kind;
    case 'day':
      return card.ready ? (card.day ?? 'todo') : 'soon';
  }
}
```

`groupRows` parcourt les leçons **dans l'ordre que l'API a déjà trié** et commence un nouveau bloc chaque fois que la clé change. Je ne trie rien côté web : je pose seulement les titres. Un titre apparaît donc en haut de chaque page et là où le groupe change.

**Pourquoi séparer ce fichier ?** Il n'a ni React ni réseau. Je peux le tester avec de simples appels de fonction.

### 3.5 `lesson-list.tsx` : le HTML de base, qui marche sans JavaScript

Tout ce fichier est rendu sur le serveur. Voici les éléments HTML qui portent la page.

**Les cases** (`Choices`) :

```tsx
            <input
              type="checkbox"
              name={name}
              value={option.value}
              defaultChecked={isChecked}
              disabled={option.count === 0 && !isChecked}
              className="size-4 shrink-0 accent-slate-100"
            />
```

- `name` et `value` : ce que le formulaire envoie (`kind=grammar`).
- `defaultChecked` : cochée si l'adresse le dit. Le serveur « pré-remplit » le formulaire depuis l'URL.
- `disabled` (#227) : une case qui donnerait 0 leçon est grisée. **Sauf** si elle est déjà cochée, pour qu'on puisse toujours la décocher.
- Le nombre à côté de chaque case (`option.count`) vient de l'API (voir 3.8).

**La recherche et les trois listes déroulantes** (`LessonToolbar`) : un `<input type="search" name="q">` et trois `<select>` nommés `sort`, `dir`, `group`. Et ceci :

```tsx
        {/* Only without JavaScript: with it, LiveForm applies every change. */}
        <noscript>
          <button type="submit" className={PRIMARY_BUTTON}>
            {t('apply')}
          </button>
        </noscript>
```

`<noscript>` : le navigateur n'affiche son contenu **que si JavaScript est coupé**. Le bouton **Apply** n'existe donc que dans ce cas.

**Les puces** (`ActiveFilters`) : chaque filtre actif est un **lien** vers la même vue sans lui.

```tsx
  const without = (patch: Partial<LessonQuery>) =>
    lessonsHref(lang, { ...query, ...patch, page: 1 });
```

Enlever un filtre ramène à la page 1 (la liste change, l'ancienne page n'a plus de sens). **Clear filters** est un lien vers l'adresse nue.

**Les lignes** (`LessonRow`) : une leçon prête est un lien vers sa page. Une leçon pas encore écrite (`ready` à `false`) est grisée, marquée « Coming soon », sans score, sans date et sans lien.

**Les pages** (`LessonPager`) :

```tsx
  const last = Math.max(1, Math.ceil(page.total / page.pageSize));
  const from = (page.page - 1) * page.pageSize + 1;
  const to = from + page.items.length - 1;
  const href = (number: number) => lessonsHref(lang, { ...query, page: number });
```

- `last` : le nombre de pages. 45 leçons / 20 = 2,25, arrondi au-dessus : 3.
- `from` et `to` : le texte « 21 to 40 of 45 ».
- `href` : chaque lien de page **garde tout le reste** de la vue (`...query`) et ne change que `page`.

La taille de page n'est pas décidée ici : la page lit `page.pageSize` dans la réponse de l'API. La valeur est `LESSONS_PAGE_SIZE = 20`, dans le code partagé.

**Le panneau du téléphone** : sur petit écran, les filtres sont cachés. Le lien **Filters** pointe vers `#filters`. La colonne des filtres a `id="filters"`, et ses classes CSS `max-lg:target:...` la transforment en panneau plein écran quand l'adresse finit par `#filters`. **Close** est un lien vers `#`. Le bouton du bas est un vrai bouton d'envoi :

```tsx
          <button type="submit" formAction="?" data-close-sheet className={PRIMARY_BUTTON}>
            {t('showResults')}
          </button>
```

Sans JavaScript, il envoie le formulaire. `formAction="?"` envoie vers l'adresse **sans** `#filters`, sinon le panneau resterait ouvert après l'envoi.

### 3.6 `live-form.tsx` : ce que JavaScript ajoute

Sans JavaScript, il faut cliquer **Apply**. Avec JavaScript, `LiveForm` applique chaque changement tout seul. Le formulaire reste le même `<form method="get">` :

```tsx
const SEARCH_DELAY_MS = 250;
```

```tsx
      onChange={(event) => {
        const search = event.target instanceof HTMLInputElement && event.target.type === 'search';
        apply(search ? SEARCH_DELAY_MS : 0);
      }}
```

Un seul `onChange` sur le formulaire reçoit les changements de **tous** les champs (l'événement remonte jusqu'à lui). Une case ou une liste déroulante : on applique tout de suite. La recherche : on attend 250 ms après la dernière touche, pour ne pas demander au serveur une page par lettre tapée.

`apply` fait quatre choses : il lit les champs, les passe dans `LessonQuerySchema`, fabrique l'adresse avec `lessonsHref`, et navigue :

```tsx
      startTransition(() => router.push(`${href}${window.location.hash}`, { scroll: false }));
```

- `router.push` : **ajoute** une entrée dans l'historique. C'est pour ça que Retour annule **un** changement. (Ma première version remplaçait l'adresse ; Retour enlevait alors tous les filtres d'un coup.)
- `startTransition` : pendant que le serveur prépare la vue suivante, `pending` vaut `true`. Le formulaire porte alors `data-pending`, et la liste devient à moitié transparente (classe `group-data-pending:opacity-50` dans `LessonRows`).
- `scroll: false` : la page ne remonte pas, sinon la case sous la souris bougerait.
- Le formulaire n'a pas de champ `page` : un changement de filtre repart donc de la page 1.

Le reste du fichier règle des cas où **deux navigations se croisent** (je coche pendant qu'une autre vue arrive, je clique Retour pendant un chargement, je tape avant l'hydratation...). C'est expliqué dans [live-form.md](live-form.md).

**Pourquoi un composant client ici, et pas toute la page ?** Seul le formulaire a besoin de réagir. `LiveForm` reçoit le reste en `children` : ce contenu a déjà été rendu par le serveur, il passe tel quel. Le navigateur télécharge donc le code de `LiveForm` et de `FoldDetails`, pas celui de la liste.

### 3.7 `fold-details.tsx` : un pli qui ne se referme pas tout seul

Topics (13 cases) et Themes (14 cases) sont rangés dans un `<details>`, l'élément HTML qui se plie et se déplie sans JavaScript.

Le problème : le serveur ouvre le pli quand une de ses cases est cochée. Si je décoche la **dernière** case, la vue suivante arrive avec « rien de coché », donc pli fermé : il se refermait sous ma souris.

```tsx
  const [open, setOpen] = useState(checked);
  // Adjusted while rendering, not in an effect: React's way to follow a prop.
  const [wasChecked, setWasChecked] = useState(checked);
  if (checked !== wasChecked) {
    setWasChecked(checked);
    if (checked) setOpen(true);
  }

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className={className}
    >
```

La règle : le serveur dit seulement **comment le pli commence** (`useState(checked)`). Ensuite c'est moi, l'utilisateur, qui l'ouvre et le ferme (`onToggle`). Une seule exception : si `checked` passe de faux à vrai (une case cochée « depuis ailleurs » : Retour, un lien), le pli s'ouvre. Il ne se ferme jamais tout seul.

### 3.8 Ce que j'ai ajouté dans l'API d'Endrit

La recherche d'origine (#128, d'Endrit) fait déjà : le texte sans accents, les filtres statut, type, topic, thème, les trois tris, les quatre groupes et les pages. **Je n'ai ajouté ni tri ni groupe.** Voici mes ajouts.

**#196 : les leçons pas encore écrites (« Coming soon »).** Avant, la liste ne savait pas dire qu'une leçon n'était pas jouable. J'ai fait sortir le champ `ready` sur chaque carte (une ligne dans `LESSON_SELECT`), et ajouté dans le code partagé :

```ts
export const LESSON_ROW_STATUSES = [...LESSON_STATUSES, 'soon'] as const;
export type LessonRowStatus = (typeof LESSON_ROW_STATUSES)[number];

export function rowStatus(card: Pick<LessonCard, 'ready' | 'status'>): LessonRowStatus {
  return card.ready ? card.status : 'soon';
}
```

Une leçon pas prête est `soon`, **quel que soit son résultat**. Dans `lesson-search.ts`, j'ai branché ça à quatre endroits :

- le filtre statut lit `rowStatus(card)` : `status=soon` existe, et `todo` (« Not started ») ne liste plus que des leçons jouables ;
- le groupe par statut : `failed`, `todo`, `done`, puis `soon` (`STATUS_ORDER`) ;
- le groupe par jour : les leçons pas prêtes vont tout à la fin (`soonLast`) ;
- les tris par score et par date : une leçon pas prête est triée comme jamais commencée (`shownScore`, `shownFinishedAt`), parce que sa ligne ne montre ni score ni date.

**#227 : Topics OU Themes, et les compteurs.** Le bug (#223) : une leçon de grammaire a un topic et jamais de thème ; les autres ont un thème et jamais de topic. Avec un ET entre les deux blocs, cocher « Pronouns » et « Travel » donnait **toujours 0**, sans explication. Ma correction dans `matchesFilters` :

```ts
    (query.topic.length + query.theme.length === 0 ||
      (card.topic !== null && query.topic.includes(card.topic)) ||
      (card.theme !== null && query.theme.includes(card.theme)))
```

Topics et Themes forment maintenant **un seul filtre**, avec un OU : « Pronouns » + « Travel » donne les leçons de grammaire sur les pronoms **et** les leçons sur le voyage.

Et une nouvelle fonction, `filterCounts`, calcule le nombre affiché à côté de chaque case : combien de leçons la liste aurait si cette case était **la seule cochée de son bloc**, le texte et les autres blocs restant comme ils sont. Elle réutilise `matchesFilters` et `matchesText`, les mêmes fonctions que la liste : un compteur ne peut donc pas contredire la liste. La réponse de l'API porte ces nombres dans un nouveau champ `counts` (`LessonCountsSchema`).

Le reste (texte, tri, coupe en pages) est expliqué dans [la partie d'Endrit](../../endrit/lessons-api/README.md).

## 4. Diagrammes

### 4.1 Le chemin d'une vue

```mermaid
sequenceDiagram
    participant B as Navigateur
    participant W as Next.js (page.tsx)
    participant A as NestJS (API)
    B->>W: GET /en/learn/fr/lessons?kind=grammar&page=2 (avec le cookie)
    W->>A: GET /api/courses (requireCourses, cookie recopié)
    A-->>W: mes cours
    Note over W: LessonQuerySchema.parse(searchParams)
    W->>A: GET /api/courses/fr/lessons?kind=grammar&page=2 (cookie recopié)
    Note over A: LessonQueryDto, puis searchLessons et filterCounts
    A-->>W: day, levelTotal, items, total, page, pageSize, counts
    Note over W: LessonPageSchema vérifie la réponse
    W-->>B: HTML complet (cases cochées, lignes, puces, pages)
    Note over B: La page est lisible. Puis React hydrate LiveForm et FoldDetails.
```

### 4.2 Les contrôles de `page.tsx`

```mermaid
flowchart TD
    A["Demande de /learn/xx/lessons"] --> B{"Connecté ?"}
    B -->|"non"| L["Redirection vers /login"]
    B -->|"oui"| C{"xx est une langue qu'on peut apprendre ?"}
    C -->|"non"| N["notFound : page 404"]
    C -->|"oui"| D{"J'étudie cette langue et j'ai un niveau ?"}
    D -->|"non"| O["Redirection vers /onboarding?lang=xx"]
    D -->|"oui"| E["LessonQuerySchema.parse : jamais d'erreur"]
    E --> F["loadLessonPage : appel à l'API"]
    F --> G{"Réponse ?"}
    G -->|"signed-out (401)"| L
    G -->|"unavailable"| X["Erreur lancée : page d'erreur"]
    G -->|"ok"| H{"total vaut 0 ?"}
    H -->|"oui"| I["Message : aucune leçon ne correspond"]
    H -->|"non"| J["Lignes et numéros de page"]
```

### 4.3 Lire un paramètre de l'adresse

```mermaid
flowchart TD
    A["Une valeur de la query string"] --> B{"Quel champ ?"}
    B -->|"q"| C["Espaces retirés, coupé à 100"]
    B -->|"status, kind, topic, theme"| D["Découpé aux virgules, valeurs inconnues jetées, doublons retirés"]
    B -->|"sort, dir, group"| E{"Valeur connue ?"}
    E -->|"oui"| F["Gardée"]
    E -->|"non"| G["Valeur par défaut : position, asc, none"]
    B -->|"page"| H{"Que des chiffres et au moins 1 ?"}
    H -->|"oui"| I["Ce numéro"]
    H -->|"non"| J["1"]
    B -->|"clé inconnue"| K["Ignorée"]
```

### 4.4 Avec ou sans JavaScript

```mermaid
flowchart TD
    A["Je coche Grammar"] --> B{"JavaScript actif ?"}
    B -->|"non"| C["Rien ne se passe encore"]
    C --> D["Je clique Apply (dans noscript)"]
    D --> E["Le navigateur envoie le formulaire GET : rechargement complet"]
    B -->|"oui"| F["onChange du formulaire : apply(0)"]
    F --> G["router.push de la nouvelle adresse, dans une transition"]
    G --> H["La liste se grise, le serveur rend la vue, React la remplace"]
    E --> I["Même adresse, même HTML rendu par page.tsx"]
    H --> I
```

## 5. Un exemple concret pas à pas

Je suis sur `/en/learn/fr/lessons`, JavaScript actif. Je coche **Grammar**.

1. La case change. L'événement remonte au `<form>`. Ce n'est pas le champ de recherche : `apply(0)`.
2. `apply` lit le formulaire. Cases cochées : `kind = ['grammar']`. Les autres champs sont à leur valeur par défaut. Il n'y a pas de champ `page`.
3. `LessonQuerySchema.parse(...)` donne `{ q: '', status: [], kind: ['grammar'], topic: [], theme: [], sort: 'position', dir: 'asc', group: 'none', page: 1 }`.
4. `lessonsHref('fr', query)` donne `/learn/fr/lessons?kind=grammar`. Tous les champs par défaut sont laissés de côté.
5. `router.push(...)` dans une transition. Le routeur (celui de `@/i18n/navigation`, ma partie [i18n](../i18n/README.md)) remet la langue de l'interface devant : l'adresse devient `/en/learn/fr/lessons?kind=grammar`. La liste se grise.
6. Sur le serveur, `page.tsx` tourne à nouveau. `searchParams` vaut `{ kind: 'grammar' }`. Même `query` qu'à l'étape 3.
7. `loadLessonPage('fr', query)` appelle `GET http://api:3001/api/courses/fr/lessons?kind=grammar` avec mon cookie.
8. L'API garde les leçons de grammaire de mon niveau, les trie par position, coupe les 20 premières. Elle répond `items` (20 cartes), `total` (le nombre de leçons de grammaire), `page: 1`, `pageSize: 20`, et `counts`.
9. Le serveur rend : la case Grammar cochée, la puce « Grammar » (un lien vers `/learn/fr/lessons`), « N lessons », les 20 lignes, les numéros de page avec des liens comme `/learn/fr/lessons?kind=grammar&page=2`.
10. Dans le navigateur, React remplace la liste. La transition finit, la liste redevient nette. Les champs ne sont pas remis à zéro : `LiveForm` reconnaît que cette vue vient de lui.

Je clique ensuite **Retour** : l'adresse redevient `/en/learn/fr/lessons`, et `LiveForm` remet la case Grammar à « pas cochée ».

**La même action sans JavaScript** : je coche Grammar, rien ne bouge. Je clique **Apply**. Le navigateur fabrique lui-même l'adresse avec tous les champs du formulaire, dans l'ordre de la page : `?kind=grammar&q=&sort=position&dir=asc&group=none`. Elle est plus longue, mais le schéma la lit exactement comme `?kind=grammar`. La page se recharge en entier, avec le même contenu.

## 6. Les tests

Dans [tests.md](tests.md) : les cinq fichiers de tests, ce que chacun prouve, les tests navigateur à citer, et les commandes.

En bref : la logique d'URL est testée seule ([lib/lesson/list.test.ts](../../../../apps/web/lib/lesson/list.test.ts)), mes ajouts à l'API ont leurs tests dans les fichiers d'Endrit, et la page entière est testée dans un vrai navigateur ([e2e/tests/lessons.spec.ts](../../../../e2e/tests/lessons.spec.ts)), dont trois tests avec JavaScript coupé.

## 7. Les concepts à savoir expliquer

Dans [concepts.md](concepts.md), section 1 : rendu serveur, composant serveur et client, hydratation, état dans l'URL, formulaire `GET`, champs non contrôlés, pagination côté serveur, validation tolérante, recherche sans accents, schéma partagé.

## 8. Questions possibles à la défense

Dans [concepts.md](concepts.md), section 2 : 16 questions sur la page. Et 8 de plus sur `LiveForm` dans [live-form.md](live-form.md), section 11.
