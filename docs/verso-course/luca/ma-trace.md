# Ma trace dans Verso — Luca (luca-mattei)

> Les chiffres de ce fichier se refont : la commande est à côté, ou le chiffre vient de
> [docs/code-ownership.md](../../code-ownership.md), qui donne sa méthode de calcul.
> `code-ownership.md` s'arrête à la PR #215 (2026-11-26). Mes PR fusionnées après sont listées à part,
> en [section 3](#3-mes-pr-après-215).
> Identités Git : `luca-mattei`, `lumattei` et `Luca Mattei` (même personne).

## 1. En chiffres

| Indicateur | Valeur | Comment le refaire |
| --- | ---: | --- |
| PR fusionnées sur `main` que j'ai ouvertes, jusqu'à #215 | 11 | `gh pr list --repo VictorBro/ft_transcendence --author luca-mattei --state merged --base main --limit 300 --search 'merged:<=2026-11-26T18:01:41Z' --json number --jq length` |
| Période (première et dernière de ces PR) | 2026-09-07 → 2026-11-22 | la même commande avec `--json number,mergedAt` |
| PR des autres où j'ai écrit des commits | 0 | [docs/code-ownership.md](../../code-ownership.md), « En un coup d'œil », colonne « PR (a aidé) » |
| Fichiers touchés (créés ou modifiés, même d'une ligne) | 170 | [docs/code-ownership.md](../../code-ownership.md), « En un coup d'œil » |
| … dont code (`apps`, `packages`, `e2e`) | 159 | idem |
| PR fusionnées sur `main` que j'ai ouvertes, en tout | 15 | la première commande sans `--search` (compté le 2026-11-30) |

« Touché » veut dire créé ou modifié, même d'une ligne. Ce n'est pas une part de lignes : beaucoup de
ces fichiers sont surtout le travail de quelqu'un d'autre. Chaque dossier dit, fichier par fichier,
ce qui est à moi.

Mon rôle en une phrase : **je porte l'internationalisation et le tuteur LLM en streaming**, et j'ai
construit la page « toutes les leçons », plus plusieurs pièces du parcours de l'apprenant : les
contrats partagés des cours, l'onboarding côté web, la mise en page pour téléphone, le fuseau
horaire, les tables des leçons et la fin d'une leçon avec l'objectif quotidien et le streak.

## 2. Mes PR, une par une

Les lignes viennent de `git show --shortstat <squash>` : ce sont les lignes du commit de fusion, pas
celles qui restent aujourd'hui.

| Fusion | PR | Squash | Ce que j'ai fait | Fichiers | Lignes + / − | Dossier |
| --- | --- | --- | --- | ---: | ---: | --- |
| 09-07 | #26 | `a4ba4efe` | Tout le site en anglais, français et allemand | 87 | 2 628 / 538 | [i18n/](i18n/README.md), [legal-pages/](legal-pages/README.md) |
| 09-18 | #59 | `694673fa` | Les contrats des cours et du placement dans `@ft/shared` | 8 | 180 / 0 | [shared-contracts/](shared-contracts/README.md) |
| 09-22 | #67 | `2a8e485e` | L'onboarding côté web : choisir une langue et un niveau | 17 | 1 093 / 3 | [onboarding/](onboarding/README.md) |
| 09-26 | #75 | `78cf1a1d` | La mise en page pour les écrans de téléphone, et son test | 22 | 256 / 59 | [phone-layout/](phone-layout/README.md) |
| 10-06 | #109 | `f8736f66` | Le fuseau horaire de l'apprenant | 19 | 383 / 110 | [time-zone/](time-zone/README.md) |
| 10-08 | #123 | `c3b46826` | Les tables des leçons, et le seed des leçons sur chaque pile | 7 | 477 / 14 | [lesson-tables/](lesson-tables/README.md) |
| 10-21 | #141 | `603d286a` | Finir une leçon, atteindre l'objectif quotidien, garder le streak | 14 | 861 / 56 | [finish-lesson/](finish-lesson/README.md) |
| 11-16 | #196 | `7d26dc5` | La page « toutes les leçons » | 21 | 2 088 / 57 | [all-lessons/](all-lessons/README.md) |
| 11-18 | #201 | `5421cb8` | La discussion de leçon côté API : le tuteur LLM en streaming | 38 | 2 655 / 55 | [discussion-api/](discussion-api/README.md) |
| 11-20 | #205 | `d5119d9` | La fenêtre de discussion dans le navigateur | 17 | 844 / 40 | [discussion-web/](discussion-web/README.md) |
| 11-22 | #212 | `e0ba88c` | La langue de l'interface rangée dans `User.locale` | 3 | 165 / 0 | [i18n/](i18n/README.md) |

Pour refaire une ligne : `git log main --format='%h %ad %s' --date=short --grep='(#201)$'` donne le
squash, puis `git show --shortstat --format= 5421cb8` donne les fichiers et les lignes.

### Qui d'autre a écrit dans mes PR

Les PR sont squashées : le commit sur `main` porte mon nom, même quand un coéquipier a écrit un commit
dedans. Les commits d'origine se relisent avec
`git fetch origin '+refs/pull/*/head:refs/pr/*'`, puis
`git log --no-merges --format='%h %an %s' refs/pr/<N> --not <squash>^`.

| PR | Commits d'origine | Ce qui n'est pas à moi |
| --- | --- | --- |
| #59 | 2 de moi, 1 de Victor | `4160d1f` « test(shared): assert the placement question shape, not one parse » : touche `placement.ts` et `schemas.test.ts` |
| #67 | 9 de moi, 1 de Victor | `efe02d68` « feat(web): the course starts one level above the learner » : touche `choose-level.tsx`, `level-ladder.tsx`, `page.tsx`, `lib/courses/onboarding.ts` et son test, les trois catalogues, `onboarding.spec.ts` |
| les neuf autres | tous de moi | — |

## 3. Mes PR après #215

Elles ne sont pas dans `code-ownership.md`. Leurs commits d'origine sont tous de moi.

| Fusion | PR | Squash | Ce que j'ai fait | Dossier |
| --- | --- | --- | --- | --- |
| 11-26 | #225 | `c92cad2` | Le logo renvoie un utilisateur connecté vers `/learn` depuis toutes les pages (#224) | — |
| 11-27 | #227 | `072f382` | Corrections des filtres de la page « toutes les leçons » (#223) | [all-lessons/](all-lessons/README.md) |
| 11-27 | #228 | `2ca5f07` | La vue d'un lien est le point de départ du prochain changement de filtre (#226) | [all-lessons/](all-lessons/README.md) |
| 11-29 | #241 | `3bf32c1` | La réponse du tuteur peut aller jusqu'à 10 000 tokens de sortie (#239) | [discussion-api/](discussion-api/README.md), [discussion-web/](discussion-web/README.md) |

## 4. Mes zones du repo

La liste complète, dossier par dossier, est dans [docs/code-ownership.md](../../code-ownership.md),
section « Luca (`luca-mattei`) ». Les zones où mon code est le plus présent :

- **`apps/web/i18n/`, `apps/web/messages/`, `apps/web/proxy.ts`, `apps/web/app/[locale]/`** : la langue
  de l'interface (#26, #212).
- **`apps/api/src/lessons/discussion*.ts`, `event-stream.ts`** et le streaming dans
  **`apps/api/src/llm/`** : le tuteur côté API (#201, #241).
- **`apps/web/lib/lesson/discussion-client.ts`, `apps/web/components/lesson/discussion.tsx`** : le tuteur
  côté navigateur (#205).
- **`apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/`, `apps/web/lib/lesson/list.ts`** : la page
  « toutes les leçons » (#196, #227, #228).
- **`apps/web/app/[locale]/(main)/onboarding/`, `apps/web/lib/courses/onboarding.ts`,
  `apps/web/lib/courses/courses-client.ts`** : l'onboarding (#67).
- **`apps/api/src/lessons/goal.ts`** et la fin de leçon (#141) ; **`apps/api/prisma/`** : les
  migrations `add_user_time_zone` (#109) et `add_lessons` (#123).
- **`e2e/tests/`** : `i18n.spec.ts`, `locale.spec.ts`, `layout.spec.ts`, `onboarding.spec.ts`,
  `time-zone.spec.ts`, `lessons.spec.ts`, `discussion.spec.ts`.

## 5. Les modules du sujet où j'ai une part

Chaque fichier de [docs/modules/](../../modules/README.md) finit par un tableau « qui a construit
quoi ». Ce qui suit en est le résumé pour moi.

| Module | Type | Ma part | Dossier |
| --- | --- | --- | --- |
| [Internationalisation, 3 langues](../../modules/i18n.md) | Minor | Le module en entier (#26, #212) | [i18n/](i18n/README.md) |
| [Interface LLM complète](../../modules/llm-interface.md) | Major | Le tuteur de bout en bout, API et navigateur (#201, #205, #212). La génération de questions est d'Endrit | [discussion-api/](discussion-api/README.md), [discussion-web/](discussion-web/README.md) |
| [Recherche avancée](../../modules/advanced-search.md) | Minor | La page « toutes les leçons » et ses tests (#196). L'API de recherche est d'Endrit | [all-lessons/](all-lessons/README.md) |
| [Rendu côté serveur](../../modules/ssr.md) | Minor | Le layout racine sous `[locale]` (#26), et la page « toutes les leçons » en formulaire GET (#196) | [i18n/](i18n/README.md), [all-lessons/](all-lessons/README.md) |
| [ORM](../../modules/orm.md) | Minor | La colonne du fuseau, les tables des leçons, `lockCourse` et son verrou `FOR UPDATE` (#109, #123, #141) | [time-zone/](time-zone/README.md), [lesson-tables/](lesson-tables/README.md), [finish-lesson/](finish-lesson/README.md) |
| [Gestion des utilisateurs](../../modules/user-management.md) | Major | Le fuseau et la langue de l'interface enregistrés sur l'utilisateur ; la page de profil sur téléphone (#109, #212, #75) | [time-zone/](time-zone/README.md), [i18n/](i18n/README.md), [phone-layout/](phone-layout/README.md) |
| [Monitoring](../../modules/monitoring.md) | Major | La métrique `ft_llm_discussion_limited_total` et son panneau Grafana (#201) | [discussion-api/](discussion-api/README.md) |
| [2 navigateurs de plus](../../modules/browsers.md) | Minor | Mes tests navigateur tournent sur les trois moteurs (#196, #205) | [all-lessons/](all-lessons/README.md), [discussion-web/](discussion-web/README.md) |
| [2FA](../../modules/two-factor-auth.md) | Minor | Les pages de connexion et de 2FA déplacées sous `[locale]` et traduites ; le service renvoie des codes d'erreur (#26) | [i18n/](i18n/README.md) |
| [Framework](../../modules/framework.md) | Major | Des fonctionnalités construites sur Next.js et NestJS | tous |
| [CI/CD](../../modules/custom-ci-cd.md), [déploiement cloud](../../modules/custom-cloud-deploy.md) | — | De petits changements venus avec mes fonctionnalités : une variable dans `ci.yml`, l'étape de seed du service `migrate`, les limites de la discussion passées à l'API (#123, #141, #201) | [lesson-tables/](lesson-tables/README.md), [discussion-api/](discussion-api/README.md) |

## 6. Attention : ce que je ne dois pas présenter comme à moi

Le détail, avec les commits, est dans le tableau des fichiers de chaque dossier. Ce qui suit est la
liste courte à avoir en tête.

**Du code des autres, dans mes PR ou autour de mon code**

- **#59** ([shared-contracts/](shared-contracts/README.md)) : seuls `CourseSchema`, `StartCourseSchema` et
  `PLACEMENT_ROUNDS` sont encore tels que je les ai écrits. Les autres schémas ont été réécrits ou
  ajoutés par Victor, Endrit, Bastian et Anaïs. Les codes d'erreur dans les schémas et le pipe qui
  renvoie un 400 avec un tableau de codes sont d'Endrit (#126).
- **#67** ([onboarding/](onboarding/README.md)) : la règle « le cours commence un niveau au-dessus » est
  le commit `efe02d68` de Victor. Les redirections vers `/onboarding` et le paramètre `?lang=` sont de
  Victor (#99). `level-ladder.tsx` a été supprimé dans #104.
- **#26** ([i18n/](i18n/README.md), [legal-pages/](legal-pages/README.md)) : `locale.ts` et la colonne
  `User.locale` sont de Victor (#2, #3). Le menu des langues actuel (un `<select>`) est sa réécriture
  (#27) de mes trois liens. Le filtre global qui met un code dans chaque erreur est d'Endrit (#126).
  Pour les pages légales : `legal.ts`, `legal-article.tsx` et tout le texte anglais sont de Victor (#2),
  et la politique de confidentialité a été en grande partie réécrite par Endrit (#206).
- **#109** ([time-zone/](time-zone/README.md)) : la route `PATCH /api/users/me` et `updateProfile` sont de
  Victor (#5). Le calcul du jour local (`localDay`, `courseDay`) est d'Anaïs (#120).
- **#196** ([all-lessons/](all-lessons/README.md)) : l'API de recherche est d'Endrit (#128).
  `LessonQuerySchema`, `LessonPageSchema` et `LESSONS_PAGE_SIZE` sont de Bastian (#103).
- **#201** ([discussion-api/](discussion-api/README.md)) : l'interface `LlmProvider`, `generateStructured`
  et la factory sont d'Endrit (#69) et de Victor. Dans #237, Victor a ajouté `check()`, `errorCode` et
  le code `llm.quotaExhausted`, et il a monté mes limites par défaut de 2, 60 et 5 à 5, 150 et 10.
- **#205** ([discussion-web/](discussion-web/README.md)) : le rendu Markdown de la réponse (`TutorAnswer`)
  est d'Endrit (#214). `isThinking`, les trois points d'attente et le garde-fou `E2E_REAL_LLM` sont de
  Victor (#237). Le lecteur de leçon est de Bastian.

**Mon code qui a été remplacé ou déplacé depuis**

- **#141** ([finish-lesson/](finish-lesson/README.md)) : ma route `PUT .../lessons/:id/result`, ses DTO et
  `lesson-stub.guard.ts` ont été supprimés par Anaïs dans #190. Une leçon se finit aujourd'hui par les
  tentatives d'Anaïs. Le corps de mon `finish` vit dans `applyFinish`, et `goal.ts` est presque intact.
- **#123** ([lesson-tables/](lesson-tables/README.md)) : la migration n'a jamais changé. La première
  moitié de `seedLessons` a été réécrite par Endrit (#140, #142) ; la seconde (comparer, n'écrire que
  ce qui a changé, la transaction) est encore la mienne.
- **#75** ([phone-layout/](phone-layout/README.md)) : une partie de mes corrections a disparu avec les
  pages et l'en-tête refaits par Victor et Endrit (#220). Le test, lui, tourne toujours.

**Les `Co-authored-by` de mes squash**

Plusieurs de mes squash portent `Co-authored-by: EA`, `VYAntares` ou `VictorBro` (par exemple #26,
#109, #123, #141, #212). Dans les commits d'origine, ces personnes n'ont que des fusions de `main` dans
ma branche, pas de code. Les seuls commits de code d'un autre dans mes PR sont les deux de Victor
de la section 2.

## 7. Ce que je dois savoir expliquer

1. **SSE** : pourquoi un flux d'événements et pas un WebSocket ni une seule réponse JSON, et pourquoi
   une erreur est un statut HTTP avant le 200 et un événement après ([discussion-api/](discussion-api/README.md)).
2. **`event-stream.ts`** ligne par ligne : les en-têtes, `flushHeaders`, le heartbeat, le client qui
   part et l'appel au LLM qu'on annule ([stream.md](discussion-api/stream.md)).
3. **Gemini en streaming** : un paquet réseau n'est pas un événement, il faut un tampon
   ([stream.md](discussion-api/stream.md)). La même idée côté navigateur avec `fetch` et un `reader`
   ([discussion-web/](discussion-web/README.md)).
4. **Les trois limites dans Redis**, leur ordre, et le prompt système avec sa défense contre
   l'injection ([limits-and-prompt.md](discussion-api/limits-and-prompt.md)).
5. **L'injection de dépendances** : trois providers derrière `LLM_PROVIDER`, et des tests qui ne
   paient jamais Gemini ([stream.md](discussion-api/stream.md)).
6. **L'i18n** : où la langue est choisie et dans quel ordre, le segment `[locale]`, composant serveur
   et composant client, le test qui garde les trois catalogues alignés ([i18n/](i18n/README.md)).
7. **Des codes d'erreur plutôt que des phrases** : ce que #26 a posé, ce qu'Endrit a généralisé
   ([error-codes.md](i18n/error-codes.md)).
8. **L'état dans l'URL** : un formulaire `GET` rendu par le serveur, qui marche sans JavaScript, et ce
   que `LiveForm` ajoute ([all-lessons/](all-lessons/README.md)).
9. **Le rendu côté serveur** : ce qu'une page démontre pour le module SSR, et comment le serveur Next
   appelle l'API avec le cookie de l'utilisateur ([all-lessons/](all-lessons/README.md)).
10. **Transaction et verrou de ligne** : ce qui se passe quand deux requêtes finissent une leçon en
    même temps ([finish-lesson/](finish-lesson/README.md)).
11. **Migration, clé étrangère, index, contrainte d'unicité**, sur mes vraies tables, et un seed qu'on
    peut relancer ([lesson-tables/](lesson-tables/README.md)).
12. **Le fuseau horaire** : un nom IANA et pas un décalage, UTC en base, l'heure locale pour décider de
    « aujourd'hui » ([time-zone/](time-zone/README.md)).
13. **Un contrat partagé** : un schéma Zod valide à l'exécution et donne le type TypeScript, des deux
    côtés ([shared-contracts/](shared-contracts/README.md)).
14. **L'étape déduite de la base**, pas gardée en mémoire : pourquoi recharger la page d'onboarding ne
    casse rien ([onboarding/](onboarding/README.md)).
15. **Un critère du sujet devenu un test** : comment on prouve qu'une page ne déborde pas à 360 px
    ([phone-layout/](phone-layout/README.md)).
