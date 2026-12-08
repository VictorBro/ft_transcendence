# Backlog

Le travail qu'on sait devoir faire, pas encore planifié. Tout ce qui a un responsable et une date va
plutôt sur le board.

## Pas de TODO, pas de code commenté

Rien n'est livré avec un `TODO` ou un bloc de code commenté. Il en reste deux dans le code aujourd'hui :

- `.github/workflows/images.yml`, le nettoyage des versions d'image sans tag et des
  tags de branche dont la branche n'existe plus.
- `.devcontainer/zshrc`, une ligne `export PATH="/workspace/.devcontainer:$PATH"` commentée,
  au-dessus des alias.
