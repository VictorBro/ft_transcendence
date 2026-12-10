# La page « toutes les leçons » : concepts et questions

> Suite de [README.md](README.md). Le détail de `LiveForm` et ses propres questions sont dans [live-form.md](live-form.md).

## 1. Les concepts à savoir expliquer

**Rendu côté serveur (SSR).** Le serveur fabrique le HTML de la page avec les données dedans. Le navigateur affiche tout de suite la liste. Preuve à montrer : `view-source:` sur la page, on y trouve le titre d'une leçon.

**Composant serveur et composant client.** Par défaut, dans le dossier `app/` de Next.js, un composant est « serveur » : il peut être `async`, appeler l'API, et son code ne part pas dans le navigateur. `'use client'` en haut d'un fichier en fait un composant client : il peut utiliser `useState`, `useEffect`, `onChange`. Ici : `page.tsx` et `lesson-list.tsx` sont serveur ; `live-form.tsx` et `fold-details.tsx` sont client.

**Hydratation.** Un composant client est rendu deux fois : une fois sur le serveur (pour le HTML), puis dans le navigateur, où React s'attache au HTML existant. Entre les deux, la page se voit mais ne réagit pas. D'où mon cas « tapé avant l'hydratation » : au montage, `LiveForm` regarde si un champ a déjà changé, et l'applique.

**L'état dans l'URL.** Une seule source de vérité : l'adresse. Le serveur la lit pour rendre, le formulaire la lit pour se remplir, les liens l'écrivent. Avec un `useState`, la vue disparaîtrait au rechargement, ne se partagerait pas, et le serveur ne pourrait pas la rendre.

**Formulaire `GET` et amélioration progressive.** `GET` met les champs dans l'adresse (contrairement à `POST`, qui les met dans le corps). C'est le bon choix pour une recherche : on ne modifie rien sur le serveur, on demande juste une vue. La base marche seule ; JavaScript n'enlève que le clic sur **Apply**.

**Champs non contrôlés.** J'utilise `defaultChecked` et `defaultValue`, pas `checked` et `value`. Le navigateur garde lui-même la valeur des champs ; React donne seulement la valeur de départ. C'est ce qui permet au formulaire de marcher sans JavaScript.

**Pagination côté serveur.** L'API renvoie une page et le total. Le navigateur n'a jamais toute la liste. La taille est fixe : `LESSONS_PAGE_SIZE = 20`.

**Validation tolérante.** Pour une recherche, un mauvais paramètre n'est pas une faute grave : on retombe sur la valeur par défaut au lieu de répondre 400. Un vieux lien ou un lien abîmé ouvre quand même une page qui marche.

**Recherche sans accents** (d'Endrit et Bastian, pas de moi). `foldText` met le texte en minuscules et retire les accents des deux côtés (« etre » trouve « être »). En allemand, « ae », « oe », « ue » trouvent aussi « ä », « ö », « ü ». Détail dans [la partie d'Endrit](../../endrit/lessons-api/README.md).

**Schéma partagé.** `packages/shared` est importé par le web et par l'API. Les deux lisent l'adresse avec le même `LessonQuerySchema` : ils ne peuvent pas être en désaccord.

## 2. Questions possibles à la défense

**Q : Pourquoi mettre la recherche et les filtres dans l'URL, et pas dans un état React ?**
R : Pour quatre raisons. Le lien se partage et se met en favori. Le bouton Retour annule un changement. Le serveur peut rendre la bonne vue du premier coup, puisqu'il lit l'adresse. Et la page marche sans JavaScript, puisqu'un formulaire `GET` écrit justement dans l'adresse.

**Q : La page marche-t-elle avec JavaScript coupé ?**
R : Oui. Un bouton **Apply** apparaît (il est dans un `<noscript>`). Je coche, je clique Apply, le navigateur charge la nouvelle adresse. Les puces, **Clear filters** et les numéros de page sont de vrais liens. Les plis sont des `<details>`. Sur téléphone, le panneau s'ouvre avec `:target`. Ce qu'on perd : l'application immédiate et l'effet grisé pendant le chargement.

**Q : Qu'est-ce que `live-form.tsx` ajoute exactement ?**
R : Il écoute `onChange` sur le formulaire. Une case ou une liste : il navigue tout de suite. La recherche : il attend 250 ms (`SEARCH_DELAY_MS`). Il utilise `router.push` dans une transition, donc chaque changement entre dans l'historique et la liste se grise pendant le chargement.

