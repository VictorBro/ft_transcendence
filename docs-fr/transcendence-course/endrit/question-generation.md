**`restock`** : l'entrée, appelée à chaque tirage du placement. Elle s'arrête s'il reste assez de questions (`stocked`), si un restock de cette cellule tourne déjà (`busy`) ou si la cellule est en pause (`cooling`). Sinon elle lance `fill`.

**`fill`** : le restock lui-même. Elle génère, lit les questions déjà en base, garde les nouvelles et les enregistre. Si une erreur survient ou s'il n'y a rien de nouveau, la cellule est mise en pause 10 min. Elle ne rejette jamais.

**`generate`** : demande un lot de questions au LLM via `generateStructured`, avec le prompt et le schéma Zod de la catégorie. Une erreur retryable donne droit à un second essai.

**`buildQuestionBatchPrompt`** : construit les deux messages du lot : `system` (la tâche, les règles, la référence CEFR, la calibration, la check-list) et `user` (la demande).

**`categoryBrief`** : la partie du prompt qui change selon la catégorie (grammar, vocabulary, reading) : combien de questions, les règles, la calibration, la demande.

**`freshItems`** : garde les questions générées qui ne sont ni déjà dans la cellule, ni en double dans le lot.

**`itemKey`** : le texte qui identifie une question (passage + question, normalisés), pour repérer les doublons.

**`normalise`** : enlève les espaces aux bouts, passe en minuscules, réduit les espaces multiples. « Je  mange » = « je mange ».

**`toRows`** : transforme les questions en lignes pour `createMany` : la question + la cellule + `sourceId: null` + le temps limite tiré de `TIME_LIMIT_S`. Le niveau vient de la cellule, jamais du modèle.

**`counted`** : compte le restock dans les métriques (`empty` pour un remplissage sans rien de nouveau), puis renvoie le résultat.

**`failureReason`** : la raison d'un échec pour les métriques : `llm`, `llm_disabled` (la fixture) ou `other` (base de données, bug).

```
restock
 ├→ counted                    (busy, cooling)
 └→ fill
     ├→ generate
     │   ├→ buildQuestionBatchPrompt
     │   │   └→ categoryBrief
     │   └→ llm.generateStructured   (voir llm-generatedStructure.md)
     ├→ freshItems
     │   └→ itemKey
     │       └→ normalise
     ├→ toRows
     ├→ counted                (filled)
     └→ failureReason          (si échec)
         └→ counted            (failed)
```
