# Technique

## Outils

TypeScript, Babylon.js 9 pour la 3D, React 19 pour l'interface, Vite, Vitest et Playwright. Aucun serveur : un site statique.

## Qui fait quoi

| Dossier | Rôle | Règle |
| --- | --- | --- |
| `src/core` | Le combat | Aucune 3D, aucun hasard caché, aucune heure réelle |
| `src/data` | Les chiffres | C'est ici qu'on équilibre |
| `src/scene` | Ce qu'on voit | Écoute le combat, ne décide de rien |
| `src/audio`, `src/input`, `src/ui` | Sons, commandes, interface | |
| `src/prologue` | Le début de l'histoire | Voir `PROLOGUE.md` |
| `src/map`, `src/world` | La carte et ses zones | Voir `CARTE.md` |

**Le moteur décide, le reste raconte.** Une animation en retard ne change jamais un dégât.

**Une seule horloge.** Tout se compte en millisecondes de jeu. Un ralenti ralentit l'horloge, jamais les règles. Même exigence à 60 et à 144 images par seconde.

## Limites à tenir

| Par image | Limite | Aujourd'hui |
| --- | --- | --- |
| Dessins, au pire moment | 90 | 74 |
| Triangles, médiane | 150 000 | 118 000 |
| Mémoire jetée, médiane | 150 Ko | 73 Ko |
| Calcul, médiane | 5,9 ms | 1,9 ms |
| Programmes graphiques créés en combat | 0 | 0 |

Les mesures se font avec `scripts/perf`. Elles ne disent pas la fluidité sur un vrai PC : pour ça, touche **T** en jeu.

## Matières des personnages

Peintes une fois pour toutes par `node scripts/textures.mjs`, à partir de `art/paint`, dans `public/textures` : 1 Mo en tout. Le jeu ne fait que les lire.

| Matière | Sert à | Taille |
| --- | --- | --- |
| `cloth` | Robes, pèlerines, manches, mailles, capuche, chapeau. Les zones sont dans `src/scene/atlas.ts` | 2 048, relief en 1 024 |
| `iron` | Armures et armes | 512, se répète |
| `wax` | Masques, mains des veilleurs errants | 512, se répète |
| `weave` | Trame du tissu vue de près, coupée sur les appareils lents | 256, se répète |

- Un nouveau costume prend une zone de l'image existante, ou réutilise ces matières. **Pas une image par personnage.**
- L'ombre des plis est calculée une fois, au chargement, et portée par les points du tissu : elle ne coûte rien ensuite.
- Les avant-bras et les mains viennent du modèle de la Duelliste (`scripts/hands.mjs`), sauf pour le frère, le Veilleur et les veilleurs errants.
- **Le frère et le Veilleur ont un os par phalange**, 30 en tout, posés à chaque image par `src/scene/hands.ts`. Le Veilleur a donc 52 os : la limite est de 56.
- **Le Veilleur a ses propres images**, dans `boss.glb` (0,6 Mo) : c'est le modèle d'Astra. Son corps, sa robe et sa couronne tiennent en un dessin, et la carte graphique pose le tissu. Un modèle allégé, invisible, sert aux ombres et aux reflets. Les veilleurs errants gardent l'habit fabriqué par le jeu, et prennent son épée.

## Matières de la ville

Peintes par `node scripts/textures.mjs town`, à partir de `art/paint/town.ts`, dans `public/textures/town-*` : 0,4 Mo. La carte les lit au lieu de les calculer au lancement.

| Matière | Sert à | Couvre |
| --- | --- | --- |
| `wall`, `plaster`, `slate`, `paving` | Murs, enduit, toits, rues | 4 m, 5,5 m pour les rues |
| `trim` | Poutres, planches, vitres éteintes, toile, sac, fer, pierre de taille | Une bande par matière |
| `panes` | Huit vues de fenêtres éclairées | Une fenêtre |

