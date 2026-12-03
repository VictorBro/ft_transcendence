# Écrire des leçons : le workflow en bref

Résumé court de [README.md](README.md). Le code est dans [apps/api/scripts/lessons/](../../../../apps/api/scripts/lessons/).

## L'idée en une phrase

Un modèle d'IA écrit la leçon, nos validateurs la corrigent, le modèle répare, et quand elle passe on l'écrit dans `content/`.

## Le chemin d'une leçon

```mermaid
flowchart LR
  O["content/outlines/fr-a2.json<br/>le plan"] --> W["le modèle écrit<br/>un brouillon"]
  W --> C{"lessons:check<br/>valide ?"}
  C -->|"non : liste des erreurs"| W
  C -->|"oui"| F["content/briefs/id.json<br/>content/lessons/id.json"]
  F --> PR["relire, tester, PR"]
  PR --> S["make seed<br/>la leçon arrive en base"]
```

- **Entrée** : l'outline `content/outlines/<lang>-<level>.json`, la liste ordonnée des leçons à écrire.
- **Sortie** : `content/briefs/<id>.json` (le plan détaillé ; pour le vocabulaire c'est le seul fichier) et `content/lessons/<id>.json` (la leçon jouable, pour grammaire, functions et lecture).
- **Maximum 4 essais** par leçon. Après, elle est laissée de côté.
- **Jamais d'écrasement** : pour refaire une leçon, on supprime ses fichiers d'abord.
- **Rien n'est généré en production** : les leçons sont écrites une fois, committées, puis copiées en base par le seed.

## Deux façons de le faire

### 1. Automatique : `lessons:author`

```bash
pnpm --filter @ft/api lessons:author fr a2            # les 12 prochaines leçons sans fichiers
pnpm --filter @ft/api lessons:author fr a2 --max 3    # seulement 3
```

Le script lance `claude -p` (abonnement Claude Code, pas de clé API), lui envoie les règles, vérifie chaque réponse et renvoie les erreurs dans la même conversation. Les leçons ratées vont dans `$TMPDIR/ft-lessons-author/failed/`. Si le quota est atteint, tout s'arrête proprement ; relancer la même commande reprend là où on s'est arrêté.

### 2. Dans Claude Code : la skill `/author-lessons`

```
/author-lessons fr a2
```

La session écrit elle-même chaque brouillon et utilise `lessons:check` pour le vérifier :

| Étape | Commande |
|---|---|
| Voir les règles | `pnpm --filter @ft/api lessons:check <id> --rules` |
| Vérifier un brouillon | `pnpm --filter @ft/api lessons:check <id> --draft draft.json` |
| L'écrire s'il passe | `pnpm --filter @ft/api lessons:check <id> --draft draft.json --write` |

Avantage : la session relit chaque leçon pour les erreurs que les validateurs ne voient pas (mauvaise langue, mauvaise réponse d'examen).

Sans Claude Code, on peut faire pareil avec n'importe quel modèle : coller la sortie de `--rules` dedans, puis vérifier sa réponse avec `--draft`.

## Avant la PR

```bash
pnpm --filter @ft/api lessons:check <id>                      # une leçon déjà écrite
pnpm --filter @ft/api test src/lessons/lesson-files.spec.ts   # toutes les leçons, comme la CI
npx prettier --check content/briefs content/lessons
```

Relire quelques leçons à la main, puis ouvrir la PR avec les nouveaux fichiers de `content/`.

## Les 3 choses à dire à l'oral

1. Le prompt contient le **code source** des validateurs : une règle qui change arrive toute seule au prochain lancement.
2. Le modèle **corrige sa propre copie** dans la même conversation (`--resume`), il ne recommence pas de zéro.
3. Chaque fichier garde sa **provenance** (modèle, version du prompt, date) : si une série a un défaut, on sait lesquelles refaire.
