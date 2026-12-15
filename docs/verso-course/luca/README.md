# Mon code — sommaire

Un dossier par partie du code où j'ai travaillé. Chaque dossier dit à quoi sert le code, quels fichiers il couvre et qui les a écrits, comment le code tourne morceau par morceau, avec des diagrammes mermaid, un exemple concret pas à pas, les tests et une section « Questions possibles à la défense ».

La liste complète des fichiers que j'ai touchés est dans [docs/code-ownership.md](../../code-ownership.md), section « Luca (`luca-mattei`) ». Mon parcours en chiffres est dans [ma-trace.md](ma-trace.md). Les modules réclamés à l'évaluation sont dans [docs/modules/](../../modules/README.md).

## Ordre de lecture conseillé

Les parties qui comptent le plus pour la défense sont en premier : le tuteur LLM et l'internationalisation sont les deux modules que je porte presque seul.

| # | Dossier | Code | PR |
| - | ------- | ---- | -- |
| 1 | [discussion-api/](discussion-api/README.md) — le tuteur LLM côté API : la route, le flux SSE, Gemini en streaming, les limites, le prompt (**priorité**) | `apps/api/src/lessons/discussion*.ts`, `event-stream.ts`, `apps/api/src/llm/` | #201, #241 |
| 2 | [discussion-web/](discussion-web/README.md) — la fenêtre de discussion dans le navigateur : lire le flux, arrêter, traduire les erreurs | `apps/web/lib/lesson/discussion-client.ts`, `components/lesson/discussion.tsx` | #205, #241 |
| 3 | [i18n/](i18n/README.md) — tout le site en anglais, français et allemand, la langue dans l'adresse (**priorité**) | `apps/web/i18n/`, `proxy.ts`, `app/[locale]/`, `messages/` | #26, #212 |
| 4 | [all-lessons/](all-lessons/README.md) — la page « toutes les leçons » : recherche, filtres, tri, groupes, pages, chaque vue est une URL | `app/[locale]/(dashboard)/learn/[lang]/lessons/`, `lib/lesson/list.ts` | #196, #227, #228 |
| 5 | [finish-lesson/](finish-lesson/README.md) — finir une leçon, atteindre l'objectif quotidien, garder le streak | `apps/api/src/lessons/goal.ts`, `lessons.service.ts`, `courses.service.ts` | #141 |
| 6 | [lesson-tables/](lesson-tables/README.md) — les tables des leçons, leur migration, le seed lancé sur chaque pile | `apps/api/prisma/` (migration `add_lessons`, `schema.prisma`, `seed.ts`) | #123 |
| 7 | [time-zone/](time-zone/README.md) — le fuseau horaire de l'apprenant : « aujourd'hui » dépend d'où on est | `components/sync/time-zone-sync.tsx`, `packages/shared/src/schemas/user.ts`, migration `add_user_time_zone` | #109 |
| 8 | [onboarding/](onboarding/README.md) — l'onboarding côté web : choisir une langue, un objectif et un niveau | `app/[locale]/(main)/onboarding/`, `lib/courses/onboarding.ts`, `lib/courses/courses-client.ts` | #67 |
| 9 | [shared-contracts/](shared-contracts/README.md) — les contrats des cours et du placement, partagés entre le web et l'API | `packages/shared/src/schemas/course.ts`, `placement.ts` | #59 |
| 10 | [phone-layout/](phone-layout/README.md) — la mise en page pour téléphone, et le test qui vérifie chaque page à 360 px | `e2e/support/layout.ts`, `e2e/tests/layout.spec.ts`, `components/shell/shell.tsx` | #75 |
| 11 | [legal-pages/](legal-pages/README.md) — les pages de confidentialité et de conditions, en trois langues | `apps/web/lib/legal/content/`, `app/[locale]/(main)/privacy/`, `terms/` | #26, #205 |

Beaucoup de ce code a été retouché depuis par l'équipe. Les dossiers 5, 9 et 10 ont une section « Ce qui reste de mon code », et le dossier 6 une section « Ce que #123 a posé, et ce qu'il en reste ». Les autres le disent fichier par fichier, dans leur tableau des fichiers.

## Fichiers par dossier

