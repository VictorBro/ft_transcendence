# `LiveForm` en détail : quand deux navigations se croisent

> Suite de [README.md](README.md), section 3.6. Fichier : [live-form.tsx](<../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/live-form.tsx>).
> Écrit par moi dans **#196**, complété dans **#227** (lire les cases elles-mêmes) et **#228** (`followLink`). Endrit y a ajouté deux lignes de commentaire dans #203, sans changer le code.
> Tests : [e2e/tests/lessons.spec.ts](../../../../e2e/tests/lessons.spec.ts).

## 1. Le problème

La version simple de `LiveForm` tient en trois lignes : « un champ change → je fabrique l'adresse → `router.push` ». Elle suffit tant qu'on attend la fin de chaque chargement avant de toucher autre chose.

Mais le serveur met un moment à rendre chaque vue. Pendant ce temps, l'utilisateur continue : il coche une deuxième case, clique une puce, appuie sur Retour. Et **deux choses différentes changent la même adresse** :

- le formulaire lui-même (une case, une liste, la recherche) ;
- les liens de la page (une puce, **Clear filters**, un numéro de page), et les boutons Retour et Avant du navigateur.

Quand une nouvelle vue arrive, `LiveForm` doit donc répondre à une question : **cette vue, c'est moi qui l'ai demandée, ou elle vient d'ailleurs ?**

- Si c'est la mienne : je ne touche pas aux champs. L'utilisateur est peut-être déjà en train de taper la suite ; remettre les champs à zéro effacerait ce qu'il vient de faire.
- Si elle vient d'ailleurs (Retour, par exemple) : je remets les champs sur ce que le serveur a rendu. Sinon une case resterait cochée à l'écran alors que la liste ne la prend plus en compte.

Tout le fichier sert à répondre correctement à cette question.

### Mots techniques

| Mot | Explication simple |
| --- | --- |
| **`useRef`** | Une boîte où React garde une valeur entre deux rendus. La changer ne redessine rien. Sert de mémoire discrète. |
| **`useEffect`** | Du code que React lance **après** l'affichage, quand une valeur surveillée a changé. |
| **`useSearchParams`** | Donne la query string actuelle. Elle change quand une nouvelle vue est arrivée. |
| **`form.reset()`** | Méthode du navigateur : remet chaque champ à sa valeur de départ (`defaultValue`, `defaultChecked`). |
| **`popstate`** | L'événement que le navigateur envoie quand on fait Retour ou Avant. |
| **« Atterrir » (land)** | Une navigation « atterrit » quand le serveur a répondu et que la nouvelle vue est à l'écran. |
| **`history.state`** | Une petite note que chaque entrée de l'historique peut porter. Next.js y range ce qu'il lui faut pour réafficher la vue. |

## 2. Les cinq mémoires du composant

```tsx
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
```

```tsx
  const sent = useRef<string[]>([]);
```

```tsx
  const linkTarget = useRef<string | null>(null);
```

```tsx
  const shown = useRef(searchParams.toString());
```

| Mémoire | Ce qu'elle garde |
| --- | --- |
| `form` | L'élément `<form>`, pour lire ses champs et le remettre à zéro. |
| `timer` | Le minuteur de la recherche en attente (les 250 ms). `undefined` s'il n'y en a pas. |
| `sent` | Les query strings que le formulaire a envoyées et qui **ne sont pas encore arrivées**, de la plus ancienne à la plus récente. |
| `linkTarget` | La vue vers laquelle un lien de la liste est en train d'aller. |
| `shown` | La query string sur laquelle les champs ont été posés pour la dernière fois. |

Pourquoi des `useRef` et pas des `useState` ? Parce que changer ces valeurs ne doit rien redessiner. Ce sont des notes pour le composant, pas des choses à afficher.

## 3. `apply` : envoyer la vue