- **La planche `trim` est la règle.** Tout ce qui est petit y prend une bande : une matière de plus n'ajoute aucun dessin. Une image à part en coûte un par lieu visible, et d'autres pour le reflet et l'ombre. Les bandes sont dans `src/map/trim.ts`.
- La terre et les feuillages sont ceux du prologue.
- **La cathédrale est bâtie avec `wall`, `paving` et `trim`** (`src/scene/nave.ts`) : trois dessins pour toute la pierre et la charpente, un pour les vitraux. Depuis la ville, elle emprunte ces images au lieu de les charger une seconde fois.
- **Les menus aussi** : `node scripts/ui-skins.mjs` en tire trois petites images déjà éclairées, dans `src/ui/skins` (33 Ko). Elles voyagent dans la feuille de style. À relancer si la ville est repeinte.
- Les façades ont un hasard à elles : changer une porte ne déplace ni les tombes ni les bougies.

## La lumière

Trois couches, posées sur les matières qui existent. Aucune n'ajoute de dessin.

| Fichier | Ce qu'il fait |
| --- | --- |
| `src/scene/film.ts` | Le rendu : `soften` pour la peau, le tissu et les cheveux, `paint` pour la pierre, `GRADE` pour les couleurs de l'image finale |
| `src/map/glow.ts` | La lumière des fenêtres et des vitraux, peinte une fois dans une petite image vue de dessus, puis lue par les murs, le sol et les personnages |
| `rig.air` (`Air`) | Ce que les deux partagent : l'image des fenêtres, la flamme, la lanterne et les pieds de celui qui la porte |

- **Ne pas ajouter de lumière par fenêtre.** On ajoute un `m.light` à la fenêtre (`src/map/build.ts`), et elle entre dans l'image. Rallumer une veilleuse la repeint.
- **La lanterne n'éclaire la pierre que par `film.ts`**, sans vraie lampe : elle ne brûle plus les murs et coûte moins cher. La vraie lampe reste pour les personnages.
- **La douceur est peinte dans les textures** (`wash`, dans `art/paint/town.ts`), pas calculée à chaque image. Un flou fait par la carte graphique coûtait de 15 à 40 % de temps de dessin en plus. Pour la même raison, la pierre lit ses textures avec une anisotropie de 3.
- Une nouvelle matière de personnage passe par `soften`, une nouvelle pierre par `paint`. Sinon elle aura l'air de venir d'un autre jeu.
- Mesuré le 26/12 sans carte graphique, à scène égale : même temps de dessin que `direction-artistique`, à quelques pour cent près. Sur un vrai PC, c'est la touche **T** qui le dit.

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
| Mains, os des doigts | `hands.py` |

Limites : trois dessins par personnage, 14 000 triangles pour le frère, 10 000 pour les autres, 5 Mo pour les trois. `tests/humans.test.ts` les vérifie.

## Avant de pousser une version

1. `npx tsc --noEmit` et `npm test`
2. `npm run balance` si un chiffre a changé
3. `npm run e2e`
4. `scripts/perf` si la scène a changé
5. Regarder le résultat en image, pas seulement les tests. **Un personnage a changé ?** Ses mains et ses bras, de près et de dos, avec `scripts/tenue.mjs`

## Branches

- `main` : le jeu. Toujours jouable.
- `prologue` : l'aventure. Contient tout `main`, plus `src/prologue`, `src/map` et `src/world`. Entrera dans `main` quand Reda l'aura validée.
- `map-agrandie` : `prologue`, avec la carte agrandie et neuf veilleurs. À l'essai.
- `batiments` : `map-agrandie` et `sons` réunies, avec les façades, les matières et les veilleuses. À l'essai.
- `prologue-dos` : `batiments`, avec le prologue refait dans le style de la ville. À l'essai.
- `veilleur-astra` : `prologue-dos`, avec le Veilleur et la lanterne d'Astra. À l'essai.
- `direction-artistique` : les deux réunies, avec la cathédrale, les menus et l'affichage dans le style de la ville. À l'essai.
- `rendu-film` : `direction-artistique`, avec le rendu des deux images de Reda. À l'essai.
- `gestes-souples` : `rendu-film`, avec la marche, la course et les gestes des mains refaits. À l'essai, la plus à jour.
- `essai-map` : le premier essai de carte, avec la Duelliste. Gardé tel quel.
- `visuels` : l'atelier de GPT-6.3 Astra (modèles et animations). Claude prend ce qui est prêt et l'intègre dans `main`.

## Mise en ligne

Vercel, quand Reda le décidera.
