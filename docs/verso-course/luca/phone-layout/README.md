# La mise en page pour téléphone, et le test qui la garde

> PR concernée : **#75** (issue #68), squash `78cf1a1`, dont le sujet porte deux numéros « (#68) (#75) ». Les 4 commits d'origine sont à moi (`lumattei`), 22 fichiers.
> **Créés par moi** : [e2e/support/layout.ts](../../../../e2e/support/layout.ts) et [e2e/tests/layout.spec.ts](../../../../e2e/tests/layout.spec.ts). C'est la partie qui dure.
> **Corrigés par moi, pas créés par moi** : le cadre [shell.tsx](../../../../apps/web/components/shell/shell.tsx), l'en-tête et plusieurs pages de `apps/web`. L'en-tête a été refait depuis par Endrit (#220, [son dossier](../../endrit/header-menu/README.md)). Voir [section 7](#7-ce-qui-reste-de-mon-code).
> **Pas à moi** : les listes de pages de [routes.ts](../../../../e2e/support/routes.ts) et les comptes de test de [session.ts](../../../../e2e/support/session.ts) (Victor), `expectPinned` (Victor), l'attente du viewport et [layout-gate.spec.ts](../../../../e2e/tests/layout-gate.spec.ts) (Bastian).
> Sujet : exigence technique obligatoire (chapitre III.3). Modules liés : [2 navigateurs en plus](../../../modules/browsers.md) (mon test tourne sur les trois moteurs) et [Framework](../../../modules/framework.md) (ce sont des pages Next.js).

## 1. À quoi ça sert

**Ce que dit le sujet.** Chapitre III.3 du PDF, « Technical requirements », partie obligatoire : « A frontend that is clear, responsive, and accessible across all devices. » Notre résumé [summary.md](../../../subject/summary.md) le note : « Frontend clear, responsive, accessible across devices. »

**Le problème.** Avant ma PR, trois écrans étaient inutilisables sur téléphone : `/dashboard`, `/chat` et `/learn/[lang]`. Ils posaient une colonne de largeur fixe (460 px sur deux d'entre eux) à côté d'une colonne souple. Un téléphone fait environ 360 px de large : ça ne tenait pas. Le navigateur élargissait sa zone d'affichage et dézoomait toute la page.

Personne ne l'avait vu, car tous les tests tournaient à une largeur d'ordinateur. Un débordement est **silencieux** : la page s'affiche, aucune erreur, et un test qui clique sur un bouton réussit quand même.

**Ma solution, en deux moitiés :**

1. **Les corrections.** Sous 1024 px, les colonnes s'empilent. La page peut grandir et défiler. L'en-tête passe à la ligne au lieu de déborder.
2. **Le test** (la « barrière »). Il ouvre chaque page dans un écran de 360 px de large et **mesure** si quelque chose dépasse. Si oui, la PR ne passe pas. Il protège aussi les pages écrites après, y compris celles des autres.

### Mots techniques

| Mot | Explication simple |
|---|---|
| **Responsive** | Une page qui s'adapte à la largeur de l'écran. Le même HTML change de disposition grâce au CSS ; pas de site « mobile » à part. |
| **Viewport** | La zone où le navigateur dessine la page. Sur un téléphone, c'est l'écran. |
| **Balise `meta viewport`** | Une ligne du HTML qui dit au téléphone « dessine à ta vraie largeur » (`width=device-width`). Sans elle, il dessine comme un ordinateur puis rétrécit tout. |
| **Débordement** (overflow) | Un contenu plus large que sa boîte. Il faut défiler sur le côté pour le voir. |
| **Point de rupture** (breakpoint) | Une largeur d'écran où le style change. Tailwind : `sm` = 640 px, `md` = 768 px, `lg` = 1024 px. |
| **Tailwind**, **flex** | Tailwind : notre solution de style, des petites classes dans le HTML. `flex` : une boîte qui range ses enfants en ligne (`flex-row`) ou en colonne (`flex-col`). |
| **`clientWidth` / `scrollWidth`** | Deux mesures d'un élément : la largeur de la boîte, et la largeur du contenu (même la partie qui dépasse). |
| **Playwright** | L'outil qui pilote un vrai navigateur dans nos tests. |

## 2. Les fichiers

| Fichier | Rôle | Auteur |
|---|---|---|
| [e2e/support/layout.ts](../../../../e2e/support/layout.ts) | `expectFitsTheScreen` : la mesure. | moi (#75). Victor a ajouté `expectPinned` (son commit dans #104, la PR d'Anaïs). Bastian a ajouté l'attente du viewport (#192). |
| [e2e/tests/layout.spec.ts](../../../../e2e/tests/layout.spec.ts) | Le test : ouvre chaque page à 360 px et appelle la mesure. | moi (#75). Victor l'a branché sur le compte partagé `onboarded` (ses commits dans #69, la PR d'Endrit) et a ajouté le test de l'examen de placement (son commit dans #104). |
| [e2e/support/routes.ts](../../../../e2e/support/routes.ts) | Les listes de pages que les tests parcourent. | Victor. J'y avais ajouté `/en/onboarding` ; Victor a réécrit la liste dans #99. |
| [e2e/support/session.ts](../../../../e2e/support/session.ts) | Les comptes de test (`onboarded`), `placeCourse`. | Victor. |
| [e2e/tests/layout-gate.spec.ts](../../../../e2e/tests/layout-gate.spec.ts) | Teste ma mesure elle-même. | Bastian (#192). |
| [shell.tsx](../../../../apps/web/components/shell/shell.tsx), [header-nav.tsx](../../../../apps/web/components/shell/header-nav.tsx), `dashboard-nav.tsx`, `session-nav.tsx`, `log-out-button.tsx` | Le cadre de toutes les pages et la droite de l'en-tête. | Victor. Corrigés par moi (#75). Refaits par Endrit (#220). |
| Les pages de `apps/web/app/[locale]/` (liste en section 7) | Les pages corrigées. | Plusieurs personnes ; mes corrections sont dans #75. |

Aussi à moi, hors sujet de cette partie : #225 (le lien du logo) a retouché `shell.tsx` et `header-nav.tsx`, seulement des commentaires dans ces deux fichiers.

```mermaid
flowchart LR
  SPEC["layout.spec.ts (le test)"]
  LAYOUT["layout.ts (expectFitsTheScreen)"]
  ROUTES["routes.ts (listes de pages, Victor)"]
  SESSION["session.ts (compte onboarded, Victor)"]
  GATE["layout-gate.spec.ts (Bastian)"]
  OTHERS["friends, messages, lesson .spec.ts (les autres)"]
  PAGES["les pages de apps/web"]
  SHELL["shell.tsx (cadre)"]

  SPEC --> LAYOUT
  SPEC --> ROUTES
  SPEC --> SESSION
  GATE --> LAYOUT
  OTHERS --> LAYOUT
  LAYOUT -->|"mesure"| PAGES
  PAGES --> SHELL
```

## 3. Le code, morceau par morceau

### 3.1 Le test : un téléphone de 360 px (`layout.spec.ts`)

```ts
const { defaultBrowserType: _browser, ...phone } = devices['Pixel 5'];

test.use({ ...phone, viewport: { width: 360, height: 800 } });
```

`devices['Pixel 5']` est une fiche de Playwright qui décrit un téléphone (écran tactile, navigateur mobile). Je la reprends, mais je remplace sa largeur (393 px) par **360 px**. Pourquoi 360 ? C'est la largeur Android la plus courante, et c'est plus étroit que l'iPhone SE (375 px). Si ça tient à 360, ça tient sur plus large. Je retire `defaultBrowserType` : c'est une option de worker, et la garder mettrait ce fichier dans des workers à part, pour rien.

```ts
for (const { path, name } of AUTHENTICATED_FOOTER_ROUTES) {
  // ...
  test(`the ${name} page fits when signed in`, async ({ onboarded }) => {
    await placeCourse(onboarded, SECOND_COURSE);
    await onboarded.goto(path);
    await expectFitsTheScreen(onboarded, path);
  });
}
```

Le choix important : le test **parcourt une liste** au lieu de nommer les trois écrans cassés. Cette boucle crée un test par page connectée (11 aujourd'hui). Une boucle jumelle, juste au-dessus, fait pareil pour les 6 pages publiques de `PUBLIC_FOOTER_ROUTES`, avec une page anonyme. Une page ajoutée à la liste est mesurée sans toucher à mon fichier.

`onboarded` est une page déjà connectée, fournie par `session.ts` (Victor). Ce compte a un cours et le nom le plus long permis : 32 caractères sans espace, le pire cas pour une mise en page. `placeCourse(onboarded, SECOND_COURSE)` (ajouté par Victor) lui donne un deuxième cours, pour mesurer l'en-tête le plus chargé.

### 3.2 La mesure : `expectFitsTheScreen` (`layout.ts`)

Elle lit les mesures **dans la page**, puis fait trois vérifications :

```ts
const { layoutViewport, documentWidth, panes } = await page.evaluate(() => {
  const root = document.documentElement;
  // ...
  return { layoutViewport: root.clientWidth, documentWidth: root.scrollWidth, panes };
});
```

`page.evaluate` exécute du code dans le navigateur et renvoie le résultat. `root` est la balise `<html>`, donc toute la page.

**Vérification 1 : la page est dessinée à la largeur du téléphone.** `expect(layoutViewport, ...).toBe(screen)`, où `screen` vaut 360. Si ça échoue, c'est que la balise `meta viewport` a disparu. Elle vient de l'export `viewport` de [app/[locale]/layout.tsx](<../../../../apps/web/app/[locale]/layout.tsx>) (`width: 'device-width'`).

**Vérification 2 : pas de défilement horizontal.** C'est le cœur du test.

```ts
expect(
  documentWidth,
  `${route} occupies ${documentWidth}px inside a ${layoutViewport}px viewport, so it scrolls sideways`,
).toBeLessThanOrEqual(layoutViewport);
```

Le contenu (`scrollWidth`) ne doit pas être plus large que la boîte (`clientWidth`). Le message d'erreur donne la page et les deux nombres.

**Vérification 3 : rien d'enfermé dans un panneau.**

```ts
.filter((element) => {
  const { overflowX } = getComputedStyle(element);
  return (
    (overflowX === 'auto' || overflowX === 'scroll') &&
    element.scrollWidth > element.clientWidth + 1
  );
})
```

Celle-ci vient de la relecture de ma PR (mon 4e commit). Le piège : un panneau qui défile en hauteur (`overflow-y-auto`) défile aussi en largeur, c'est une règle de CSS. Un contenu trop large reste alors **enfermé dans le panneau**. La page garde 360 px, donc la vérification 2 ne voit rien. Et si la barre de défilement est cachée, ce contenu est inaccessible.

Je passe donc sur **tous** les éléments (`body *`), je garde ceux qui peuvent défiler en largeur, et je fais la même comparaison. Le `+ 1` laisse un pixel pour les arrondis. La liste doit être vide. `overflow: hidden` est ignoré exprès : c'est ainsi que `truncate` coupe un nom trop long, et c'est voulu.

**Pas à moi dans ce fichier :** les lignes du début qui attendent la balise `meta viewport` (`expect.poll`) sont de Bastian : sur WebKit, la mesure pouvait arriver trop tôt. `expectPinned`, en bas, est de Victor : sur ordinateur, la page entière ne doit pas défiler en hauteur.

### 3.3 Trois corrections typiques de #75

**a) Empiler les colonnes sous `lg`** ([learn/[lang]/page.tsx](<../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/page.tsx>)) :

```diff
-    <div className="flex h-full min-h-0 gap-6">
+    <div className="flex h-full min-h-0 flex-col gap-6 lg:flex-row">
```

Avant : toujours en ligne. Après : en colonne par défaut, en ligne à partir de 1024 px. C'est « mobile first » : la classe sans préfixe est celle du téléphone. Cette ligne est encore dans le code ; la page des succès et la messagerie ont repris le même couple.

**b) Laisser la page grandir** ([shell.tsx](../../../../apps/web/components/shell/shell.tsx)) :

```diff
-    <div className={`flex flex-col ${fill ? 'h-dvh' : 'min-h-dvh'}`}>
+    <div className={`flex min-h-dvh flex-col ${fill ? 'lg:h-dvh' : ''}`}>
```

`h-dvh` : « exactement la hauteur de l'écran ». Sur ordinateur c'est voulu : le cadre est fixe et chaque panneau défile seul. Mais une fois les colonnes empilées, le contenu est plus haut que l'écran et il était écrasé. Après : `min-h-dvh` (au moins l'écran, la page peut grandir), et la hauteur fixe seulement à partir de `lg`. Dans les pages, `overflow-y-auto` est devenu `lg:overflow-y-auto` pour la même raison. Encore dans le code.

**c) Un en-tête qui passe à la ligne et accepte de rétrécir** ([header-nav.tsx](../../../../apps/web/components/shell/header-nav.tsx)) :

```diff
-    <div className="flex items-center gap-4">
+    <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
```

`flex-wrap` : sans place, les éléments passent à la ligne suivante. `min-w-0` règle un piège de flex : par défaut, un enfant flex **refuse de devenir plus étroit que son contenu**. Un nom de 32 caractères sans espace impose donc sa largeur à la ligne. Avec `min-w-0`, il peut rétrécir, et on choisit : couper le texte avec « … » (`truncate`, dans l'en-tête) ou le casser au milieu du mot (`wrap-break-word`, page de profil). Ce sont les lignes du diff de #75 ; aujourd'hui cette chaîne de classes ne sert plus que pour un visiteur (section 7).

## 4. Diagrammes

```mermaid
sequenceDiagram
  participant T as Test (layout.spec.ts)
  participant B as Navigateur 360 x 800
  participant W as Application (Caddy, Next.js)
  T->>B: goto /en/learn/fr
  B->>W: GET /en/learn/fr
  W-->>B: HTML et CSS
  T->>B: la balise meta viewport est la ?
  B-->>T: oui, width=device-width
  T->>B: page.evaluate (mesures)
  B-->>T: layoutViewport, documentWidth, panes
  Note over T: trois comparaisons, une seule fausse et le test echoue
```

```mermaid
flowchart TD
  A["expectFitsTheScreen(page, route)"] --> B{"un viewport est defini ?"}
  B -->|"non"| X["echec"]
  B -->|"oui (360)"| C{"meta viewport avec width=device-width ?"}
  C -->|"non"| X
  C -->|"oui"| D{"clientWidth de la page = 360 ?"}
  D -->|"non"| X
  D -->|"oui"| E{"scrollWidth de la page <= clientWidth ?"}
  E -->|"non : la page defile sur le cote"| X
  E -->|"oui"| F{"un panneau defilant plus etroit que son contenu ?"}
  F -->|"oui : contenu enferme"| X
  F -->|"non"| OK["le test passe"]
```

## 5. Un exemple concret pas à pas

Le test « the course home page fits when signed in ».

1. `onboarded` arrive connecté, dans une fenêtre de 360 × 800 : un compte avec le cours `fr` niveau `A1` et un nom de 32 caractères.
2. `placeCourse(onboarded, SECOND_COURSE)` ajoute le cours `de` par l'API : `POST /api/courses` (201, ou 409 s'il existe déjà), puis deux `PATCH` (objectif, niveau) qui répondent 200.
3. `onboarded.goto('/en/learn/fr')`.
4. `expectFitsTheScreen` lit `screen = 360`, attend la balise `meta viewport`, puis mesure. Page saine : `layoutViewport = 360`, `documentWidth = 360`, `panes = []`. Le test passe.

Le cas d'échec : quelqu'un remet une colonne de largeur fixe sans préfixe `lg:` (le bug d'origine : `w-[460px]`). `documentWidth` dépasse 360, et le test échoue avec « /en/learn/fr occupies N px inside a 360px viewport, so it scrolls sideways ». La CI bloque la PR.

## 6. Les tests

| Test | Ce qu'il prouve | Auteur |
|---|---|---|
| `the <page> page fits` (accueil, 404, confidentialité, conditions, connexion, inscription) | Aucune de ces 6 pages ne dépasse 360 px, pour un visiteur. | moi |
| `the <page> page fits when signed in` (les 11 pages `onboarded` de `PAGE_ROUTES`) | Pareil connecté, avec le nom le plus long et deux cours. | moi ; compte et deuxième cours : Victor |
| `the placement question and result fit a phone screen` | La question et le résultat de l'examen tiennent, même avec de très longs mots allemands. | Victor |
| `layout-gate.spec.ts` (2 tests) | Ma mesure attend un viewport qui arrive en retard, et refuse une page sans balise `meta viewport`. | Bastian |

`friends.spec.ts`, `messages.spec.ts`, `lesson.spec.ts` et `lesson-regressions.spec.ts` (pas à moi) appellent aussi `expectFitsTheScreen`, pour des écrans qu'on n'atteint qu'en cliquant.

```sh
make playwright        # toute la suite, sur Chromium, pile déjà lancée
make playwright-all    # les trois moteurs, comme la CI

# seulement ce fichier (script test:e2e du paquet @ft/e2e)
pnpm --filter @ft/e2e run test:e2e layout.spec.ts --project=chromium
```

La dernière vise `https://localhost` par défaut ; le `Makefile`, lui, passe `E2E_BASE_URL` (`https://caddy` dans le devcontainer).

## 7. Ce qui reste de mon code

**Le test : presque tout est encore là.**

- `layout.ts` : tout le corps de `expectFitsTheScreen` (les trois vérifications) est de #75.
- `layout.spec.ts` : la fiche `phone`, le `test.use` à 360 px, le `describe` et ses deux boucles sont de #75. Victor a retiré mon compte de test privé (`maximalAccount`, `learner`) : le compte partagé `onboarded` économise une inscription par worker. Ma fonction `longestDisplayName` (le nom de 32 caractères) a été déplacée telle quelle dans `session.ts`.
- `e2e/support/courses.ts` n'existe plus. Il contenait `ensureCourse`, une fonction de Victor que j'avais seulement **déplacée** hors de `course.spec.ts`. Victor a supprimé le fichier dans #99 ; `enrol` et `placeCourse`, dans `session.ts`, font ce travail. Il ne reste rien de moi dans `course.spec.ts`.

**Les corrections : une partie est restée, l'en-tête a été refait.**

| Fichier | Ce qui reste de #75 | Ce qui a changé |
|---|---|---|
| `shell.tsx` | `px-4 sm:px-6`, `min-h-dvh` + `lg:h-dvh`, `flex-wrap` de l'en-tête, `py-8 sm:py-12` | Endrit (#220) : `relative z-50`, `items-center`, logo caché quand « Mon cours » est là. |
| `header-nav.tsx`, `dashboard-nav.tsx` | Ma ligne `flex min-w-0 flex-wrap ...`, seulement pour un **visiteur**. | Endrit (#220) : connecté, tout va dans un menu (`HeaderMenu`). Victor (#237) : le compteur de demandes d'ami. |
| `session-nav.tsx` | `min-w-0` sur le `nav`, `truncate` sur le nom. | Endrit (#220) : mon idée « afficher Profil à la place du nom sur téléphone » a disparu, le nom est dans le menu. |
| `log-out-button.tsx` | Rien. | Mon `shrink-0` est remplacé par le style `MENU_ROW` (Endrit, #220). |
| `learn/[lang]/page.tsx` | `flex-col ... lg:flex-row`, `lg:overflow-y-auto`. | La colonne de droite est devenue `CourseMenu` (Endrit, #220). |
| `(main)/page.tsx` | Mes classes (`flex-col-reverse`, `lg:flex-row`, `px-12 sm:px-20`, logo `lg:w-md`). | Victor (#193) a retiré l'attribut `sizes` de l'image. |
| `profile/page.tsx` | `min-w-0 ... wrap-break-word` | Endrit (#220) a ajouté des classes `max-sm:`. |
| `choose-level.tsx` | Rien. | Parti avec la refonte de l'examen (commit de Victor dans #104). |

Quatre fichiers corrigés par #75 ont disparu : `dashboard/page.tsx` est devenu une redirection (Victor, #99) ; `coming-soon.tsx` (Victor, #189), `(mode)/chat/page.tsx` et `(mode)/layout.tsx` (Victor, #200) ont été supprimés.

En résumé : Endrit a remplacé mon en-tête par un menu, mieux adapté à un en-tête chargé. Sa PR est passée par mon test, comme toutes les autres : c'est à ça qu'il sert.

## 8. Les concepts à savoir expliquer

- **Point de rupture Tailwind.** Un préfixe devant une classe : `lg:flex-row` veut dire « `flex-row` si l'écran fait **au moins** 1024 px ». `sm:` = 640 px, `md:` = 768 px, `lg:` = 1024 px (valeurs par défaut de Tailwind, qu'on n'a pas changées). Nos pages utilisent `sm:` et `lg:` ; je n'ai trouvé aucun `md:` dans les `.tsx` de `apps/web`. `max-sm:` est l'inverse : « en dessous de 640 px ».
- **Mobile first.** Une classe sans préfixe vaut pour toutes les largeurs, donc d'abord pour le téléphone. Les préfixes ajoutent ce qui change quand il y a plus de place : `px-4 sm:px-6`.
- **Pourquoi une page déborde.** Trois causes vues dans #75 : un élément de largeur fixe plus large que l'écran (`w-[460px]`) ; un texte sans endroit où couper (un nom de 32 caractères) ; un enfant flex qui refuse de rétrécir, d'où `min-w-0`.
- **Viewport Playwright contre vrai téléphone.** Playwright donne à son navigateur une fenêtre de 360 px et des réglages de téléphone. Ce n'est pas un vrai Chrome Android ni un vrai Safari iOS : le [README](../../../../README.md) dit que les vrais navigateurs mobiles ne sont pas testés.

## 9. Questions possibles à la défense

**Q : Où le sujet demande-t-il une interface responsive ?**
R : Chapitre III.3, « Technical requirements », partie obligatoire : « A frontend that is clear, responsive, and accessible across all devices. » Ce n'est pas un module.

**Q : Comment ton test prouve-t-il qu'une page ne déborde pas ?**
R : Il ouvre la page à 360 px et lit deux nombres sur `<html>` : `scrollWidth` (le contenu) et `clientWidth` (la boîte). Le premier ne doit pas dépasser le second. Puis il refait la comparaison sur chaque panneau qui défile. Il compare des nombres, pas une impression.

**Q : Pourquoi un test, et pas vérifier à la main ?**
R : Un débordement ne casse rien pour un test classique : la page s'affiche, les clics marchent. Trois écrans étaient arrivés cassés sur `main` avec tous les tests verts. Et un contrôle à la main est oublié à la PR suivante ; le test tourne sur chaque PR.

**Q : J'ajoute une page. Comment entre-t-elle dans ton test ?**
R : Par `e2e/support/routes.ts`. Page connectée : une ligne dans `PAGE_ROUTES` avec `onboarded: true` ; `AUTHENTICATED_FOOTER_ROUTES` est un filtre de cette liste, ma boucle la prend. Page publique : une ligne dans `PUBLIC_FOOTER_ROUTES`. Écran atteint en cliquant : on appelle `expectFitsTheScreen` dans son propre test.

**Q : C'est quoi `min-w-0` ?**
R : Un enfant flex ne rétrécit pas, par défaut, en dessous de la largeur de son contenu. Un long mot sans espace pousse la ligne hors de l'écran. `min-w-0` lui donne le droit de rétrécir.

**Q : Pourquoi `lg` (1024 px) et pas `sm` pour repasser en deux colonnes ?**
R : Deux colonnes ont besoin de place, et un téléphone en paysage dépasse 640 px. J'ai eu ce cas sur l'accueil : le logo prenait sa grande taille dès `sm`, et un téléphone en paysage n'affichait que lui. Je l'ai lié à `lg`.

**Q : Ton test vérifie-t-il la taille des boutons pour le doigt, ou d'autres largeurs ?**
R : Non. Il mesure seulement la largeur, à une seule taille (360 × 800). Pas de zones tactiles, pas de tablette, pas de comparaison d'images. C'est un plancher : il attrape le débordement, pas une mise en page laide. Ouvrir la page sur un téléphone reste nécessaire.

**Q : L'en-tête actuel, et tout le test, c'est toi ?**
R : Non. L'en-tête : Endrit l'a remplacé dans #220 par un menu, pour un utilisateur connecté ; mes classes servent encore pour un visiteur. Le test : la mesure et les deux boucles sont à moi ; l'attente du viewport est de Bastian, `expectPinned`, le compte `onboarded` et le test de l'examen de placement sont de Victor.

**Q : Montre-le moi maintenant.**
R : J'ouvre l'application, puis les outils de développement (F12) et le mode appareil (Ctrl+Maj+M). Je règle la largeur à 360 px et je parcours l'accueil, un cours, le profil : pas de barre de défilement horizontale. Dans la console, `document.documentElement.scrollWidth` et `document.documentElement.clientWidth` donnent le même nombre. Puis je montre `layout.spec.ts` et la CI : le test n'a pas de `test.skip`, il tourne sur les trois moteurs de [playwright.config.ts](../../../../e2e/playwright.config.ts).