```tsx
  const apply = (delay: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = undefined;
      if (form.current === null) return;
      const data = new FormData(form.current);
      // ...
      const checked = (name: string) =>
        Array.from(
          form.current?.querySelectorAll<HTMLInputElement>(
            `input[type="checkbox"][name="${name}"]:checked`,
          ) ?? [],
          (box) => box.value,
        );
      const query = LessonQuerySchema.parse({
        q: data.get('q'),
        status: checked('status'),
        kind: checked('kind'),
        topic: checked('topic'),
        theme: checked('theme'),
        sort: data.get('sort'),
        dir: data.get('dir'),
        group: data.get('group'),
      });
      const href = lessonsHref(lang, query);
      const sending = href.split('?')[1] ?? '';
      // ...
      sent.current =
        sending === shown.current
          ? []
          : [...sent.current.filter((query) => query !== sending), sending];
      // The hash keeps the phone's filter sheet open (#filters) while the list updates.
      startTransition(() => router.push(`${href}${window.location.hash}`, { scroll: false }));
    }, delay);
  };
```

Étape par étape :

1. `clearTimeout` puis `setTimeout` : c'est le **debounce**. Chaque nouvel appel annule le minuteur précédent. Tant que je tape, rien ne part. 250 ms après la dernière touche, le code s'exécute. Pour une case, `delay` vaut 0 : il part tout de suite.
2. **Lire les champs.** Le texte et les listes déroulantes viennent de `FormData`. Les cases, elles, sont lues **directement dans la page** (`querySelectorAll(...:checked)`). C'est la correction de #227 : `FormData` saute les champs désactivés. Or une vue plus ancienne qui arrive peut griser une case que je viens de cocher (son compteur y vaut 0). Avec `FormData`, cette case restait cochée à l'écran mais disparaissait de l'adresse.
3. **Valider** avec `LessonQuerySchema` : le même schéma que le serveur. Pas de champ `page` ici, donc page 1.
4. **Fabriquer l'adresse** avec `lessonsHref`, comme tous les liens de la page.
5. **Noter l'envoi dans `sent`.** Si l'adresse est celle déjà affichée, elle « n'arrivera » jamais (rien ne change) : je vide `sent`. Sinon je l'ajoute à la fin.
6. **Naviguer.** Je recolle le `#filters` éventuel, pour que le panneau du téléphone reste ouvert pendant que la liste se met à jour.

## 4. Une vue arrive : la mienne, ou pas ?

```tsx
  useEffect(() => {
    const now = searchParams.toString();
    if (now === shown.current) return;
    shown.current = now;
    // ...
    const toTop = () => form.current?.closest('[data-scroll-pane]')?.scrollTo({ top: 0 });
    const own = sent.current.indexOf(now);
    if (own !== -1) {
      sent.current = sent.current.slice(own + 1);
      const link = linkTarget.current;
      if (now === link) toTop();
      // Landed, or older than what landed and dropped with it: it never lands now.
      if (link !== null && !sent.current.includes(link)) linkTarget.current = null;
      return;
    }
    putBack();
    toTop();
  }, [searchParams, putBack]);
```

Cet effet tourne chaque fois que la query string change, donc chaque fois qu'une vue arrive.

```mermaid
flowchart TD
    A["La query string a changé"] --> B{"Égale à shown ?"}
    B -->|"oui"| Z["Rien à faire"]
    B -->|"non"| C["shown prend la nouvelle valeur"]
    C --> D{"Elle est dans sent ?"}
    D -->|"oui : c'est la mienne"| E["Je la retire de sent, avec toutes les plus anciennes"]
    E --> F{"C'était la cible d'un lien ?"}
    F -->|"oui"| G["Remonter en haut de la liste"]
    F -->|"non"| H["Ne pas toucher aux champs, ne pas bouger"]
    D -->|"non : elle vient d'ailleurs"| I["putBack : remettre les champs sur la vue rendue"]
    I --> G
```

Deux détails qui comptent :

- **« Avec toutes les plus anciennes »** (`slice(own + 1)`). Quand une navigation plus récente part, Next.js abandonne celle qui était en route. Donc si la n° 3 arrive, la n° 1 et la n° 2 n'arriveront plus jamais. Si je les laissais dans `sent`, un clic plus tard sur une puce menant à l'une d'elles serait pris pour « la mienne », et sa case resterait cochée.
- **Remonter en haut** (`toTop`). Sur grand écran, la page défile dans un cadre (`data-scroll-pane`, posé dans `page.tsx`), pas dans la fenêtre. Une navigation qui ne change que la query string laisse ce cadre où il était : **Next** en bas de la page 1 ouvrait la page 2 par la fin. Je remonte donc pour un lien ou pour Retour. **Pas** pour un changement du formulaire : la case sous la souris bougerait.

