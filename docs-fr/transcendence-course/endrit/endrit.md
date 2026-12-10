# Endrit : les modules à lire, dans l'ordre

Classés selon ce qu'un évaluateur peut me demander d'expliquer : d'abord ce que j'ai construit moi-même, ensuite mes contributions partielles.

## 1. Urgent : ce que j'ai construit en grande partie

- [ ] **[llm-interface.md](llm-interface.md)** : ma plus grosse contribution, sur un module Major. La première couche LLM : abstraction des providers, fixture, Gemini, réapprovisionnement des questions (Zod sur les questions générées, stream du tuteur, métriques).



- [ ] **[advanced-search.md](advanced-search.md)** : tout le côté API (`searchLessons`, filtres, tri, pagination, « ae/oe/ue », Swagger). Je dois pouvoir dérouler le code ligne par ligne.
- [ ] **[websockets.md](websockets.md)** : le statut en ligne (`PresenceService`, compteurs Redis, délai de grâce). À lire avant [user-management.md](user-management.md) et [user-interaction.md](user-interaction.md), qui reprennent la même fonctionnalité vue côté utilisateur. Une seule compréhension pour trois modules Major.

## 2. Ensuite : des contributions plus ciblées

- [ ] **[framework.md](framework.md)**, avec **[i18n.md](i18n.md)** : le contrat des codes d'erreur (`ErrorCodeFilter`, pipe de validation). L'API envoie un code, le navigateur le traduit.
- [ ] **[orm.md](orm.md)** : le seed. Court, et « comment la base se remplit » revient souvent.
- [ ] **[two-factor-auth.md](two-factor-auth.md)** : mes PRs #216 à #219. Mon [README du throttler](../transcendence-course/endrit/throttler/README.md) couvre déjà le rate limit de la 2FA.

## 3. Pour finir : des retouches

- [ ] [custom-ci-cd.md](custom-ci-cd.md) et [custom-cloud-deploy.md](custom-cloud-deploy.md) : variables d'environnement et réglages de déploiement. [comment-marchent-les-tests.md](../comment-marchent-les-tests.md) aide pour la CI.
- [ ] [ssr.md](ssr.md) et [browsers.md](browsers.md) : une PR chacun. Connaître ma contribution suffit, pas tout le module.

## Comment lire chaque module

Tous suivent le plan de [\_template.md](_template.md) :

1. « Ce que demande le sujet » et « ce qu'on a construit ».
2. Les fichiers de code cités pour ma partie.
3. « Comment le montrer » : ce que je ferai devant l'évaluateur.

## Antisèche : pipe de validation et `ErrorCodeFilter`

- **`CodeValidationPipe`** vérifie ce qui **entre** : avant le contrôleur, Zod valide le body et les paramètres. Si c'est faux, on renvoie un 400 avec un code (`request.invalid`).
- **`ErrorCodeFilter`** vérifie ce qui **sort** : c'est le dernier filet. Toute erreur dont le message n'est pas un code connu en reçoit un. Il rattrape ce que le pipe ne voit pas : JSON invalide, body de plus de 100 kB, route inconnue, crash.
- En résumé : le pipe trie à l'entrée, le filtre fait parler toutes les erreurs en codes que le front traduit. Les deux sont enregistrés dans [app.setup.ts](../../../apps/api/src/app.setup.ts).

**Pourquoi seulement 3 codes de secours ?** Le filtre ne voit que les erreurs d'Express ou de Nest : nos propres `throw` ont déjà leur code. Il choisit donc d'après le statut :

- 400 → `request.invalid` : le body n'est pas du JSON.
- 413 → `request.tooLarge` : body trop gros. L'utilisateur peut agir en envoyant moins.
- Tout le reste (404, 500…) → `server.unexpected` : la traduction affiche le statut lu dans la réponse.

On ne crée un code que si l'utilisateur doit voir un message différent.