- **discussion-api/** : [README](discussion-api/README.md) · [stream](discussion-api/stream.md) · [limits-and-prompt](discussion-api/limits-and-prompt.md)
- **discussion-web/** : [README](discussion-web/README.md) · [component](discussion-web/component.md) · [tests](discussion-web/tests.md) · [concepts](discussion-web/concepts.md)
- **i18n/** : [README](i18n/README.md) · [error-codes](i18n/error-codes.md) · [user-locale](i18n/user-locale.md)
- **all-lessons/** : [README](all-lessons/README.md) · [live-form](all-lessons/live-form.md) · [tests](all-lessons/tests.md) · [concepts](all-lessons/concepts.md)
- **finish-lesson/** : [README](finish-lesson/README.md) · [concepts](finish-lesson/concepts.md)
- **lesson-tables/** : [README](lesson-tables/README.md)
- **time-zone/** : [README](time-zone/README.md)
- **onboarding/** : [README](onboarding/README.md)
- **shared-contracts/** : [README](shared-contracts/README.md)
- **phone-layout/** : [README](phone-layout/README.md)
- **legal-pages/** : [README](legal-pages/README.md)

## Ce que je n'ai pas mis dans un dossier

Ces fichiers sont dans ma section de `code-ownership.md`, sans dossier à eux :

| Fichiers | Pourquoi |
| -------- | -------- |
| `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `apps/web/package.json` | Écrits par pnpm quand #26 a ajouté `next-intl`. La dépendance est expliquée dans [i18n/](i18n/README.md). |
| `.env.example`, `compose.yml`, `compose.deploy.yml`, `.github/workflows/ci.yml`, `Makefile`, `apps/api/vitest.config.e2e.mts` | Une variable ou une ligne venue avec une fonctionnalité. Chacune est citée dans le dossier de cette fonctionnalité ([discussion-api/](discussion-api/README.md), [lesson-tables/](lesson-tables/README.md), [finish-lesson/](finish-lesson/README.md), [discussion-web/](discussion-web/README.md)). |
| `README.md`, `docs/operations/deployment.md`, `docs/operations/monitoring.md`, `apps/api/src/llm/GEMINI_PROVIDER.md` | De la documentation mise à jour avec le code, pas du code. |
| `apps/web/app/healthz/route.ts`, `healthz/upstream/route.ts` | #26 les a seulement déplacés hors du groupe `(main)`, sans changer une ligne (`R100` dans `git show --name-status a4ba4efe`). |
| Les pages de connexion, d'inscription, de profil et de 2FA sous `app/[locale]/(main)/` | #26 les a déplacées sous `[locale]` et a traduit leurs textes. Le mécanisme est dans [i18n/](i18n/README.md) ; les pages elles-mêmes ne sont pas à moi. |
| `apps/web/components/shell/header-nav.tsx`, `shell.tsx`, `app/[locale]/not-found.tsx`, `e2e/tests/dashboard.spec.ts` pour #225 | Le lien du logo vers `/learn` (#224) : une petite correction, fusionnée après le calcul de `code-ownership.md`. |

## Comment tout s'enchaîne

```mermaid
flowchart LR
  subgraph WEB["Navigateur et Next.js (apps/web)"]
    I18N["i18n : la langue dans l'adresse, les catalogues"]
    LEGAL["legal-pages"]
    ONB["onboarding"]
    ALL["all-lessons"]
    DWEB["discussion-web"]
    TZS["time-zone : TimeZoneSync"]
  end

  subgraph SHARED["packages/shared"]
    CONTRACTS["shared-contracts : course.ts, placement.ts"]
  end

  subgraph API["NestJS (apps/api)"]
    COURSES["API des cours (Anaïs)"]
    LESSONS["API des leçons et recherche (Endrit)"]
    ATT["tentatives de leçon (Anaïs)"]
    FIN["finish-lesson : applyFinish, goal.ts"]
    DAPI["discussion-api : route SSE, limites, prompt"]
    USERS["PATCH /api/users/me (Victor)"]
  end

  subgraph DATA["Données"]
    TABLES["lesson-tables : Lesson, LessonResult"]
    USER["User : timeZone, locale"]
    REDIS[("Redis")]
    GEMINI["Gemini"]
  end

  PHONE["phone-layout : test à 360 px"]
  PLAYER["lecteur de leçon (Bastian)"]

  I18N -->|"traduit chaque page"| ONB
  I18N -->|"traduit chaque page"| ALL
  I18N -->|"traduit chaque page"| LEGAL
  I18N -->|"LocaleSync"| USERS
  TZS -->|"envoie le fuseau du navigateur"| USERS
  USERS --> USER
  CONTRACTS -->|"valide et type"| ONB
  CONTRACTS -->|"valide et type"| COURSES
  ONB -->|"POST /api/courses"| COURSES
  ALL -->|"GET /api/courses/:lang/lessons"| LESSONS
  LESSONS --> TABLES
  PLAYER -->|"page de discussion"| DWEB
  PLAYER -->|"POST .../attempt/pages/:index"| ATT
  ATT -->|"quand la tentative est finie"| FIN
  FIN --> TABLES
  USER -->|"timeZone : quel jour on est"| FIN
  DWEB -->|"POST .../discussion, réponse en SSE"| DAPI
  USER -->|"locale : langue de la réponse"| DAPI
  DAPI -->|"trois compteurs"| REDIS
  DAPI -->|"streamText"| GEMINI
  PHONE -.->|"ouvre chaque page"| WEB
```

Lecture du diagramme :

- **La langue** ([i18n/](i18n/README.md)) est sous toutes les pages, y compris les pages légales. `LocaleSync` la range aussi dans `User.locale`, et c'est là que le tuteur lit dans quelle langue répondre.
- **Le fuseau** ([time-zone/](time-zone/README.md)) est rangé dans `User.timeZone`. Il sert à décider quel jour on est quand une leçon se finit ([finish-lesson/](finish-lesson/README.md)).
- **Les contrats** ([shared-contracts/](shared-contracts/README.md)) sont lus des deux côtés : par la page d'onboarding et par l'API des cours d'Anaïs.
- **Les tables** ([lesson-tables/](lesson-tables/README.md)) sont lues par l'API des leçons d'Endrit, que ma page [all-lessons/](all-lessons/README.md) appelle, et écrites à la fin d'une leçon.
- **Le tuteur** va du navigateur ([discussion-web/](discussion-web/README.md)) à Gemini en passant par ma route ([discussion-api/](discussion-api/README.md)). La page de discussion est une page du lecteur de leçon de Bastian.
- **Le test de mise en page** ([phone-layout/](phone-layout/README.md)) ne fait partie d'aucun parcours : il ouvre chaque page du site à 360 px de large et vérifie qu'elle ne déborde pas.