## 5. `putBack` : remettre les champs sur la vue

```tsx
  const putBack = useCallback(() => {
    sent.current = [];
    linkTarget.current = null;
    // ...
    clearTimeout(timer.current);
    timer.current = undefined;
    // React leaves a select's default where it was mounted, so reset would
    // put it back there: move the default to the shown value first.
    const query = LessonQuerySchema.parse(Object.fromEntries(new URLSearchParams(shown.current)));
    for (const name of ['sort', 'dir', 'group'] as const) {
      const select = form.current?.elements.namedItem(name);
      if (!(select instanceof HTMLSelectElement)) continue;
      for (const option of select.options) option.defaultSelected = option.value === query[name];
    }
    form.current?.reset();
  }, []);
```

- J'oublie tout ce qui a été envoyé (`sent`, `linkTarget`) : plus rien de tout ça n'arrivera.
- J'annule une recherche en attente. Sinon, 250 ms plus tard, elle lirait le formulaire remis à zéro (qui n'a pas de page) et renverrait l'utilisateur à la page 1.
- `form.reset()` remet chaque champ à sa valeur de départ. Le serveur vient de rendre ces valeurs de départ depuis la nouvelle adresse : les champs retombent donc sur la bonne vue.
- Le cas des listes déroulantes : React laisse la valeur de départ d'un `<select>` là où elle était au premier affichage. Je la déplace donc à la main avant le `reset`. Avant, chaque `<select>` avait une `key` égale à sa valeur : React le remplaçait par un neuf, ce qui faisait perdre le focus au clavier. J'ai retiré la `key` et fait ce déplacement à la place.

## 6. Retour et Avant

```tsx
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      // A hash the browser moves alone comes with no state, and Next ignores
      // it: the view stays, and so does what the form sent.
      if (event.state !== null) putBack();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [putBack]);
```

Retour peut tomber sur la vue **déjà affichée** : par exemple, je coche une case, et j'appuie sur Retour avant que la vue arrive. La query string ne change pas, donc l'effet de la section 4 ne se lance pas. Cet écouteur couvre ce cas : à chaque Retour ou Avant, `putBack`.

## 7. Tapé avant l'hydratation

```tsx
  useEffect(() => {
    const fields = Array.from(form.current?.elements ?? []);
    const changed = fields.some((field) =>
      field instanceof HTMLInputElement
        ? field.value !== field.defaultValue || field.checked !== field.defaultChecked
        : field instanceof HTMLSelectElement &&
          Array.from(field.options).some((option) => option.selected !== option.defaultSelected),
    );
    if (changed) apply(SEARCH_DELAY_MS);
    // Once, on mount: later changes go through onChange.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
```

Le HTML arrive avant le JavaScript. Un utilisateur rapide (ou une connexion lente) peut taper dans la recherche **avant** que React soit branché. À ce moment, il n'y a pas encore de `onChange` : personne n'entend.

Cet effet tourne une seule fois, au branchement. Il compare chaque champ à sa valeur de départ. Si quelque chose a déjà changé, il l'applique.

C'est aussi pour ça que `shown` est initialisé avec la query string du premier rendu : au premier passage, l'effet de la section 4 ne remet rien à zéro, sinon il effacerait ce qui vient d'être tapé.

## 8. `followLink` : un clic sur un lien de la liste (#228)

