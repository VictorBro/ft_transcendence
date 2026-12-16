# La langue de l'interface rangée dans `User.locale` (#212)

> **PR concernée :** **#212** (ferme l'issue #211), 1 commit d'origine, 3 fichiers. Point d'entrée de la partie : [README.md](README.md).
> **Fichiers principaux :** [locale-sync.tsx](../../../../apps/web/components/sync/locale-sync.tsx), son branchement dans [(dashboard)/layout.tsx](<../../../../apps/web/app/[locale]/(dashboard)/layout.tsx>), [locale.spec.ts](../../../../e2e/tests/locale.spec.ts).
> **Pas à moi :** la colonne `User.locale` (Victor, #3), le champ `locale` dans les schémas et la route `PATCH /api/users/me` (Victor, #2 et #5), le client `clientPatch` (Bastian, #57), le code d'erreur `profile.invalidLocale` (Endrit, #126), le menu de l'en-tête que le test ouvre (Endrit, #220).
> **Module du sujet :** le Minor i18n : [../../../modules/i18n.md](../../../modules/i18n.md), point 8 de « How it works ».

## 1. À quoi ça sert

**Le problème (issue #211).** La base a une colonne `User.locale` depuis le début du projet. L'API sait l'écrire. Mais **rien dans le site ne l'écrivait**. Depuis #26, la langue de l'interface vit dans l'adresse (`/de/...`) et dans le cookie `NEXT_LOCALE`. La base, elle, gardait pour tout le monde la valeur par défaut : `en`.

Deux endroits lisaient pourtant cette colonne comme si elle était juste :

- **Le tuteur de la discussion** (#201, ma PR aussi). Sa consigne est écrite à partir de `user.locale`. Résultat : une interface en allemand, et un tuteur à qui on dit « Answer in English ».
- **La politique de confidentialité**. Elle dit qu'on enregistre la langue de l'interface.

**La solution.** Un petit composant invisible, `LocaleSync`. Il compare la langue de la page avec la langue enregistrée. Si elles sont différentes, il envoie **une** requête `PATCH /api/users/me { locale }` pour corriger la base.

La langue affichée ne change pas : c'est toujours l'adresse qui décide. La base **suit** l'adresse, pas l'inverse.

J'avais déjà résolu le même problème pour le fuseau horaire avec `TimeZoneSync` (#109, voir [../time-zone/README.md](../time-zone/README.md)). `LocaleSync` reprend le même modèle.

### Mots techniques

| Mot | Explication simple |
|---|---|
| **`User.locale`** | La colonne de la base qui retient la langue d'interface d'un compte : `en`, `fr` ou `de`. Défaut : `en`. |
| **Synchroniser** | Faire que deux endroits disent la même chose. Ici : l'adresse et la base. |
| **`PATCH`** | La méthode HTTP pour modifier **une partie** d'une ressource. Ici : un seul champ du profil. |
| **`useEffect`** | Un hook React : du code lancé **après** l'affichage, dans le navigateur. |
| **`useRef`** | Un hook React : une petite boîte qui garde une valeur entre deux rendus, sans redessiner la page quand elle change. |
| **Monté / démonté** | Un composant est « monté » tant qu'il est à l'écran. Un layout reste monté quand on change de page à l'intérieur. |
| **Requête en vol** (in flight) | Une requête partie, dont la réponse n'est pas encore arrivée. |
| **Navigation côté client** | Changer de page sans recharger tout le site : React remplace seulement ce qui change. |

## 2. Les fichiers

| Fichier | Rôle | Auteur |
|---|---|---|
| [apps/web/components/sync/locale-sync.tsx](../../../../apps/web/components/sync/locale-sync.tsx) | Le composant `LocaleSync`. N'affiche rien. | moi (#212), jamais retouché |
| [apps/web/app/[locale]/(dashboard)/layout.tsx](<../../../../apps/web/app/[locale]/(dashboard)/layout.tsx>) | Le layout des pages de cours. Monte `LocaleSync` à côté de `TimeZoneSync`. | Layout partagé (Endrit #20, moi #26, #75, #109, Victor #27, #64, #99). Mes 2 lignes de #212 : l'import et le montage. Endrit a ajouté l'emplacement du bouton « Mon cours » (#220). |
| [e2e/tests/locale.spec.ts](../../../../e2e/tests/locale.spec.ts) | Trois tests navigateur. | moi (#212). Endrit a ajouté les `openMenu(...)` quand il a rangé le menu derrière un bouton (#220). |
| [apps/web/components/sync/time-zone-sync.tsx](../../../../apps/web/components/sync/time-zone-sync.tsx) | Le modèle que j'ai suivi. | moi (#109) |
| [apps/web/lib/auth/auth-client.ts](../../../../apps/web/lib/auth/auth-client.ts) | `updateProfile(input)` : envoie le `PATCH`. | Victor (#5), réécrit par Bastian (#57) |
| [apps/api/src/users/users.controller.ts](../../../../apps/api/src/users/users.controller.ts), [users.service.ts](../../../../apps/api/src/users/users.service.ts) | La route `PATCH /api/users/me` et l'écriture en base. | Victor (#5) |
| [packages/shared/src/schemas/user.ts](../../../../packages/shared/src/schemas/user.ts) | `UpdateProfileSchema` : `locale` est un champ optionnel. | Victor (#5) |
| [apps/api/src/lessons/discussion.service.ts](../../../../apps/api/src/lessons/discussion.service.ts), [discussion-prompt.ts](../../../../apps/api/src/lessons/discussion-prompt.ts) | Le lecteur : la consigne du tuteur. | moi (#201), voir [../discussion-api/README.md](../discussion-api/README.md) |

```mermaid
flowchart LR
  LAY["(dashboard)/layout.tsx : currentUser()"]
  SYNC["locale-sync.tsx (LocaleSync)"]
  INTL["next-intl : useLocale()"]
  NAV["i18n/navigation.ts : usePathname()"]
  CLIENT["auth-client.ts : updateProfile() - Victor, Bastian"]
  API["PATCH /api/users/me - Victor"]
  DB["base : User.locale"]
  TUTOR["discussion.service.ts : user.locale dans la consigne"]

  LAY -->|"storedLocale = user.locale"| SYNC
  SYNC --> INTL
  SYNC --> NAV
  SYNC -->|"si différent"| CLIENT
  CLIENT --> API
  API --> DB
  DB --> TUTOR
```

## 3. Le code, morceau par morceau

### 3.1 Le branchement dans le layout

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

Le layout est un composant **serveur**. Il lit l'utilisateur connecté avec `currentUser()`. Cet objet contient `locale`, la valeur **de la base**. Il la passe à `LocaleSync` dans la prop `storedLocale`.

- `user ? ... : null` : pas de compte, pas de synchronisation. Un visiteur n'a rien à enregistrer.
- Le composant est dans le layout `(dashboard)`, donc sur les pages de cours seulement (`/learn/...`, `/dashboard`).

### 3.2 Ce que le composant lit

```tsx
export function LocaleSync({ storedLocale }: { storedLocale: string }) {
  const locale = useLocale();
  // Read only as a trigger: the layout stays mounted from page to page, so
  // without it a failed PATCH would wait for a full reload.
  const pathname = usePathname();
  const stored = useRef(storedLocale);
  // A page change while a PATCH is pending would otherwise send a second one.
  const inFlight = useRef(false);
  // A 400 rejects the locale itself: the same one comes on every page, so
  // retrying waits for the next mount.
  const rejected = useRef(false);
```

Cinq valeurs :

| Valeur | Ce que c'est |
|---|---|
| `locale` | La langue **de la page**, donnée par next-intl (`useLocale()`). Elle vient de l'adresse. |
| `pathname` | La page en cours. Je ne lis pas sa valeur : elle sert de **déclencheur**. Quand elle change, l'effet se relance. |
| `stored` | La langue que je crois **enregistrée**. Au départ : celle de la base. |
| `inFlight` | Vrai tant qu'une requête est partie et pas revenue. |
| `rejected` | Vrai si le serveur a refusé cette langue (statut 400). |

**Pourquoi des `useRef` et pas des `useState` ?** Ce composant n'affiche rien. Changer une ref ne redessine rien, et sa valeur est lisible tout de suite. Avec un `useState`, chaque changement relancerait un rendu pour rien.

### 3.3 L'effet

```tsx
useEffect(() => {
  if (locale === stored.current || inFlight.current || rejected.current) {
    return;
  }

  inFlight.current = true;
  // A failure needs no message: the next page tries again, unless it was a 400.
  void updateProfile({ locale }).then((result) => {
    inFlight.current = false;
    if (result.ok) {
      stored.current = result.data.locale;
    } else if (result.status === 400) {
      rejected.current = true;
    }
  });
}, [locale, pathname]);

return null;
```

L'effet tourne après l'affichage, et à chaque fois que `locale` ou `pathname` change.

**Les trois raisons de ne rien faire :**

1. `locale === stored.current` : la base est déjà à jour. C'est le cas normal, sur presque toutes les pages.
2. `inFlight.current` : une requête est déjà partie. Sans ça, changer de page pendant l'attente en enverrait une deuxième.
3. `rejected.current` : le serveur a dit non. La même langue reviendrait à chaque page, donc on arrête jusqu'au prochain montage.

**Sinon** : on envoie `updateProfile({ locale })`, c'est-à-dire `PATCH /api/users/me` avec le corps `{ "locale": "de" }`.

**À la réponse :**

- `result.ok` : je range dans `stored` la langue que le serveur a renvoyée. La prochaine page ne renverra rien.
- statut `400` : la langue est refusée. Je lève `rejected`.
- autre échec (500, réseau coupé) : rien. `stored` n'a pas bougé, donc la **page suivante réessaiera**. Pas de message d'erreur : l'utilisateur n'a rien demandé, il n'a pas à voir un échec en arrière-plan.

`return null` : le composant n'affiche rien.

### 3.4 La différence avec `TimeZoneSync`

`TimeZoneSync`, après un succès, appelle `router.refresh()` : des pages affichent des choses qui dépendent du fuseau (le jour, la série), il faut les redessiner.

`LocaleSync` **ne rafraîchit pas**. Aucune page n'affiche `User.locale`. Il n'y a rien à redessiner.

Mais sans rafraîchissement, la prop `storedLocale` reste l'ancienne valeur tant que le layout reste monté. Si je comparais seulement avec la prop, **chaque page** renverrait le `PATCH`. C'est pour ça que je garde la dernière langue enregistrée dans la ref `stored`.

L'issue #211 prévoyait un `router.refresh()`, comme pour le fuseau. Je l'ai retiré pendant l'écriture, pour cette raison.

### 3.5 Côté API (pas à moi)

`PATCH /api/users/me` existait depuis #5 (Victor). Le corps est validé par `UpdateProfileSchema`, où `locale` est `LocaleSchema.optional()`. Une valeur hors de `en`, `fr`, `de` est refusée avec un `400`. Sinon `users.service.ts` fait `prisma.user.update({ where: { id: userId }, data: input })` et renvoie l'utilisateur à jour.

La session ne contient que l'identifiant du compte. L'utilisateur est relu à chaque requête. Donc dès la requête suivante, l'API voit la nouvelle langue.

### 3.6 Qui lit la valeur

Dans [discussion.service.ts](../../../../apps/api/src/lessons/discussion.service.ts) :

```ts
return discussionPrompt(parsed, user.locale, practiceMistakes(plan, answers));
```

Et dans [discussion-prompt.ts](../../../../apps/api/src/lessons/discussion-prompt.ts) :

```ts
`- Answer in ${NAMES[locale]}, the language of the learner's interface. Write ${language} examples in ${language}.`,
```

Avec `User.locale = 'de'`, la consigne dit « Answer in German ».

## 4. Diagrammes

### 4.1 Séquence : passer en allemand sur la page du cours

```mermaid
sequenceDiagram
  autonumber
  participant U as Utilisateur
  participant S as Menu des langues
  participant L as LocaleSync
  participant C as updateProfile
  participant A as API (PATCH /api/users/me)
  participant D as Base

  Note over L: monté avec storedLocale = en
  U->>S: choisit Deutsch
  S->>S: router.replace vers /de/learn/fr
  Note over L: useLocale() vaut de, stored vaut en
  L->>L: de différent de en, rien en vol, pas refusé
  L->>C: updateProfile avec locale de
  C->>A: PATCH /api/users/me, corps locale de
  A->>D: mise à jour de User.locale
  D-->>A: utilisateur à jour
  A-->>C: 200 avec locale de
  C-->>L: ok vrai
  L->>L: stored vaut de, inFlight vaut faux
  U->>S: change de page
  L->>L: de égal à de, rien à envoyer
```

### 4.2 Décision : envoyer ou non ?

```mermaid
flowchart TD
  A["L'effet se lance (langue ou page a changé)"] --> B{"locale === stored ?"}
  B -->|"oui"| Z["Ne rien faire"]
  B -->|"non"| C{"Une requête en vol ?"}
  C -->|"oui"| Z
  C -->|"non"| D{"Déjà refusé par un 400 ?"}
  D -->|"oui"| Z
  D -->|"non"| E["inFlight = vrai, PATCH /api/users/me"]
  E --> F{"Réponse ?"}
  F -->|"succès"| G["stored = langue renvoyée"]
  F -->|"400"| H["rejected = vrai : plus d'essai jusqu'au prochain montage"]
  F -->|"autre échec"| I["Rien : la page suivante réessaie"]
  G --> J["inFlight = faux"]
  H --> J
  I --> J
```

## 5. Un exemple concret pas à pas

Un compte tout neuf, qui apprend le français. En base : `locale = 'en'`.

1. Il ouvre `/en/learn/fr`. Le layout lit l'utilisateur : `user.locale = 'en'`. `LocaleSync` reçoit `storedLocale = 'en'`.
2. `useLocale()` rend `'en'`. `'en' === 'en'` : l'effet ne fait rien. **Aucune requête.**
3. Il ouvre le menu de l'en-tête et choisit **Deutsch**. L'adresse devient `/de/learn/fr`. C'est une navigation côté client : le layout et `LocaleSync` restent montés.
4. `useLocale()` rend maintenant `'de'`. L'effet se relance. `'de' !== 'en'`, rien en vol, pas de refus.
5. `inFlight = true`. Départ de `PATCH /api/users/me` avec `{ "locale": "de" }`.
6. L'API valide, écrit `locale = 'de'`, répond `200` avec l'utilisateur.
7. `stored.current = 'de'`, `inFlight = false`.
8. Il change de cours dans le menu. `pathname` change, l'effet se relance : `'de' === 'de'`. Rien.
9. `GET /api/auth/me` montre `"locale":"de"`.
10. À la discussion d'une leçon, la consigne du tuteur contient « Answer in German ».

## 6. Les tests

Tout est dans [e2e/tests/locale.spec.ts](../../../../e2e/tests/locale.spec.ts), bloc `locale sync`. Chaque test part d'un compte neuf (`freshLearner`) avec deux cours placés par l'API.

| Test | Ce qu'il prouve |
|---|---|
| `stores the language the switcher picks, once` | Sur une page anglaise, aucun `PATCH` (le compte est déjà `en`). Après le choix de `de` : le `PATCH` répond 200 et `/api/auth/me` rend `de`. Un changement de cours côté client n'en envoie pas un deuxième. Un second onglet non plus. Compteur final : **1**. Et rien n'est écrit dans la console. |
| `retries on the next page when the PATCH fails` | Le test fait échouer le premier `PATCH` avec un 500. Au changement de page suivant, un nouveau `PATCH` part et réussit. La base contient `fr`. |
| `does not retry a locale the server rejects` | Le test répond 400 au `PATCH`. Après un changement de page, le compteur reste à **1**. |

Le test repère « mon » `PATCH` avec `isLocalePatch` : méthode `PATCH`, chemin `/api/users/me`, et un champ `locale` dans le corps. C'est nécessaire parce que `TimeZoneSync` envoie le sien à la même adresse.

Il n'y a pas de test unitaire de `LocaleSync` : le composant n'est que des hooks et une requête, c'est le navigateur qui le prouve.

```sh
# Ce fichier seul, pile déjà lancée, depuis le devcontainer
E2E_BASE_URL=https://caddy pnpm --filter @ft/e2e run test:e2e tests/locale.spec.ts --project=chromium

# Toute la suite navigateur
make playwright
```

## 7. Les concepts à savoir expliquer

- **`useEffect` et son tableau de dépendances.** L'effet se relance quand une des valeurs du tableau change : ici `locale` et `pathname`. Il tourne dans le navigateur, après le rendu.
- **`useRef`.** Une valeur qui survit aux rendus et qu'on peut changer sans redessiner. Utile pour des drapeaux (`inFlight`, `rejected`).
- **Un layout reste monté.** Dans Next, changer de page à l'intérieur d'un layout ne recrée pas le layout. Ses composants gardent leur état. C'est pour ça qu'il faut `pathname` comme déclencheur.
- **Composant serveur qui passe une prop à un composant client.** Le layout (serveur) lit la session et donne `user.locale` à `LocaleSync` (client).
- **`PATCH` partiel.** On envoie seulement le champ qui change. Les autres champs du profil ne bougent pas.
- **Idempotent.** Envoyer deux fois `{ locale: 'de' }` donne le même résultat qu'une fois. Un essai en trop ne casse rien, il est juste inutile.
- **Statuts 4xx et 5xx.** Un 400 veut dire « ta demande est mauvaise » : réessayer la même ne sert à rien. Un 500 veut dire « le serveur a eu un problème » : réessayer plus tard a du sens.

## 8. Questions possibles à la défense

**Q : Quel problème #212 corrige-t-il ?**
R : `User.locale` restait à `en` pour tous les comptes, parce que rien dans le site ne l'écrivait. Le tuteur, qui lit cette colonne, répondait en anglais même sur une interface allemande.

**Q : `User.locale` décide-t-elle de la langue affichée ?**
R : Non. La langue affichée vient de l'adresse. `User.locale` est une copie que le serveur garde pour ses propres besoins, aujourd'hui la consigne du tuteur.

**Q : Pourquoi ne pas envoyer la langue avec chaque message au tuteur ?**
R : Ça suivrait l'onglet exactement, mais `User.locale` resterait inutilisée et fausse, alors que la politique de confidentialité dit qu'on l'enregistre. L'issue #211 nomme ce choix.

**Q : Pourquoi ne pas écrire la langue directement dans le menu des langues ?**
R : Le menu n'est pas le seul chemin. On peut arriver sur `/de/...` par un lien, par le cookie, ou en tapant l'adresse. Comparer « langue de la page » et « langue enregistrée » couvre tous les cas, et corrige aussi les comptes existants à leur prochaine visite.

**Q : Combien de requêtes part-il quand je change de langue ?**
R : Une seule. Ensuite `stored` vaut la nouvelle langue et les pages suivantes n'envoient rien. Le premier test compte exactement 1.

**Q : Que se passe-t-il si le `PATCH` échoue ?**
R : Rien de visible. Sur un 500 ou une coupure réseau, la page suivante réessaie. Sur un 400, on arrête jusqu'au prochain chargement complet, parce que la même langue serait refusée à chaque fois.

**Q : Pourquoi `pathname` est-il dans les dépendances si tu ne le lis pas ?**
R : Le layout reste monté d'une page à l'autre et `locale` ne change pas. Sans `pathname`, l'effet ne se relancerait jamais, et un `PATCH` raté attendrait un rechargement complet.

**Q : Pourquoi `useRef` plutôt que `useState` ?**
R : Le composant n'affiche rien. Une ref change sans provoquer de rendu et sa nouvelle valeur est lisible immédiatement dans l'effet suivant.

**Q : Pourquoi pas de `router.refresh()` comme dans `TimeZoneSync` ?**
R : Aucune page n'affiche `User.locale`, donc il n'y a rien à redessiner. En échange je dois me souvenir moi-même de la dernière valeur enregistrée, dans la ref `stored`.

**Q : Un compte créé sur `/de/signup` a-t-il tout de suite `locale = de` ? (piège)**
R : Non. Le formulaire d'inscription n'envoie pas la langue. Le compte est créé en `en`, et il passe à `de` à sa première page de cours, quand `LocaleSync` est monté.

**Q : Et si je change de langue sur la page profil ? (piège)**
R : `LocaleSync` n'est monté que dans le layout `(dashboard)`. Sur le profil ou les messages, rien n'est envoyé. La base est corrigée à la prochaine page de cours. C'est une limite connue, écrite dans [../../../modules/i18n.md](../../../modules/i18n.md).

**Q : Deux onglets dans deux langues : en quelle langue répond le tuteur ? (piège)**
R : Dans la dernière langue enregistrée, pas forcément celle de l'onglet où on écrit. Le tuteur suit la base, pas l'onglet.

**Q : La route `PATCH /api/users/me`, c'est toi ? (piège)**
R : Non. Elle existe depuis #5, écrite par Victor, et acceptait déjà `locale`. #212 n'a touché que le web : le composant, deux lignes dans le layout, et le test.
