# Internationalisation : tout le site en anglais, français et allemand

> **PR concernées :** **#26** (le module entier : 1 commit d'origine, 87 fichiers) et **#212** (la langue rangée dans `User.locale`, issue #211).
> **Fichiers principaux :** `apps/web/i18n/` (`routing.ts`, `request.ts`, `navigation.ts`), `apps/web/proxy.ts`, `apps/web/app/[locale]/layout.tsx`, les trois catalogues `apps/web/messages/{en,fr,de}.json`, `apps/web/lib/i18n/messages.test.ts`, `apps/web/components/menu/language-switcher.tsx`. Les liens sont dans le tableau du point 2.
> **Pas à moi :** la liste des langues `SUPPORTED_LOCALES` et la colonne `User.locale` (Victor, #2 et #3), le menu `<select>` actuel (Victor, #27), le cookie du cours dans `proxy.ts` (Victor, #64), le filtre global des codes d'erreur (Endrit, #126), et la plupart des textes des catalogues (toute l'équipe en ajoute).
> **Module du sujet :** Minor « Support for multiple languages (at least 3 languages) », 1 point : [../../../modules/i18n.md](../../../modules/i18n.md).
> **Suite de cette partie :** [error-codes.md](error-codes.md) (les erreurs traduites) et [user-locale.md](user-locale.md) (#212).

## 1. À quoi ça sert

Le site doit pouvoir se lire en **anglais, français et allemand**. Le sujet demande quatre choses : un système de traduction, trois traductions complètes, un menu pour changer de langue, et **aucun texte écrit en dur** dans les pages.

Ce que voit l'utilisateur :

- L'adresse commence toujours par la langue : `/en/login`, `/fr/login`, `/de/login`.
- Un menu **Langue** dans l'en-tête. Il change la langue et garde la même page.
- Tout est traduit : les pages, les boutons, le titre de l'onglet, la page 404, les messages d'erreur.

Sans ce code, chaque page aurait son texte anglais écrit directement dans le composant. Il faudrait recopier chaque page trois fois.

L'idée de base est simple. **Un composant n'écrit jamais une phrase. Il demande un texte par son nom** : `t('heading')`. La phrase est rangée dans un fichier par langue (un « catalogue »). On choisit le fichier d'après la langue qui est dans l'adresse.

### Mots techniques

| Mot | Explication simple |
|---|---|
| **i18n** | « internationalization » : il y a 18 lettres entre le i et le n. Rendre un site traduisible. |
| **Locale** | Le code d'une langue d'interface : `en`, `fr`, `de`. |
| **Catalogue** | Un fichier JSON par langue. Il associe un nom (la **clé**) à une phrase. |
| **Clé** | Le nom d'un texte, par exemple `LoginPage.heading`. La même dans les trois catalogues. |
| **Espace de noms** (namespace) | Un groupe de clés, souvent une page ou un composant : `LoginPage`, `Errors`, `Footer`. |
| **next-intl** | La bibliothèque de traduction pour Next.js que j'ai choisie. Version installée : `4.15.1`. |
| **Segment dynamique `[locale]`** | Un dossier entre crochets dans `app/`. Next.js y met la partie variable de l'adresse. Ici : la langue. |
| **Middleware** | Du code qui tourne **avant** chaque page. Dans Next 16, le fichier s'appelle `proxy.ts`. |
| **Redirection 307** | Le serveur répond « va plutôt à cette autre adresse ». Le navigateur y va tout seul. |
| **Cookie `NEXT_LOCALE`** | Un petit mot que next-intl laisse dans le navigateur pour se rappeler la langue. |
| **`Accept-Language`** | Un en-tête que le navigateur envoie avec chaque requête : les langues que l'utilisateur préfère. |
| **Composant serveur / client** | Un composant serveur fabrique du HTML sur le serveur. Un composant client (`'use client'`) tourne aussi dans le navigateur. |
| **Provider** | Un composant React qui met une valeur à disposition de tous ses enfants. Ici : la langue et le catalogue. |
| **Format ICU** | La syntaxe des messages : `{name}` pour une variable, `{count, plural, ...}` pour un pluriel. |

## 2. Les fichiers

| Fichier | Rôle | Auteur |
|---|---|---|
| [packages/shared/src/schemas/locale.ts](../../../../packages/shared/src/schemas/locale.ts) | `SUPPORTED_LOCALES = ['en', 'fr', 'de']`, `DEFAULT_LOCALE = 'en'`, `LocaleSchema`, `isLocale`. La seule liste des langues. | **Victor (#2)**. J'ai seulement corrigé le commentaire (#26). Endrit a ajouté le code `profile.invalidLocale` (#126). |
| [apps/web/i18n/routing.ts](../../../../apps/web/i18n/routing.ts) | La configuration de next-intl : les langues, la langue par défaut, un préfixe sur toutes les adresses. | moi (#26), jamais retouché |
| [apps/web/i18n/request.ts](../../../../apps/web/i18n/request.ts) | Charge le bon catalogue pour chaque requête. | moi (#26), jamais retouché |
| [apps/web/i18n/navigation.ts](../../../../apps/web/i18n/navigation.ts) | `Link`, `useRouter`, `usePathname`, `redirect` qui ajoutent la langue tout seuls. | moi (#26), jamais retouché |
| [apps/web/proxy.ts](../../../../apps/web/proxy.ts) | Le middleware : lance next-intl sur chaque page. | moi (#26) pour la partie langue et le `matcher`. Victor y a ajouté le cookie du cours (#64, #72, #99). |
| [apps/web/next.config.ts](../../../../apps/web/next.config.ts) | Branche le plugin next-intl dans la compilation. | fichier de Victor (#2). Mes deux lignes : `createNextIntlPlugin()` et `withNextIntl(nextConfig)` (#26). |
| [apps/web/app/[locale]/layout.tsx](<../../../../apps/web/app/[locale]/layout.tsx>) | Le layout racine : vérifie la langue, pose `<html lang>`, donne le catalogue au navigateur. | moi (#26). Victor a raccourci le commentaire (#27, #200). Le code n'a pas changé. |
| [apps/web/app/[locale]/[...rest]/page.tsx](<../../../../apps/web/app/[locale]/[...rest]/page.tsx>) | Attrape toute adresse inconnue et déclenche la 404 traduite. | moi (#26) |
| [apps/web/app/[locale]/not-found.tsx](<../../../../apps/web/app/[locale]/not-found.tsx>) | La page 404 traduite. | moi (#26), puis moi encore dans #225 (le lien retour dépend de la session). |
| [apps/web/app/[locale]/error.tsx](<../../../../apps/web/app/[locale]/error.tsx>) | La page d'erreur traduite. | Créée par Victor (sa PR #21, fusionnée dans #20). Je l'ai déplacée sous `[locale]` et traduite (#26). |
| [apps/web/app/global-error.tsx](../../../../apps/web/app/global-error.tsx) | La page d'erreur de dernier secours, en anglais exprès. | moi (#26) |
| [apps/web/messages/en.json](../../../../apps/web/messages/en.json), [fr.json](../../../../apps/web/messages/fr.json), [de.json](../../../../apps/web/messages/de.json) | Les trois catalogues. | Créés par moi (#26) avec 125 textes. Aujourd'hui 623 textes : chacun y ajoute ceux de ses pages. Endrit a réécrit le français au tutoiement (#125). |
| [apps/web/lib/i18n/messages.test.ts](../../../../apps/web/lib/i18n/messages.test.ts) | Le test qui garde les trois catalogues alignés. | moi (#26) pour 3 tests. Anaïs a ajouté celui des succès (#199), Victor ceux du tuteur (#237). |
| [apps/web/components/menu/language-switcher.tsx](../../../../apps/web/components/menu/language-switcher.tsx) | Le menu **Langue**. | Créé par moi (#26) comme une rangée de liens. **Réécrit par Victor en `<select>` (#27)**, puis retouché par Victor (#64) et Endrit (#220). |
| [e2e/tests/i18n.spec.ts](../../../../e2e/tests/i18n.spec.ts) | Les tests navigateur du module. | moi (#26). Victor a adapté le test du menu (#27), Endrit les textes au tutoiement (#125). |
| [e2e/support/routes.ts](../../../../e2e/support/routes.ts) | La liste des pages que la suite visite. | fichier de Victor. Dans #26 j'ai mis `/en` devant chaque adresse. |

Les pages légales (`lib/legal/content/*`, `privacy`, `terms`) sont expliquées dans [../legal-pages/README.md](../legal-pages/README.md).

**Pourquoi « 87 fichiers » dans #26 ?** Parce que j'ai **déplacé toutes les pages** de `app/` vers `app/[locale]/` et remplacé leurs textes par des clés. Ces pages (connexion, profil, 2FA...) avaient été écrites par Victor et Endrit. Mon travail dessus : le déplacement et la traduction, pas leur logique.

**Le squash de #26 et de #212 porte `Co-authored-by: EA` (Endrit).** Sa seule trace dans ces deux branches est un commit de merge de `main`. Le seul commit de code de chaque PR est le mien.

### Diagramme des fichiers et dépendances

```mermaid
flowchart TD
  LOC["shared/schemas/locale.ts (SUPPORTED_LOCALES, DEFAULT_LOCALE) - Victor"]
  ROUT["i18n/routing.ts (defineRouting)"]
  REQ["i18n/request.ts (getRequestConfig)"]
  NAV["i18n/navigation.ts (Link, useRouter, usePathname)"]
  PROXY["proxy.ts (createMiddleware)"]
  CONF["next.config.ts (createNextIntlPlugin)"]
  LAY["app/[locale]/layout.tsx (html lang, provider)"]
  REST["app/[locale]/[...rest]/page.tsx (notFound)"]
  NF["app/[locale]/not-found.tsx"]
  MSG["messages/en.json, fr.json, de.json"]
  SW["components/menu/language-switcher.tsx"]
  PAGES["les pages et les composants : t('cle')"]
  TEST["lib/i18n/messages.test.ts"]

  ROUT --> LOC
  PROXY --> ROUT
  REQ --> ROUT
  NAV --> ROUT
  CONF -->|"trouve ./i18n/request.ts"| REQ
  REQ -->|"import du catalogue"| MSG
  LAY --> ROUT
  LAY -->|"getMessages"| REQ
  LAY -->|"NextIntlClientProvider"| PAGES
  REST --> NF
  SW --> NAV
  SW --> LOC
  PAGES --> NAV
  TEST --> MSG
```

## 3. Le code, morceau par morceau

### 3.1 La liste des langues et `routing.ts`

```ts
export const routing = defineRouting({
  // A list of all locales that are supported
  locales: SUPPORTED_LOCALES,

  // Used when no locale matches
  defaultLocale: DEFAULT_LOCALE,

  // Prefix even the default locale, so no route is ambiguous about the language
  // it renders and every href carries one.
  localePrefix: 'always',
});
```

- `locales` vient de `SUPPORTED_LOCALES` dans `@ft/shared`. C'est la liste de Victor. **Je ne la recopie pas** : le web, l'API et la base lisent la même.
- `defaultLocale` : `en`. C'est la langue quand rien d'autre ne décide.
- `localePrefix: 'always'` : **toutes** les adresses ont un préfixe, même l'anglais. Pas de `/login` qui serait « l'anglais sans le dire ».

**Pourquoi mettre la langue dans l'adresse ?** Un lien `/fr/privacy` s'ouvre en français chez tout le monde. Deux onglets peuvent être dans deux langues. Et le serveur connaît la langue en lisant l'adresse, sans cookie ni compte.

### 3.2 `proxy.ts` : le middleware

```ts
const intl = createMiddleware(routing);

export default function proxy(request: NextRequest) {
  const response = intl(request);
  const lang = courseHomeLang(request.nextUrl.pathname);
  // ...
  return response;
}

export const config = {
  // ...
  matcher: '/((?!api|trpc|_next|_vercel|healthz|.*\\..*).*)',
};
```

Le middleware tourne avant chaque page. Dans Next 16 le fichier s'appelle `proxy.ts` (avant : `middleware.ts`).

Dans #26 mon fichier tenait en une ligne : `export default createMiddleware(routing);`. Victor l'a entouré d'une fonction `proxy` pour poser un second cookie, celui du cours (`COURSE_COOKIE`, #64). La partie langue reste `intl(request)`.

Ce que fait le middleware de next-intl (lu dans le code de la version installée) :

1. Il **choisit la langue**, dans cet ordre :
   1. le préfixe de l'adresse (`/fr/...`) ;
   2. sinon le cookie `NEXT_LOCALE` ;
   3. sinon l'en-tête `Accept-Language` du navigateur ;
   4. sinon `defaultLocale` (`en`).
2. Si l'adresse **n'a pas de préfixe**, il répond par une **redirection 307** vers la même adresse avec la langue : `/login` devient `/fr/login`.
3. Si l'adresse a un préfixe, il laisse passer et note la langue dans un en-tête interne de la requête (`X-NEXT-INTL-LOCALE`).
4. Il tient le cookie `NEXT_LOCALE` à jour.

Le `matcher` dit **sur quelles adresses** le middleware tourne. La mienne exclut :

- `/api` : c'est l'API, pas une page.
- `/_next`, `/_vercel`, `/trpc` : la ligne vient de la documentation de next-intl.
- **`/healthz`** : je l'ai ajouté. C'est l'adresse que Docker appelle pour savoir si le conteneur va bien. Elle n'a pas de version `/en/healthz`. Une redirection donnerait une 404, et Docker croirait le conteneur malade.
- toute adresse avec un point (`favicon.ico`, `logo.webp`) : ce sont des fichiers.

### 3.3 `request.ts` : charger le catalogue

```ts
export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;

  return {
    locale,
    messages: (await import(`../messages/${locale}.json`)).default,
  };
});
```

next-intl appelle cette fonction pour chaque requête. `requestLocale` est la langue trouvée dans le segment `[locale]`.

- Je **vérifie** la valeur avec `hasLocale` avant de m'en servir. Sans ça, `/es/...` essaierait d'importer `messages/es.json`, qui n'existe pas, et le serveur planterait.
- Si la langue est inconnue, je prends l'anglais.
- `import(...)` dynamique : on charge **un seul** catalogue, celui de la langue demandée.

Comment next-intl trouve ce fichier ? Par le plugin dans [next.config.ts](../../../../apps/web/next.config.ts) : `createNextIntlPlugin()` sans argument cherche `./i18n/request.ts`. C'est son chemin par défaut.

### 3.4 Le segment `[locale]` et son `layout.tsx`

Avant #26, les pages étaient dans `app/(main)/login/page.tsx`. Après : `app/[locale]/(main)/login/page.tsx`. Le dossier `[locale]` attrape le premier morceau de l'adresse. Seul `healthz` reste dehors.

```tsx
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}
```

Cela donne à Next la liste des valeurs possibles de `[locale]` : `en`, `fr`, `de`.

```tsx
const { locale } = await params;

// A URL like /es/login matches this segment before anything else can reject
// it. Without this the render would continue with an unknown locale and
// next-intl would answer every key with its own path.
if (!hasLocale(routing.locales, locale)) {
  notFound();
}

setRequestLocale(locale);
const messages = await getMessages();

return (
  // ...
  <html lang={locale} suppressHydrationWarning className="dark">
    <body className="bg-slate-950 font-sans text-slate-100 antialiased">
      <NextIntlClientProvider locale={locale} messages={messages}>
        {children}
      </NextIntlClientProvider>
    </body>
  </html>
);
```

Quatre étapes :

1. **Refuser une langue inconnue.** `[locale]` accepte n'importe quel mot. Si ce n'est pas `en`, `fr` ou `de`, je réponds 404.
2. **`setRequestLocale(locale)`** : je dis à next-intl quelle est la langue de ce rendu. Les composants serveur plus bas n'ont plus à la deviner.
3. **`<html lang={locale}>`** : la page annonce sa vraie langue. Un lecteur d'écran s'en sert pour prononcer, le navigateur pour la correction orthographique.
4. **`NextIntlClientProvider`** : je donne la langue et **tout le catalogue** aux composants client. C'est pour ça que les longs textes légaux ne sont pas dans les catalogues.

**Pourquoi le layout racine est-il dans `[locale]` et pas au-dessus ?** Parce que `<html lang>` a besoin de la langue. Un layout placé dans `[locale]` la reçoit comme un simple paramètre (`params`). Un `app/layout.tsx` au-dessus ne la reçoit pas. Il n'y a donc **pas** de `app/layout.tsx` : c'est voulu.

Le titre de l'onglet est traduit aussi. Dans le même fichier, `generateMetadata` lit `Layout.productName` et `Layout.description` avec `getTranslations({ locale, namespace: 'Layout' })`, et pose le modèle de titre `%s | Verso`.

### 3.5 Lire une traduction dans un composant

**Composant serveur** (async) : `getTranslations`, importé de `next-intl/server`. Exemple, [login/page.tsx](<../../../../apps/web/app/[locale]/(main)/login/page.tsx>) :

```tsx
export default async function LoginPage() {
  const t = await getTranslations('LoginPage');

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-8">
      <h1 className="text-2xl font-semibold tracking-tight">{t('heading')}</h1>
      <LoginForm />
    </div>
  );
}
```

**Composant client** : le hook `useTranslations`, importé de `next-intl`. Exemple, [error.tsx](<../../../../apps/web/app/[locale]/error.tsx>) :

```tsx
const t = useTranslations('ErrorPage');
// ...
<h1 className="text-3xl font-semibold tracking-tight">{t('heading')}</h1>
```

Dans les deux cas, l'argument (`'LoginPage'`) est l'espace de noms, et `t('heading')` rend la phrase de `LoginPage.heading` dans la langue en cours. Le composant serveur lit le catalogue chargé par `request.ts`. Le composant client lit celui que le provider du layout lui a donné.

Si une clé manque, next-intl ne plante pas : il affiche **le nom de la clé** à la place (`LoginPage.heading`). C'est discret et laid. D'où le test du point 3.8.

### 3.6 `navigation.ts` : des liens qui gardent la langue

```ts
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);
```

Ce sont les mêmes outils que ceux de Next, mais ils **connaissent la langue**. J'écris `<Link href="/privacy">` et le lien pointe vers `/fr/privacy` sur une page française. `usePathname()` rend l'adresse **sans** le préfixe (`/privacy`).

Sans ces outils, un lien `/privacy` marcherait quand même, mais en passant par une redirection du middleware à chaque clic. Tout le site importe donc `Link` et `useRouter` depuis `@/i18n/navigation`.

### 3.7 Les catalogues

Un catalogue est un objet JSON à deux niveaux ou plus : l'espace de noms, puis les clés.

```json
"LanguageSwitcher": {
  "label": "Langue",
  "en": "English",
  "fr": "Français",
  "de": "Deutsch"
},
```

Aujourd'hui : **623 textes dans 38 espaces de noms**, les mêmes dans les trois fichiers (compté sur `main` ; ça monte à chaque fonctionnalité). Dans #26 j'en avais posé 125.

Trois formes de message (format ICU) :

| Forme | Exemple réel (`fr.json`) | Utilisation |
|---|---|---|
| Variable | `"unexpected": "Le serveur a répondu HTTP {status}"` | `t('server.unexpected', { status })` |
| Pluriel | `{count, plural, one {Série de # jour} other {Série de # jours}}, aujourd'hui compris.` | `t('streakToday', { count })` |
| Balises | `Consulte notre <privacy>politique de confidentialité</privacy> et nos <terms>conditions d'utilisation</terms>.` | `t.rich('legalSentence', { privacy: ..., terms: ... })` |

- Les **variables** et les **balises** étaient dans #26. Les **pluriels** sont arrivés après, avec les pages des autres (le premier : Bastian, #186).
- Pourquoi des balises dans une seule phrase, au lieu de coller trois morceaux ? L'ordre des mots change d'une langue à l'autre. Avec une phrase entière, le traducteur place les liens où il veut.
- Certains textes sont identiques dans les trois langues, par exemple `Layout.productName` (`Verso`). Ils viennent quand même du catalogue : la règle est « aucun texte en dur ».

### 3.8 `messages.test.ts` : aucune clé oubliée

```ts
function keyPaths(tree: MessageTree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === 'string' ? [path] : keyPaths(value, path);
  });
}

const CATALOGUES: Record<string, MessageTree> = { en, fr, de };
const referenceKeys = keyPaths(en).sort();
```

`keyPaths` aplatit un catalogue en liste de chemins : `LoginPage.heading`, `Errors.auth.invalidCredentials`... L'anglais sert de référence.

```ts
it('has exactly the same keys as en.json', () => {
  expect(keyPaths(tree).sort()).toEqual(referenceKeys);
});
```

Ce test tourne une fois par langue. Il échoue si une langue a **une clé en moins ou en trop**. Deux autres tests de #26 : `Errors` contient exactement les codes de `ERROR_CODES` (voir [error-codes.md](error-codes.md)), et aucun texte n'est vide.

Ce que le test **ne vérifie pas** : qu'un texte est bien traduit (un texte anglais copié dans `fr.json` passe), ni qu'un composant utilise une clé qui existe.

### 3.9 Le menu des langues

```tsx
<select
  value={locale}
  // replace, not push: back should not undo a language change.
  onChange={(event) => router.replace(pathname, { locale: event.target.value })}
  // ...
>
  {SUPPORTED_LOCALES.map((option) => (
    <option key={option} value={option}>
      {t(option)}
    </option>
  ))}
</select>
```

Honnêtement : **ce `<select>` est de Victor (#27)**. Ma version de #26 était une rangée de trois liens `en fr de`, faits avec `<Link href={pathname} locale={loc}>`. Victor l'a remplacée parce qu'une rangée de liens ne montre pas la langue en cours. Ensuite il a affiché le mot « Langue » sur grand écran (#64), et Endrit a ajouté l'icône et les styles pour le menu de l'en-tête (#220, voir [../../endrit/header-menu/README.md](../../endrit/header-menu/README.md)).

Ce qui reste de mon idée : `usePathname()` donne la page **sans** la langue, et on redemande **la même page** dans une autre langue. `router.replace` change l'adresse sans ajouter d'entrée dans l'historique. next-intl met aussi le cookie `NEXT_LOCALE` à jour à ce moment-là.

### 3.10 La 404 et les pages d'erreur

- **Adresse inconnue.** [[...rest]/page.tsx](<../../../../apps/web/app/[locale]/[...rest]/page.tsx>) est un « attrape-tout » : il correspond à toute adresse sous `[locale]` qu'aucune page ne prend. Il appelle juste `notFound()`. Next affiche alors [not-found.tsx](<../../../../apps/web/app/[locale]/not-found.tsx>), qui est **dans** `[locale]`, donc traduite. Sans l'attrape-tout, Next servirait sa propre 404 en anglais.
- **Page qui plante.** [error.tsx](<../../../../apps/web/app/[locale]/error.tsx>) est dans `[locale]`, sous le provider : elle peut traduire.
- **Layout qui plante.** [global-error.tsx](../../../../apps/web/app/global-error.tsx) est au-dessus de `[locale]`. Elle s'affiche quand le layout lui-même a échoué, donc quand le catalogue n'a pas pu être chargé. Lui demander une traduction planterait une seconde fois. Elle est donc **en anglais exprès**, avec ses propres `<html>` et `<body>`.

### 3.11 Langue de l'interface et langue apprise

Deux choses différentes, à ne pas confondre :

| | Langue de l'interface | Langue apprise |
|---|---|---|
| Dans l'adresse | `[locale]` | `[lang]` |
| Exemple `/fr/learn/de` | `fr` : les boutons sont en français | `de` : le cours est un cours d'allemand |
| Liste | `SUPPORTED_LOCALES` ([locale.ts](../../../../packages/shared/src/schemas/locale.ts)) | `LEARNABLE_LANGUAGES` ([language.ts](../../../../packages/shared/src/schemas/language.ts), Endrit) |

Les deux listes ont les mêmes valeurs aujourd'hui, mais ce sont deux listes séparées. Ma partie ne s'occupe que de `[locale]`.

## 4. Diagrammes

### 4.1 Séquence : une adresse sans langue

```mermaid
sequenceDiagram
  autonumber
  participant B as Navigateur
  participant M as proxy.ts (middleware)
  participant L as [locale]/layout.tsx
  participant R as i18n/request.ts
  participant P as login/page.tsx

  B->>M: GET /login (Accept-Language fr)
  M->>M: pas de préfixe, pas de cookie, en-tête fr
  M-->>B: 307 vers /fr/login
  B->>M: GET /fr/login
  M->>L: laisse passer, langue fr
  L->>L: hasLocale(fr) est vrai
  L->>R: getMessages()
  R-->>L: contenu de messages/fr.json
  L->>P: rendu dans le provider
  P->>P: getTranslations('LoginPage') puis t('heading')
  P-->>B: HTML avec lang=fr et le titre Se connecter
```

### 4.2 Décision : quelle langue ?

```mermaid
flowchart TD
  A["Requête sur une page"] --> B{"L'adresse commence par en, fr ou de ?"}
  B -->|"oui"| C["Langue de l'adresse. La page s'affiche."]
  B -->|"non"| D{"Cookie NEXT_LOCALE valide ?"}
  D -->|"oui"| E["Langue du cookie"]
  D -->|"non"| F{"Accept-Language contient en, fr ou de ?"}
  F -->|"oui"| G["Langue du navigateur"]
  F -->|"non"| H["Langue par défaut : en"]
  E --> I["Redirection 307 vers /langue/adresse"]
  G --> I
  H --> I
```

### 4.3 Décision : une adresse qui n'existe pas

```mermaid
flowchart TD
  A["GET /es/login"] --> B{"Le middleware tourne ? (pas de point, pas /api)"}
  B -->|"oui"| C["es n'est pas une langue : 307 vers /en/es/login (ou la langue du cookie)"]
  C --> D["Aucune page ne correspond : [...rest]/page.tsx"]
  D --> E["notFound() : not-found.tsx, 404 traduite"]
  B -->|"non, ex. /es/file.txt"| F["[locale] vaut es dans le layout"]
  F --> G["hasLocale est faux : notFound(), 404"]
```

## 5. Un exemple concret pas à pas

Une visiteuse, navigateur réglé en français, jamais venue. Elle tape `https://localhost/login`.

1. Le navigateur envoie `GET /login` avec `Accept-Language: fr-FR,fr`. Pas de cookie.
2. `/login` passe le `matcher` : pas de point, ne commence pas par `api` ni `healthz`. Le middleware tourne.
3. Pas de préfixe. Pas de cookie. L'en-tête dit `fr`, qui est dans `['en', 'fr', 'de']`. Langue choisie : `fr`.
4. Réponse : `307`, `Location: /fr/login`.
5. Le navigateur demande `/fr/login`. Cette fois le préfixe est là : le middleware laisse passer.
6. Next trouve `app/[locale]/(main)/login/page.tsx` avec `locale = 'fr'`.
7. Le layout : `hasLocale(['en','fr','de'], 'fr')` est vrai. `setRequestLocale('fr')`. `getMessages()` appelle `request.ts`, qui importe `messages/fr.json`.
8. La page appelle `getTranslations('LoginPage')`, puis `t('heading')` : `"Se connecter"`.
9. Le HTML part avec `<html lang="fr">` et le titre de l'onglet `Se connecter | Verso`.
10. Elle choisit **Deutsch** dans le menu. `usePathname()` vaut `/login`. `router.replace('/login', { locale: 'de' })` : l'adresse devient `/de/login`, le cookie `NEXT_LOCALE` vaut `de`.
11. Plus tard elle tape `/login` sans langue. Le cookie dit `de` et passe avant `Accept-Language` : `307` vers `/de/login`.

## 6. Les tests

Trois fichiers : [messages.test.ts](../../../../apps/web/lib/i18n/messages.test.ts) (unitaire, web), [i18n.spec.ts](../../../../e2e/tests/i18n.spec.ts) (navigateur) et [schemas.test.ts](../../../../packages/shared/src/schemas/schemas.test.ts) (unitaire, code partagé).

| Test | Ce qu'il prouve |
|---|---|
| `messages.test.ts` : `has exactly the same keys as en.json` | `fr.json` et `de.json` ont exactement les clés de `en.json`. |
| `messages.test.ts` : `translates exactly the declared error codes` | Chaque code de `ERROR_CODES` a une phrase dans `Errors`, dans chaque langue, et rien de plus. |
| `messages.test.ts` : `has no empty translation` | Aucun texte vide ou fait seulement d'espaces. |
| `messages.test.ts` : les trois autres tests | Pas à moi : succès et défis (Anaïs, #199), carte du tuteur (Victor, #237). |
| `i18n.spec.ts` : `/en`, `/fr`, `/de` `sets lang` | `<html lang>` vaut la langue de l'adresse. |
| `i18n.spec.ts` : `the tab title is translated` | Le titre de l'onglet sur `/fr/privacy` et `/de/terms`. |
| `i18n.spec.ts` : `an unsupported locale answers 404` | `/es/login` finit en 404. |
| `i18n.spec.ts` : `content follows the locale` | La page d'accueil en français et en allemand, les pages légales dans leur langue. |
| `i18n.spec.ts` : `language switcher` | Choisir `fr` change l'adresse et le texte. Le menu montre la langue en cours (ce second test est de Victor, #27). |
| `i18n.spec.ts` : `locale persistence` | Le cookie `NEXT_LOCALE` vaut `de` après `/de`. `/login` répond `307` vers `/fr/login`. Un clic dans le pied de page reste en français. |
| `schemas.test.ts` : `locale` | Au moins trois langues dans `SUPPORTED_LOCALES` (test de Victor, #2). |

Dans [routes.ts](../../../../e2e/support/routes.ts), j'ai mis `/en` devant chaque page que la suite visite. Raison : le reste des tests cherche des textes anglais. Sans préfixe, la langue dépendrait de l'`Accept-Language` de la machine qui lance les tests. Une seule adresse reste sans préfixe exprès, `/this-route-does-not-exist` : elle prouve que le middleware ajoute la langue avant la 404.

Commandes :

```sh
# Le test des catalogues (il faut d'abord compiler @ft/shared)
pnpm --filter @ft/shared run build && pnpm --filter @ft/web exec vitest run lib/i18n/messages.test.ts

# Tous les tests unitaires du web
pnpm --filter @ft/web test

# Les deux fichiers navigateur du module, pile déjà lancée, depuis le devcontainer
E2E_BASE_URL=https://caddy pnpm --filter @ft/e2e run test:e2e tests/i18n.spec.ts tests/locale.spec.ts --project=chromium

# Toute la suite navigateur
make playwright
```

## 7. Les concepts à savoir expliquer

- **Routes dynamiques de Next.js.** Un dossier `[locale]` correspond à n'importe quel premier morceau d'adresse. Next passe la valeur dans `params`. `[...rest]` (avec les trois points) correspond à **tout le reste**, quel que soit le nombre de morceaux.
- **Groupes de routes.** `(main)`, `(dashboard)`, `(messages)` : des dossiers entre parenthèses. Ils rangent les pages et leur donnent un layout, mais **n'apparaissent pas** dans l'adresse.
- **Layout.** Un composant qui entoure toutes les pages d'un dossier. Le layout racine écrit `<html>` et `<body>`.
- **Middleware (`proxy.ts`).** Du code lancé avant le rendu. Il peut rediriger, réécrire, poser des cookies. Il ne tourne que sur les adresses du `matcher`.
- **Composant serveur et composant client.** Le serveur fabrique le HTML. Un composant client est aussi envoyé au navigateur pour réagir aux clics. Le serveur lit le catalogue directement. Le client le reçoit par le provider.
- **React context / provider.** `NextIntlClientProvider` range la langue et les messages dans un contexte. `useTranslations` et `useLocale` les y lisent.
- **Redirection 307.** Temporaire, et le navigateur garde la même méthode HTTP. Temporaire est le bon mot ici : la même adresse `/login` peut mener à `/fr/login` aujourd'hui et `/de/login` demain.
- **Cookie et `Accept-Language`.** `NEXT_LOCALE` est posé par next-intl, pas par mon code. Les deux ne servent que pour une adresse sans préfixe : le cookie d'abord, l'en-tête du navigateur ensuite.
- **Format ICU.** Une syntaxe standard de messages : variables, pluriels, choix. next-intl la comprend.
- **Source unique.** `SUPPORTED_LOCALES` est lue par le routage, le menu, les schémas Zod de l'API. L'enum `Locale` de Prisma répète les trois valeurs dans [schema.prisma](../../../../apps/api/prisma/schema.prisma).

## 8. Questions possibles à la défense

**Q : Que demande le sujet pour ce module, et où est la preuve ?**
R : Quatre points : un système i18n, au moins 3 traductions complètes, un menu de langue, tout le texte traduisible. Le système : next-intl et le segment `[locale]`. Les 3 langues : `en.json`, `fr.json`, `de.json`, gardés alignés par `messages.test.ts`. Le menu : `language-switcher.tsx` dans l'en-tête. Le détail est dans [../../../modules/i18n.md](../../../modules/i18n.md).

**Q : Où est choisie la langue, et dans quel ordre ?**
R : Dans le middleware de next-intl, lancé par `proxy.ts`. D'abord le préfixe de l'adresse. Sinon le cookie `NEXT_LOCALE`. Sinon l'en-tête `Accept-Language`. Sinon l'anglais. Le profil (`User.locale`) **ne décide pas** de la langue affichée : il la suit (voir [user-locale.md](user-locale.md)).

**Q : Que se passe-t-il si j'ouvre `/` ou `/login` ?**
R : Le middleware voit qu'il n'y a pas de langue. Il répond `307` vers `/en`, `/fr` ou `/de` selon le cookie, puis le navigateur, puis le défaut. Un test le vérifie : après une visite de `/fr`, `GET /login` répond `307` avec `Location: /fr/login`.

**Q : Et `/es/login` ?**
R : `es` n'est pas une langue connue, donc pour le middleware l'adresse n'a pas de préfixe. Il redirige vers `/en/es/login`. Aucune page ne correspond, l'attrape-tout `[...rest]` appelle `notFound()`, et on voit la 404 traduite. Le test attend bien un statut 404.

**Q : Pourquoi la langue dans l'adresse, et pas seulement dans un cookie ?**
R : Un lien se partage avec sa langue. Deux onglets peuvent avoir deux langues. Le serveur sait quoi rendre sans lire de cookie. Et un moteur de recherche voit trois pages distinctes.

**Q : Pourquoi `localePrefix: 'always'` ? L'anglais pourrait rester sans préfixe.**
R : Avec `'always'`, aucune adresse n'est ambiguë et chaque lien porte sa langue. Sinon `/login` voudrait dire « anglais » et il faudrait traiter l'anglais comme un cas à part partout, y compris dans les tests.

**Q : Pourquoi next-intl et pas écrire le système à la main ?**
R : Il fallait le routage, le middleware, le chargement côté serveur, le passage au navigateur, les pluriels et les variables. next-intl fait tout ça et il est fait pour l'App Router de Next. À la main, j'aurais réécrit la même chose en moins bien testé.

**Q : Comment un composant serveur et un composant client lisent-ils une traduction ?**
R : Serveur : `const t = await getTranslations('LoginPage')`. Client : `const t = useTranslations('ErrorPage')`. Ensuite `t('heading')` dans les deux cas. Le client a les messages parce que le layout les a passés à `NextIntlClientProvider`.

**Q : Comment ajoute-t-on une clé ?**
R : On l'écrit dans `en.json`, `fr.json` et `de.json`, au même endroit, puis on appelle `t('laCle')`. Si on en oublie une, `messages.test.ts` échoue.

**Q : Comment ajoute-t-on une langue, par exemple l'espagnol ?**
R : Ajouter `'es'` à `SUPPORTED_LOCALES` : le routage, le menu et la validation suivent. Créer `messages/es.json` avec toutes les clés. Ajouter `es` dans l'objet `CATALOGUES` de `messages.test.ts`, qui est écrit à la main. Ajouter la clé `LanguageSwitcher.es` dans chaque catalogue. Ajouter `es` à l'enum `Locale` de Prisma, avec une migration. Écrire `lib/legal-content/es.ts`, sinon les pages légales retombent sur l'anglais. Le compilateur signale les autres endroits typés par `Locale`.

**Q : Comment garantis-tu qu'aucune clé ne manque ?**
R : Par un test unitaire. Il aplatit chaque catalogue en liste de chemins et compare avec l'anglais, dans les deux sens. Il tourne avec les tests unitaires. Limite : il compare les catalogues entre eux, pas avec le code. Une clé utilisée dans un composant mais absente des trois fichiers ne le fait pas échouer.

**Q : Les pluriels, comment ça marche ?**
R : Avec le format ICU dans le message : `{count, plural, one {# jour} other {# jours}}`. On appelle `t('cle', { count })`, et next-intl choisit la bonne forme selon la langue. Je précise : #26 n'avait que des variables simples. Les pluriels ont été ajoutés ensuite par les autres dans leurs pages.

**Q : Tout est-il vraiment traduit ? (piège)**
R : Non, pas tout. Quatre textes restent en anglais, listés dans [../../../modules/i18n.md](../../../modules/i18n.md) : `global-error.tsx` (exprès, le catalogue n'est pas disponible), le slogan dessiné dans l'image du logo, la réponse fixe du faux tuteur de test, et la 404 d'une adresse avec un point comme `/nope.txt`, que le middleware ne traite pas.

**Q : Le menu des langues, c'est toi qui l'as écrit ? (piège)**
R : J'ai écrit la première version dans #26 : trois liens. Victor l'a réécrite en `<select>` dans #27, et Endrit l'a adaptée au menu de l'en-tête dans #220. Le composant actuel est donc surtout le leur. Ce qui vient de moi : le fichier, le principe « même page, autre langue » avec `usePathname`, et l'espace de noms `LanguageSwitcher`.

**Q : Le cookie `NEXT_LOCALE` est-il toujours posé ? (piège)**
R : Non. C'est next-intl qui décide. Dans la version installée, il l'écrit quand un cookie existe avec une autre langue, ou quand il n'y en a pas et que la langue affichée diffère de celle que donnerait `Accept-Language`. Un navigateur anglais sur `/en` n'a pas besoin de cookie : sans lui on retombe déjà sur `en`.

**Q : Dans `/fr/learn/de`, que veulent dire `fr` et `de` ? Et les messages d'erreur, qui les traduit ?**
R : `fr` est la langue de l'interface (`[locale]`), `de` la langue du cours (`[lang]`) : deux listes séparées, ma partie gère la première. Pour les erreurs, l'API envoie un code comme `auth.invalidCredentials` et le navigateur trouve la phrase dans `Errors` : voir [error-codes.md](error-codes.md).