Le bug (#226) : j'ouvre `?topic=pronouns`. Je clique **Clear filters**, puis je coche **Grammar** avant que la vue vidée arrive. L'adresse finissait sur `?kind=grammar&topic=pronouns` : Clear filters était perdu.

La cause : jusqu'à l'arrivée de la vue du lien, les champs montraient encore l'ancienne vue. `apply` lisait ces champs et renvoyait donc les anciens filtres, plus Grammar.

La correction : au clic sur un lien de la liste, je pose **tout de suite** les champs sur la vue du lien.

```tsx
    const query = LessonQuerySchema.parse(Object.fromEntries(url.searchParams));
    for (const field of Array.from(form.current.elements)) {
      if (field instanceof HTMLInputElement && field.type === 'checkbox') {
        const list: unknown = query[field.name as keyof typeof query];
        if (Array.isArray(list)) field.checked = list.includes(field.value);
      } else if (field instanceof HTMLInputElement && field.name === 'q') {
        field.value = query.q;
      } else if (
        field instanceof HTMLSelectElement &&
        (field.name === 'sort' || field.name === 'dir' || field.name === 'group')
      ) {
        field.value = query[field.name];
      }
    }
```

Puis je range la query du lien dans `sent` et dans `linkTarget`. Quand elle arrivera, l'effet de la section 4 la reconnaîtra comme « la mienne » : il ne remettra pas les champs à zéro (ils sont déjà bons, avec ce qui a changé depuis), et il remontera en haut puisque c'est la cible d'un lien.

`followLink` ne fait **pas** la navigation : c'est toujours le `Link` de Next.js qui s'en charge. Et il ne fait rien dans deux cas : un clic qui ouvre un nouvel onglet (Ctrl, Cmd, Maj, Alt ou un autre bouton de la souris), et un lien qui sort de la liste (une leçon), reconnu parce que son chemin est différent.

## 9. Le panneau des filtres sur téléphone

Sans JavaScript, le panneau s'ouvre et se ferme tout seul : **Filters** est un lien vers `#filters`, **Close** un lien vers `#`, et le CSS `:target` fait le reste.

Avec JavaScript, un souci apparaît : quand le navigateur change le `#` tout seul, il crée une entrée d'historique **sans** `history.state`. Next.js ne sait pas quoi faire d'un Retour vers une telle entrée : l'adresse changeait, mais la liste restait la même.

```tsx
const moveHash = (hash: string) => {
  const state: unknown = window.history.state;
  // Only the fragment moves, on the same page: no navigation for the router to do.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.href = `#${hash}`;
  window.history.replaceState(state, '', window.location.href);
};
```

Je déplace donc le `#` moi-même, puis je recopie dans la nouvelle entrée la note (`state`) de l'entrée que je quitte. La query string est la même des deux côtés, donc cette note décrit la bonne vue. Il faut vraiment changer `location.href` : `:target` ne réagit pas à `pushState`. (Les deux lignes de commentaire au milieu sont celles d'Endrit, #203.)

```tsx
  const moveSheet = (hash: string) => {
    moveHash(hash);
    if (pending || timer.current !== undefined) apply(0);
  };
```

Un changement encore en route porte le `#` qu'il avait au moment de l'envoi. S'il arrive après que j'ai fermé le panneau, il le rouvrirait. Donc si quelque chose est en route (`pending`) ou en attente (`timer`), je renvoie le formulaire avec le nouveau `#`, et Next.js abandonne l'ancien envoi.

Les trois gestionnaires du `<form>` aiguillent tout ça :

| Événement | Ce qui se passe |
| --- | --- |
| `onChange` | `apply`, avec 250 ms pour la recherche et 0 pour le reste. |
| `onClick` sur un lien `#...` (Filters, Close) | `preventDefault`, puis `moveSheet`. |
| `onClick` sur un autre lien | `followLink`. |
| `onSubmit` par le bouton **Show the lessons** (`data-close-sheet`) | Tout est déjà appliqué : `moveSheet('')` ferme juste le panneau. |
| Tout autre `onSubmit` | `apply(0)`. Dans les deux cas, `preventDefault` d'abord : le navigateur ne recharge pas la page. |

## 10. Les bugs que ce code corrige, et leur test

Chaque ligne est un commit de #196 (ou une PR suivante), avec le test navigateur qui le couvre.

