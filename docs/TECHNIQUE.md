# Technique

## Outils

TypeScript, Babylon.js 9 pour la 3D, React 19 pour l'interface, Vite, Vitest et Playwright. Aucun serveur : un site statique.

## Qui fait quoi

| Dossier | Rôle | Règle |
| --- | --- | --- |
| `src/core` | Le combat | Aucune 3D, aucun hasard caché, aucune heure réelle |
| `src/data` | Les chiffres | C'est ici qu'on équilibre |
| `src/scene` | Ce qu'on voit | Écoute le combat, ne décide de rien |
| `src/world` | Les zones de la carte. Voir `ZONES.md` | Les recettes ne connaissent pas la 3D : elles tournent sur un autre fil |
| `src/audio`, `src/input`, `src/ui` | Sons, commandes, interface | |
| `src/prologue` | Le début de l'histoire | Voir `PROLOGUE.md` |
| `src/map`, `src/world` | La carte et ses zones | Voir `CARTE.md` |

**Le moteur décide, le reste raconte.** Une animation en retard ne change jamais un dégât.

**Une seule horloge.** Tout se compte en millisecondes de jeu. Un ralenti ralentit l'horloge, jamais les règles. Même exigence à 60 et à 144 images par seconde.

## Limites à tenir

| Par image | Limite | Aujourd'hui |
| --- | --- | --- |
| Dessins, au pire moment | 90 | 84 |
| Triangles, médiane | 150 000 | 136 000 |
| Mémoire jetée, médiane | 150 Ko | 82 Ko |
| Calcul, médiane | 5,9 ms | 1,7 ms |
| Programmes graphiques créés en combat | 0 | 0 |

Les mesures se font avec `scripts/perf`. Elles ne disent pas la fluidité sur un vrai PC : pour ça, touche **T** en jeu.

## Matières des personnages

Peintes une fois pour toutes par `node scripts/textures.mjs`, à partir de `art/paint`, dans `public/textures` : 1 Mo en tout. Le jeu ne fait que les lire.

| Matière | Sert à | Taille |
| --- | --- | --- |
| `cloth` | Robes, pèlerines, manches, mailles, capuche, chapeau. Les zones sont dans `src/scene/atlas.ts` | 2 048, relief en 1 024 |
| `iron` | Armures et armes | 512, se répète |
| `wax` | Masques, larmes, mains du Veilleur | 512, se répète |
| `weave` | Trame du tissu vue de près, coupée sur les appareils lents | 256, se répète |
| `house-*`, `town-*` | Décors : torchis, bois, chaume, terre, herbe, pierre de taille, tuiles | 1 024, relief en 512. `node scripts/textures.mjs house` ou `town` |

- Un nouveau costume prend une zone de l'image existante, ou réutilise ces matières. **Pas une image par personnage.**
- **Sur la carte de l'aventure, toutes les images sont tassées** au chargement (`src/world/squeeze.ts`) : un octet par point au lieu de quatre. Sans carte graphique, on n'y touche pas : `&tasse` les force, pour mesurer.
- L'ombre des plis est calculée une fois, au chargement, et portée par les points du tissu : elle ne coûte rien ensuite.
- Les avant-bras et les mains viennent du modèle de la Duelliste (`scripts/hands.mjs`), pour tous.

## Les trois humains

Le frère, la petite et la mère sortent de `scripts/humains`, sans retouche à la main. Pour en changer un :

1. `python scripts/humains/build.py <makehuman/data> <mpfb/data> <dossier brut> [brother sister mother]` : modèle, habits, cheveux, peinture et ombres (environ une minute chacun). Il faut Python 3.13 avec `bpy`, `numpy`, `scipy`, `numba`, `pillow` et `meshoptimizer`.
2. `node scripts/humains/pack.mjs <dossier brut> <Rogue_Hooded.glb>` : gestes et compression, vers `public/assets`.
   Puis `node scripts/humains/lids.mjs` (peau des paupières) et `node scripts/gestes/greffe.mjs brother sister` (gestes forgés).
3. `node scripts/humains/look.mjs <dossier> '<vues>'` : des images, pour juger. À la main : `src/dev/humans.html` avec `npm run dev`.

| À changer | Fichier |
| --- | --- |
| Traits du visage, taille, âge | `people.py` |
| Peau, sourcils, yeux | `skin.py` |
| Coiffure | `hair.py` |
| Habits et plis | `wardrobe.py` |
| Étoffes, cuirs, taches | `fabrics.py` |
| Expressions | `head.py` |
| Gestes, écart des bras, pas | `pack.mjs` |

Limites : trois dessins par personnage, 14 000 triangles pour le frère, 10 000 pour les autres, 5 Mo pour les trois. `tests/humans.test.ts` les vérifie.

## Avant de pousser une version

1. `npx tsc --noEmit` et `npm test`
2. `npm run balance` si un chiffre a changé
3. `npm run e2e`
4. `scripts/perf` si la scène a changé. Sur la carte : `zones.mjs` et `encounters.mjs`, avec rien d'autre qui tourne
5. Regarder le résultat en image, pas seulement les tests

## Branches

- `main` : le jeu. Toujours jouable.
- `prologue` : l'aventure. Contient tout `main`, plus `src/prologue`, `src/map` et `src/world`. Entrera dans `main` quand Reda l'aura validée.
- `essai-map` : le premier essai de carte, avec la Duelliste. Gardé tel quel.
- `visuels` : l'atelier de GPT-6.3 Astra (modèles et animations). Claude prend ce qui est prêt et l'intègre dans `main`.

## Mise en ligne

Vercel, quand Reda le décidera.