**Q : Pourquoi `router.push` et pas `router.replace` ?**
R : Avec `replace`, toute la visite ne faisait qu'une entrée d'historique : Retour enlevait tous les filtres d'un coup. Avec `push`, Retour annule un seul changement, comme après un clic sur Apply sans JavaScript.

**Q : Que se passe-t-il avec `?page=abc` ou `?sort=foo` ?**
R : Rien de grave. `LessonQuerySchema` a un `.catch` sur chaque champ : `page` devient 1, `sort` devient `position`. Une valeur inconnue dans une liste est jetée. Jamais d'erreur 400. Et `?page=99` donne la dernière page : c'est l'API qui ramène le numéro, et j'utilise le numéro qu'elle renvoie (`page.page`).

**Q : Où se fait la pagination, et quelle est la taille d'une page ?**
R : Sur le serveur, dans `searchLessons` (d'Endrit). 20 leçons, la constante `LESSONS_PAGE_SIZE` du code partagé. L'API renvoie `items`, `total`, `page`, `pageSize`. Mon `LessonPager` calcule le nombre de pages avec `Math.ceil(total / pageSize)`.

**Q : Comment la page appelle-t-elle l'API alors que c'est le serveur qui rend ?**
R : Le serveur Next appelle NestJS lui-même, par le réseau interne (`http://api:3001`). `apiGet` recopie le cookie du navigateur dans son appel, sinon l'API répondrait 401. Il vérifie ensuite la réponse avec `LessonPageSchema`.

**Q : Quelle différence entre composant serveur et composant client ici ?**
R : `page.tsx` et `lesson-list.tsx` tournent seulement sur le serveur : ils attendent l'API et produisent du HTML. `live-form.tsx` et `fold-details.tsx` ont `'use client'` : leur code va aussi dans le navigateur, parce qu'ils réagissent aux actions. `LiveForm` reçoit la liste en `children`, déjà rendue par le serveur.

**Q : À quoi sert `fold-details.tsx` ?**
R : À garder un pli ouvert pendant qu'on s'en sert. Le serveur ouvre le pli s'il contient une case cochée. Sans ce composant, décocher la dernière case refermait le pli sous la souris. Le composant garde l'état ouvert ou fermé dans le navigateur et ne suit le serveur que pour **ouvrir**.

**Q : Pourquoi `force-dynamic` ?**
R : La page dépend de la personne connectée et de ses résultats. Elle ne doit jamais être mise en cache ni partagée entre deux utilisateurs.

**Q : La recherche, c'est toi qui l'as écrite ? (question piège)**
R : Non. La route `GET /api/courses/:lang/lessons` et `searchLessons` (texte sans accents, filtres, tri, groupes, pages) sont d'Endrit, dans #128. Moi, j'ai écrit la page. Dans son code, j'ai ajouté le statut `soon` pour les leçons pas encore écrites (#196), puis le OU entre Topics et Themes et les compteurs `filterCounts` (#227).

**Q : Pourquoi une case est-elle parfois grisée ?**
R : Parce que la cocher donnerait 0 leçon. L'API envoie un compteur par case ; à 0, la case est `disabled`. Exception : une case déjà cochée reste active, pour pouvoir la décocher. C'est fait dans le rendu serveur, donc ça marche sans JavaScript.

**Q : Pourquoi Topics et Themes sont-ils reliés par un OU, alors que les autres filtres sont reliés par un ET ?**
R : Une leçon a soit un topic (grammaire), soit un thème (les autres types), jamais les deux. Avec un ET, « Pronouns » + « Travel » ne pouvait jamais rien donner. C'était le bug #223, corrigé dans #227.

**Q : Quelles sont les limites de ta page ? (question piège)**
R : La taille de page est fixe, on ne peut pas la choisir. La page ne montre qu'un niveau à la fois. Le sélecteur de pages affiche un lien par page, sans raccourci. La recherche se fait en mémoire dans l'API, pas en SQL : c'est le choix d'Endrit, correct pour un niveau, pas pour un très gros catalogue. Et sans JavaScript, il faut cliquer Apply.

**Q : Pourquoi un délai de 250 ms sur la recherche et pas sur les cases ?**
R : Taper un mot, c'est plusieurs événements de suite : sans délai, chaque lettre lancerait un rendu serveur. Une case, c'est un seul geste : attendre ne servirait à rien.

**Q : Que voit l'utilisateur pendant que la nouvelle vue se charge ?**
R : L'ancienne liste, à moitié transparente. `useTransition` donne `pending`, que je pose en attribut `data-pending` sur le formulaire ; le CSS fait le reste. Les champs restent utilisables.