| Le bug | La correction | Le test |
| --- | --- | --- |
| Une puce qui ramenait à une vue déjà envoyée ne décochait pas sa case. | Une query ne reste dans `sent` que jusqu'à son arrivée. | « a chip back to a view the form sent earlier still unticks its box » |
| Une liste déroulante perdait le focus à chaque changement. | Plus de `key` sur le `<select>` ; `putBack` déplace sa valeur de départ. | « a select keeps the focus when it changes the list » |
| Retour enlevait tous les filtres d'un coup. | `router.push` au lieu de remplacer l'adresse. | « Back undoes one change, not all of them » |
| Un lien pris pendant qu'une recherche attendait renvoyait à la page 1. | `putBack` annule la recherche en attente. | « a link taken while a search waits keeps the view it opened » |
| **Next** ouvrait la page suivante par le bas. | `toTop` pour les navigations qui ne viennent pas du formulaire. | « Next at the bottom of a page opens the next one at its top » |
| Un texte tapé avant l'hydratation était effacé. | L'effet de montage, et `shown` initialisé au premier rendu. | « a search typed before the page hydrates still applies » |
| Sur téléphone, Retour vers le panneau changeait l'adresse sans changer la vue. | `moveHash`. | « on a phone, Back onto the open sheet shows its view » |
| Une navigation abandonnée par Next restait dans `sent`. | Une arrivée emporte les plus anciennes ; `popstate` appelle `putBack`. | « a chip back to a view the form sent but never showed still unticks its box », « Back while a change is on its way puts the boxes back on the view » |
| Le panneau se rouvrait après un changement arrivé en retard. | `moveSheet` renvoie le formulaire avec le nouveau `#`. | « on a phone, Show the lessons while a change is on its way closes the sheet » |
| Une case grisée par une vue plus ancienne n'était plus envoyée (#227). | `apply` lit les cases dans la page, pas dans `FormData`. | « a checked box an older view disabled is still sent with the next change » |
| Un changement de filtre annulait un lien en route (#226, PR #228). | `followLink`. | « a box checked while Clear filters is on its way starts from the cleared view », « a box checked while a chip is on its way starts from the chip’s view » |

Pour provoquer ces croisements à coup sûr, les tests ralentissent exprès les réponses du serveur avec l'utilitaire `slowNavigations` (400 à 1 500 ms selon le test).

## 11. Questions possibles à la défense

**Q : Pourquoi ce composant est-il si long pour « envoyer un formulaire quand il change » ?**
R : L'envoi lui-même fait quelques lignes. Le reste gère le temps de réponse du serveur : pendant qu'une vue se charge, l'utilisateur peut cocher autre chose, cliquer un lien ou faire Retour. Il faut alors savoir si la vue qui arrive est celle que le formulaire a demandée (ne pas toucher aux champs) ou une autre (les remettre à jour).

**Q : Comment sais-tu qu'une vue qui arrive vient du formulaire ?**
R : Je garde dans `sent` la liste des query strings envoyées et pas encore arrivées. Quand la query string de la page change, je regarde si elle est dans cette liste. Si oui, c'est la mienne. Sinon, elle vient d'un lien ou de Retour, et j'appelle `putBack`.

**Q : Pourquoi des `useRef` et pas des `useState` ?**
R : Ces valeurs sont des notes internes. Les changer ne doit pas redessiner le composant. `useState` provoquerait un rendu à chaque fois, pour rien.

**Q : Comment marche le délai de la recherche ?**
R : `apply` annule le minuteur précédent (`clearTimeout`) et en lance un nouveau (`setTimeout`). Tant que je tape, le minuteur est sans cesse relancé. Il n'arrive au bout que 250 ms après la dernière touche.

**Q : Que se passe-t-il si je tape dans la recherche avant que JavaScript soit chargé ?**
R : Le texte reste dans le champ (c'est le navigateur qui le garde). Quand React se branche, un effet compare chaque champ à sa valeur de départ, voit la différence et applique la recherche. Un test retient les scripts exprès pour le vérifier.

**Q : Pourquoi lire les cases avec `querySelectorAll` plutôt qu'avec `FormData` ?**
R : `FormData` ignore un champ désactivé. Depuis #227, une case à 0 est désactivée. Une vue en retard pouvait donc désactiver une case que je venais de cocher, et elle n'était plus envoyée. En lisant les cases directement, elle part toujours.

**Q : Est-ce que tout ça est nécessaire sans JavaScript ?**
R : Non. Sans JavaScript, ce code ne tourne pas du tout. Chaque action recharge la page en entier, donc il n'y a jamais deux navigations qui se croisent.

**Q : Ce composant a-t-il une limite ? (question piège)**
R : Oui : il est lié à cette page. Il connaît le nom des champs (`q`, `status`, `kind`, `topic`, `theme`, `sort`, `dir`, `group`) et l'identifiant `#filters`. Ce n'est pas un composant réutilisable tel quel. Et sa logique dépend de la façon dont Next.js abandonne une navigation quand une autre part : c'est pour ça qu'elle est couverte par autant de tests navigateur.
