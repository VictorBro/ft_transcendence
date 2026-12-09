# Verso : le nouveau design

Une refonte complète de ft_transcendence, présentée en 32 planches : un nom (Verso), un logo, six principes, les fondations (rayons concentriques, couleur, typographie, surfaces), chaque composant, chaque page de l'application en desktop et en mobile, puis ce qui change page par page et comment le passer dans le code.

Rien dans `apps/web` n'est modifié. Ce dossier est la cible ; les captures de l'application actuelle sont dans [../shots/](../shots/).

## Lire

- [index.html](index.html) : les planches dans le navigateur, depuis ton clone.
- [verso-design.pdf](verso-design.pdf) : les mêmes planches, une par page, pour partager.

## D'où vient la logique

De [Glisse](https://glisse.kelvinzhang.ca/), le « Liquid Glass » d'Apple pour le web, et des règles de son skill ([0kzh/glisse](https://github.com/0kzh/glisse/tree/main/skills/glisse)) :

- le verre est réservé à ce qui flotte (barre latérale, pilule d'outils, menus, barre d'onglets, panneaux), toujours au-dessus d'un contenu ;
- les rayons sont concentriques : rayon de l'enfant = rayon du parent − l'écart entre eux ;
- trois hauteurs de contrôle seulement, 28, 32 et 40 ;
- un seul bouton rempli par écran, toutes les autres actions en verre ;
- une question → Dialog, un formulaire → Modal, un panneau depuis le bas → Sheet.

## Le dossier

| Chemin | Ce que c'est |
| --- | --- |
| [index.html](index.html) | Généré par `src/build.mjs` : ne pas l'éditer à la main |
| [verso-design.pdf](verso-design.pdf) | Généré aussi : captures ×2 de chaque planche |
| [styles.css](styles.css) | Les jetons (couleurs clair et sombre, rayons, ombres, hauteurs) et les composants |
| [src/](src/) | Le script et les planches : `system.mjs` (marque, fondations), `components.mjs`, `screens.mjs` (desktop), `mobile.mjs` (mobile et suite), `helpers.mjs` (icônes, coquille de l'app) |
| [assets/](assets/) | Le logo en SVG : symbole clair, sombre, une couleur, logotype, icône d'app 1024 |
| [fonts/](fonts/) | Geist et Geist Mono, sous licence OFL ([OFL.txt](fonts/OFL.txt)), pour que la page s'affiche pareil hors ligne |

## Régénérer

Depuis la racine du dépôt, avec le Playwright que `e2e/` installe déjà :

```sh
node docs-fr/design/src/build.mjs          # index.html seulement
node docs-fr/design/src/build.mjs --pdf    # index.html et verso-design.pdf
```

`--png` écrit aussi une image par planche dans `png/` (ou dans le dossier donné par `PNG_DIR`).

Le logotype de `assets/verso-wordmark.svg` utilise la police Geist en texte : à vectoriser avant de s'en servir hors de ce dossier.
