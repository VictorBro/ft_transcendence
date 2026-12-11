# Les pages légales en trois langues : `/privacy` et `/terms`

> PR concernées : **#26** « feat: add i18n in English, French and German » (squash `a4ba4ef`, un seul commit d'origine, de moi) et **#205** « feat: 151 discussion window » (squash `d5119d9`, mon commit `3266105` pour la partie légale).
> Ma part : les deux pages sous `[locale]`, le dossier `lib/legal/content/`, les versions française et allemande, les tests par langue, la traduction du pied de page.
> **Pas à moi** : les pages d'origine, tout le texte anglais, `legal.ts`, `legal.test.ts` et `legal-article.tsx` sont de **Victor** (#2). `legal-footer.tsx` a été créé par **Endrit** (#20). Le texte actuel de la politique de confidentialité vient surtout d'**Endrit** (#206) : voir [../../endrit/privacy-and-tu/README.md](../../endrit/privacy-and-tu/README.md).
> Module du sujet : exigence obligatoire (pages légales), et [i18n](../../../modules/i18n.md) pour les trois langues.

## 1. À quoi ça sert

Le sujet impose deux pages. Le résumé du sujet ([summary.md](../../../subject/summary.md), partie obligatoire, III.2) dit :

> Accessible **Privacy Policy** and **Terms of Service** pages: real content, reachable (e.g. footer links). Missing, inadequate or placeholder pages = **project rejected**.

La phrase du PDF ([ft_transcendence.pdf](../../../subject/ft_transcendence.pdf), III.2) est : « The project must include accessible Privacy Policy and Terms of Service pages with relevant content. » Le PDF ajoute que ces pages sont vérifiées à l'évaluation, et qu'elles doivent :

- être faciles à atteindre depuis l'application (« e.g., footer links ») ;
- avoir un contenu qui correspond au projet ;
- ne pas être vides ni provisoires.

Et il finit par : « Missing or inadequate Privacy Policy/Terms of Service pages will result in project rejection. »

Donc : un vrai texte, et un lien depuis les pages du site. Sinon le projet est refusé.

Le site existe en anglais, français et allemand. Avant #26, les deux pages n'existaient qu'en anglais. Ma part : `/fr/privacy` affiche le texte français, `/de/terms` le texte allemand, avec **les mêmes sections dans les trois langues**.

Le mécanisme de langue (le segment `[locale]`, `next-intl`, le `Link` qui garde la langue) est expliqué dans [../i18n/README.md](../i18n/README.md).

### Mots techniques

| Mot | Explication simple |
|---|---|
| **`[locale]`** | Un morceau variable de l'URL : `/fr/privacy` donne `locale = 'fr'`. |
| **Composant serveur** | Un composant React exécuté sur le serveur. Le navigateur reçoit du HTML déjà prêt. |
| **Métadonnées** | Le titre de l'onglet et la description de la page. |
| **Ancre** | Le `#retention` à la fin d'une URL : le navigateur défile jusqu'à l'élément dont l'`id` est `retention`. |
| **Repli** (*fallback*) | Ce qu'on affiche quand la langue demandée n'a pas de texte. |

## 2. Les fichiers

| Fichier | Rôle | Auteur |
|---|---|---|
| [privacy/page.tsx](<../../../../apps/web/app/[locale]/(main)/privacy/page.tsx>), [terms/page.tsx](<../../../../apps/web/app/[locale]/(main)/terms/page.tsx>) | Les deux pages. | moi (#26), à la place des pages anglaises de Victor (#2) |
| [legal-content/index.ts](../../../../apps/web/lib/legal/content/index.ts) | Le registre : une langue donne ses deux documents. | moi (#26), inchangé depuis |
| [fr.ts](../../../../apps/web/lib/legal/content/fr.ts), [de.ts](../../../../apps/web/lib/legal/content/de.ts) | Le texte français et allemand. | créés par moi (#26), retouchés par Victor et Endrit (section 7) |
| [en.ts](../../../../apps/web/lib/legal/content/en.ts) | Le texte anglais. | Victor (#2). Dans #26, j'ai seulement déplacé le fichier. |
| [legal.ts](../../../../apps/web/lib/legal/legal.ts) | Les types, `LEGAL_MINIMUM_CHARACTERS`, trois fonctions d'aide. | Victor (#2). J'y ai déplacé les deux constantes de contact (#26). |
| [legal.test.ts](../../../../apps/web/lib/legal/legal.test.ts) | Les tests unitaires du contenu. | Victor (#2). J'ai ajouté la boucle sur les langues et le test des ancres (#26). |
| [legal-article.tsx](../../../../apps/web/components/legal/legal-article.tsx) | Le composant qui dessine un document. | Victor (#2, #27). J'ai traduit « Last updated » (#26). |
| [legal-footer.tsx](../../../../apps/web/components/legal/legal-footer.tsx) | Le pied de page avec les deux liens. | Endrit (#20). Je l'ai traduit (#26). Victor l'a simplifié (#27). |

Pourquoi des fichiers de Victor apparaissent à mon nom dans Git : #26 les a déplacés (`lib/legal/content.ts` est devenu `legal-content/en.ts`) et le squash porte mon nom. `git blame` sur `en.ts` montre encore le commit de Victor.

```mermaid
flowchart LR
  PAGE["privacy/page.tsx et terms/page.tsx"]
  IDX["legal-content/index.ts (getLegalContent)"]
  TXT["en.ts, fr.ts, de.ts"]
  LEGAL["legal.ts (types, constantes)"]
  ART["legal-article.tsx"]
  FOOT["legal-footer.tsx"]
  LAYOUT["layouts (main, dashboard, messages)"]
  TEST["legal.test.ts"]

  PAGE --> IDX
  PAGE --> ART
  IDX --> TXT
  TXT --> LEGAL
  ART --> LEGAL
  LAYOUT --> FOOT
  FOOT -->|"liens /privacy et /terms"| PAGE
  TEST --> IDX
  TEST --> LEGAL
```

## 3. Le code, morceau par morceau

### 3.1 Le texte est une donnée typée (`legal.ts`, de Victor)

```ts
export interface LegalDocument {
  // ...
  /** Fixed string, never a computed date: rendering Date.now() breaks hydration. */
  lastUpdated: string;
  intro: string;
  sections: LegalSection[];
}
```

Un document n'est pas écrit en HTML. C'est un **objet** : un titre, une introduction, une liste de sections (`id`, `heading`, `paragraphs`). Comme c'est une donnée, un test peut la mesurer et la comparer. Tout mon travail s'appuie sur ce choix de Victor.

### 3.2 Un fichier par langue, la même forme (`fr.ts`, `de.ts`)

Chaque fichier exporte les trois mêmes noms : `privacyPolicy`, `termsOfService`, `legalDocuments`. Les deux premiers sont typés `LegalDocument` : si une langue oublie un champ, TypeScript refuse de compiler.

Les `id` des sections ne sont **pas traduits**. En français, la section s'appelle « 5. Durée de conservation des données », mais son `id` reste `retention`, comme en anglais.

### 3.3 Le registre (`index.ts`, de moi)

```ts
const CATALOGUE: Partial<Record<Locale, LegalContent>> = { en, fr, de };

export const TRANSLATED_LOCALES = Object.keys(CATALOGUE) as Locale[];

export function getLegalContent(locale: Locale): LegalContent {
  return CATALOGUE[locale] ?? en;
}
```

- `CATALOGUE` associe chaque langue à son fichier. Le type `LegalContent` oblige chaque fichier à exporter les trois noms. `Partial` : une langue du site peut ne pas encore avoir de texte légal.
- `?? en` : dans ce cas, on affiche l'anglais. **Pourquoi pas une page 404 ?** Une page légale absente fait refuser le projet. Mieux vaut un vrai texte en anglais.
- `TRANSLATED_LOCALES` : les langues qui ont leur texte. Les tests parcourent cette liste : une langue ajoutée au catalogue passe automatiquement sous les mêmes tests. Aujourd'hui les trois langues sont dans le catalogue : le repli ne se déclenche pas.

### 3.4 La page (`privacy/page.tsx`, de moi)

```ts
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const { privacyPolicy } = getLegalContent(locale);

  return { title: privacyPolicy.title, description: privacyPolicy.description };
}

export default async function PrivacyPage({ params }: Props) {
  const { locale } = await params;

  return <LegalArticle doc={getLegalContent(locale).privacyPolicy} />;
}
```

La page de Victor importait `privacyPolicy` directement et exportait un `metadata` fixe. Ce n'est plus possible : le titre dépend de la langue, connue seulement au moment de la requête. J'utilise donc `generateMetadata`, que Next.js appelle avec les paramètres de l'URL. `terms/page.tsx` est identique, avec `termsOfService`.

Pas de `'use client'` : c'est un **composant serveur**. Le texte est rendu en HTML sur le serveur.

**Pourquoi le texte n'est pas dans `messages/fr.json`.** Le layout envoie tout ce catalogue au navigateur, sur chaque page. Les textes légaux font 20 à 25 ko par langue. Rangés dans `lib/legal/content/`, ils ne sont lus que par leurs deux pages (commentaire de [layout.tsx](<../../../../apps/web/app/[locale]/layout.tsx>)).

### 3.5 Le rendu et le pied de page

`LegalArticle` (de Victor) écrit un `<section id={section.id}>` par section. Ma seule modification : il est devenu `async` et lit `t('lastUpdated')` avec `getTranslations('LegalArticle')`.

`LegalFooter` (créé par Endrit) contenait une phrase anglaise en dur. Je l'ai remplacée par une seule clé de traduction :

```tsx
{t.rich('legalSentence', { privacy: link('/privacy'), terms: link('/terms') })}
```

**Pourquoi une seule phrase** et pas trois morceaux collés : l'ordre des mots autour des liens change selon la langue. J'ai aussi pris le `Link` de `@/i18n/navigation` : le lien devient `/fr/privacy` tout seul. La fonction `link(...)` est de Victor (#27). Les layouts `(main)`, `(dashboard)` et `(messages)`, plus `error.tsx` et `not-found.tsx`, affichent ce pied de page.

## 4. Diagrammes

### 4.1 Séquence : ouvrir `/fr/privacy`

```mermaid
sequenceDiagram
  autonumber
  participant B as Navigateur
  participant L as layout de locale
  participant P as PrivacyPage
  participant G as getLegalContent
  participant A as LegalArticle

  B->>L: GET /fr/privacy
  L->>L: fr est une langue connue, sinon notFound
  L->>P: params.locale = fr
  P->>G: getLegalContent(fr)
  G-->>P: les documents de fr.ts
  P->>A: doc = privacyPolicy
  A->>A: getTranslations(LegalArticle)
  A-->>B: HTML avec h1, puis une section par id
```

### 4.2 Décision : quel texte afficher ?

```mermaid
flowchart TD
  A["locale lue dans l'URL"] --> B{"La langue est dans CATALOGUE ?"}
  B -->|"oui (en, fr, de)"| C["Documents de cette langue"]
  B -->|"non"| D["Documents anglais (repli)"]
  C --> E["LegalArticle rend le document"]
  D --> E
```

## 5. Un exemple concret pas à pas

Quelqu'un ouvre le lien `/fr/privacy#retention`.

1. Next.js trouve `app/[locale]/(main)/privacy/page.tsx`, avec `locale = 'fr'`.
2. `generateMetadata` lit `getLegalContent('fr').privacyPolicy.title` : l'onglet affiche « Politique de confidentialité ».
3. `PrivacyPage` passe `privacyPolicy` de `fr.ts` à `LegalArticle`.
4. `LegalArticle` écrit le `<h1>`, la date `2026-11-20`, puis 12 sections. La cinquième est `<section id="retention">`.
5. Le navigateur défile jusqu'à cette section. Le même lien avec `/de/` ou `/en/` arrive à la même section : les `id` sont les mêmes dans les trois fichiers.

## 6. Les tests

| Test | Ce qu'il prouve | Auteur |
|---|---|---|
| [legal.test.ts](../../../../apps/web/lib/legal/legal.test.ts) : `is at least 1500 characters long`, `has no empty section`, `has a stable, unique anchor for every section`, `carries a fixed last-updated date`, `has metadata the layout can render` | Chaque document a un vrai contenu : au moins `LEGAL_MINIMUM_CHARACTERS` caractères, pas de section vide, des `id` uniques, une date fixe. | Victor ; ma boucle les lance pour les 6 documents (2 × 3 langues) |
| `keeps the English section anchors` | Les `id` des sections sont les mêmes qu'en anglais, dans le même ordre. | moi (#26) |
| [i18n.spec.ts](../../../../e2e/tests/i18n.spec.ts) : `the tab title is translated` | L'onglet de `/fr/privacy` et de `/de/terms` est traduit. | moi (#26) |
| [i18n.spec.ts](../../../../e2e/tests/i18n.spec.ts) : `legal pages render translated content, not the English fallback` | `/fr/privacy` affiche le français, pas le repli anglais. | moi (#26) |
| [legal.spec.ts](../../../../e2e/tests/legal.spec.ts) | Les deux pages répondent 200 avec au moins 1500 caractères visibles. Les deux liens sont dans le pied de page des pages listées. | Victor, Endrit ; liens `/en/...` par moi |

```sh
pnpm --filter @ft/web exec vitest run lib/legal/legal.test.ts
make playwright   # toute la suite navigateur, sur la pile déjà démarrée
```

## 7. Qui a écrit quoi dans le texte

| PR | Qui | Ce qui a changé |
|---|---|---|
| #2 | Victor | Le texte anglais d'origine : 12 sections pour la confidentialité, 11 pour les conditions. |
| #26 | moi | La traduction française et allemande de ce texte. |
| #27, #64, #189, #193, #200 | Victor | Retouches et mises à jour quand le produit changeait (amis, profils, messages...). |
| #195 | Endrit | Le statut en ligne. |
| #205 | moi | Le tuteur utilise Google Gemini : un paragraphe dans la section 4 des deux documents. Les conversations avec le tuteur ne sont plus dites « gardées douze mois ». |
| #206 | Endrit | Réécriture pour que le texte dise ce que la plateforme fait vraiment (41 lignes changées par fichier). |

**Ce qui reste de moi dans `fr.ts` et `de.ts`** (d'après `git blame`) : sur 54 paragraphes par fichier, 19 viennent encore de #26 et 2 de #205. 32 sont d'Endrit (#206), 1 de Victor (#200). Mon paragraphe Gemini de la politique de confidentialité a été réécrit par Endrit le même jour. Celui des conditions d'utilisation (« Avant chaque examen, vous pouvez interroger le tuteur... ») est encore le mien.

Les pages légales françaises disent « vous » : le passage au « tu » d'Endrit (#125, #208) concerne l'interface et les leçons, pas ces deux documents.

## 8. Les concepts à savoir expliquer

- **Route dynamique (Next.js).** Un dossier entre crochets, `[locale]`, capture un morceau de l'URL. La page le reçoit dans `params`, qu'on lit avec `await`.
- **Hydratation (React).** React compare le HTML du serveur avec ce qu'il calcule dans le navigateur. Une date calculée à chaque rendu pourrait différer : `lastUpdated` est donc une chaîne fixe.

## 9. Questions possibles à la défense

**Q : Que demande le sujet exactement ?**

R : Deux pages accessibles, politique de confidentialité et conditions d'utilisation, avec un vrai contenu et un lien visible, par exemple dans le pied de page. Sans elles, le projet est refusé.

**Q : Comment une page sait-elle quelle langue afficher ?**

R : Par l'URL. `/fr/privacy` donne `locale = 'fr'` dans `params`. La page appelle `getLegalContent('fr')`, qui renvoie les documents de `fr.ts`.

**Q : Comment êtes-vous sûrs que les trois langues ont les mêmes sections ?**

R : Deux garde-fous. Le type `LegalDocument` impose la même forme. Et le test `keeps the English section anchors` compare les `id` de chaque langue avec l'anglais.

**Q : Pourquoi ne pas traduire les `id` des sections ?**

R : Ce sont des ancres d'URL. Un lien `/en/privacy#retention` doit encore marcher quand on passe à `/fr/privacy#retention`.

**Q : Que se passe-t-il pour une langue sans texte légal ?**

R : `getLegalContent` renvoie l'anglais (`?? en`). Une page légale manquante fait refuser le projet, donc on préfère un vrai texte dans une autre langue. Un test e2e vérifie que le français et l'allemand ne tombent pas dans ce repli.

**Q : Pourquoi `generateMetadata` et pas `export const metadata` ?**

R : Le titre fait partie du document traduit. Il dépend de la langue, connue seulement à la requête.

**Q : Tu as écrit la politique de confidentialité ?** (piège)

R : Non. Le texte anglais est de Victor. J'ai fait la traduction française et allemande (#26) et ajouté la mention de Gemini (#205). Endrit a ensuite réécrit une grande partie du texte (#206). Ma part, c'est surtout la structure : un fichier par langue, le registre, les pages, les tests par langue.

**Q : Le texte a-t-il été relu par un juriste ?** (piège)

R : Non, c'est un projet d'école. Les adresses de contact sont sur le domaine réservé `.example` (constantes `PRIVACY_CONTACT_EMAIL` et `LEGAL_CONTACT_EMAIL` de `legal.ts`). Le commentaire du fichier dit de les remplacer avant une vraie mise en ligne.
