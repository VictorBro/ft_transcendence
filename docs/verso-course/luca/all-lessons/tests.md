# La page « toutes les leçons » : les tests

> Suite de [README.md](README.md). PR : **#196**, **#227**, **#228**.

| Fichier | Ce qu'il prouve |
| --- | --- |
| [lib/lesson-list.test.ts](../../../../apps/web/lib/lesson-list.test.ts) (à moi) | `lessonQueryParams` laisse toutes les valeurs par défaut de côté (même après `sort=foo&page=0`) et écrit les listes avec des virgules. `lessonsHref` donne l'adresse nue sans filtre. `groupKey` lit une leçon pas prête comme `soon`, par statut et par jour. `groupRows` commence un bloc là où la clé change. `previousDay` passe un changement de mois et un 29 février. |
| [schemas/lesson.test.ts](../../../../packages/shared/src/schemas/lesson.test.ts) (Bastian ; mes ajouts) | Mes tests : `LessonCardSchema` « needs ready » ; `rowStatus` ; `soon` accepté dans le filtre statut ; `LessonPageSchema` « needs a count for every value of every block ». Ceux de Bastian et d'Endrit couvrent le reste du schéma : « reads page from digits only », « falls back to the defaults and drops unknown list values », « reads a repeated key like one comma list ». |
| [lesson-search.spec.ts](../../../../apps/api/src/lessons/lesson-search.spec.ts) (Endrit ; mes ajouts) | Mes tests : `soon` et `todo` dans les filtres ; une leçon plus prête lue comme `soon` même avec un résultat, et triée comme jamais commencée ; les groupes avec `soon` en dernier ; « keeps a lesson whose topic or theme is listed » ; les quatre tests de `filterCounts`, dont « gives each box the total of the list it would give ». |
| [lessons.e2e-spec.ts](../../../../apps/api/test/lessons.e2e-spec.ts) (Endrit ; mes ajouts) | Sur la vraie route avec une base : « lists a lesson not ready as soon, never as todo » ; « sends a count for every box, each block adding up to the level » ; « lists both the grammar point and the theme checked (#223) ». |
| [e2e/tests/lessons.spec.ts](../../../../e2e/tests/lessons.spec.ts) (à moi) | Dans un vrai navigateur. Voir le tableau suivant. |

Les tests navigateur les plus utiles à citer :

| Test | Ce qu'il prouve |
| --- | --- |
| « a direct load renders exactly the view in its URL » | L'adresse suffit : cases, listes déroulantes et lignes correspondent à l'URL ouverte directement. |
| « pages of 20 over the whole level, with a working pager » | 20 lignes, « 1 to 20 of N », **Next** mène à `?page=2`. |
| « a hand-edited URL renders the default view » | `?sort=foo&page=0` : pas d'erreur, la vue par défaut. |
| « groups put a header wherever the group changes » | Les titres de groupe suivent l'ordre de l'API. |
| « a box applies as soon as it is checked, and its chip takes it off » | L'application immédiate, et la puce qui enlève le filtre. |
| « Back undoes one change, not all of them » | Chaque changement est une entrée d'historique. |
| « a search applies once the typing stops » | Le délai de la recherche. |
| « a search typed before the page hydrates still applies » | Le test retient les scripts de Next, tape dans le champ, puis les relâche : le texte tapé avant l'hydratation est quand même appliqué. |
| « without JavaScript, the form still filters and the pager still pages » | `javaScriptEnabled: false` : cocher, choisir, **Apply**, puis le lien de la page 2. |
| « without JavaScript, the phone sheet applies its boxes » | Le panneau du téléphone avec `:target` et le bouton d'envoi. |
| « without JavaScript, each box shows its count and a box at 0 is disabled » | Les compteurs et les cases grisées viennent du rendu serveur (#227). |
| « a box checked while Clear filters is on its way starts from the cleared view » | Le bug #226, avec des navigations ralenties exprès (`slowNavigations`). |
| « a search without accents finds a title with them, in every interface language » | La recherche sans accents d'Endrit, vue depuis la page, en `en`, `fr` et `de`. |
| Le groupe « who can open it » | Les quatre contrôles de `page.tsx` : déconnecté, langue pas étudiée, cours sans niveau, langue inconnue (404). |

Les valeurs attendues sont lues dans l'API avec les mêmes paramètres (`readPage`), jamais écrites en dur : ajouter des leçons ne casse pas les tests.

Pas à moi mais sur ma page : Endrit teste aussi la liste dans `e2e/tests/roadmap.spec.ts` (#202), après avoir joué de vraies leçons.

Les commandes :

```sh
pnpm --filter @ft/web test                                              # tests unitaires du web (dont lesson-list.test.ts)
pnpm --filter @ft/shared test                                           # tests du code partagé (dont lesson.test.ts)
pnpm --filter @ft/api exec vitest run src/lessons/lesson-search.spec.ts  # la recherche seule
pnpm --filter @ft/api test:e2e                                          # e2e de l'API (vraie base et vrai Redis)
make playwright                                                         # tests navigateur, pile déjà lancée
make playwright-all                                                     # les mêmes sur Chromium, Firefox et WebKit
```
