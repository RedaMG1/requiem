# Carte et rencontres

**C'est un essai**, sur la branche `map-agrandie`, partie de `prologue` le 25/12. Rien de tout ça n'est dans `main` : Reda doit d'abord dire si ça lui plaît. La carte d'avant reste telle quelle sur `prologue`.

## Le lieu

Une ville la nuit, au pied de la cathédrale. On va du sud au nord, la rosace toujours en vue. Trois chemins mènent du quai au nord de la ville :

- **Au milieu**, comme avant : **la jetée** → **le quai** → **la ruelle** → **la place**.
- **À l'ouest** : **le port**, avec sa grue et son ponton → **les halles**, sous une grande charpente → **le cloître** → au bout, **le verger**.
- **À l'est** : **le canal** et ses deux ponts → **le cimetière** → au bout, **la chapelle en ruine**.

La place relie le cloître et le cimetière. Au nord : **la grille** → **le grand escalier** → **la cathédrale**.

- La grille s'ouvre quand les **quatre flammes** brûlent : cloître, cimetière, verger, chapelle. S'en approcher suffit. Devant la grille, le jeu dit lesquelles manquent. Il y en avait deux avant : c'est la liste `ALTARS` de `plan.ts`, en retirer une ligne suffit pour revenir en arrière.
- Les bougies s'allument à son passage.
- Le mobilier du port et des halles (étals, caisses, bateaux, grue) est provisoire, en formes simples. Les vrais modèles sont à demander à Astra.

## Se déplacer

| | Clavier et souris | Tactile |
| --- | --- | --- |
| Marcher | ZQSD ou flèches | Pouce gauche |
| Sprinter | Maj | Pouce gauche à fond |
| Regarder | La souris, après un clic. La molette zoome | Pouce droit |
| Agir | F, E ou clic gauche | Bouton rond |
| Relire sa mission | J, ou Select à la manette | Bouton « Mission » |
| Pause et vitesse de la souris | Échap, seul moment où le curseur se montre | |
| Plan vu de dessus, pour le développement | M | Bouton « Plan » |

Allure normale 4 m/s, sprint 8,4 m/s (avant le 25/12 : 2,3 et 6,2). Les deux se règlent dans `SPEED`, dans `stride.ts`. La foulée est calculée à chaque image, sans fichier d'animation : Astra n'est pas nécessaire pour marcher, courir ou ramasser. Les règles et les réglages sont dans `ANIMATIONS.md`, partie « Se déplacer et se servir de ses mains ».

## Les veilleurs errants

Robe noire, et une **lanterne de fer à la place de la tête**. La flamme dit leur humeur : dorée au calme, rouge quand ils l'ont vue.

Il y en a neuf, un par lieu, et deux dans les halles.

| Veilleur | PV | Coups | Ce qu'il apprend |
| --- | --- | --- | --- |
| De la ruelle | 380 | Taillade, Fauche | Parer |
| Du cloître | 460 | Taillade, Enchaînement, Saignée | Lire une série |
| Des tombes | 460 | Taillade, Onde, Fauche | Sauter |
| Du port | 380 | Taillade, Saignée | Esquiver |
| Des halles | 420 | Fauche, Saignée | Changer de défense d'un coup à l'autre |
| Des étals | 420 | Enchaînement, Fauche | La même chose, avec une série |
| Du canal | 460 | Onde, Saignée, Taillade | Trois défenses différentes |
| Du verger | 480 | Enchaînement, Onde | Sauter après une série |
| De la chapelle | 560 | Tous ceux du Veilleur, sauf sa Fureur | Se préparer au Veilleur |

Ils frappent à 60 % de la force du Veilleur, 70 % pour celui de la chapelle, et ne se mettent jamais en colère. Ils ont tous la même silhouette : d'autres modèles sont à demander à Astra.

1. **Ronde** à 1,1 m/s, avec une pause à chaque borne.
2. **Il la remarque** : il voit à 9 m devant lui, et entend sprinter à 6,2 m, même dans son dos. L'allure normale ne s'entend pas. Pas à travers les murs. Un « ! » s'affiche.
3. **Il hésite** 0,75 s, puis poursuit à 6 m/s : plus vite que l'allure normale, moins vite que le sprint. Sur le canal, il passe par les ponts.
4. **Il renonce** si elle quitte son quartier ou s'il la perd de vue, cherche un instant, et reprend sa ronde.

## Entrer en combat

| Façon | Qui commence | Avantage |
| --- | --- | --- |
| Frapper dans le dos, à 4,4 m ou moins | La Duelliste | Rupture à 45, 3 PA pour elle, 1 pour les autres |
| Frapper après avoir été vue | La Duelliste | Rupture à 15, 1 PA chacun |
| Se faire attraper | Le veilleur | Aucun |
| Pousser les portes de la cathédrale | La Duelliste | Aucun. C'est le Veilleur, avec son ouverture |

Contre un veilleur errant, l'image se fend comme sous une lame, dorée ou rouge selon qui frappe. On se bat dans le lieu où on l'a croisé : huit décors en tout.

**Après :** en cas de victoire, il s'éteint et on reprend la marche. Les autres recommencent leur ronde au plus loin du joueur. En cas de défaite, on peut recommencer ou revenir un peu plus loin. Le menu de pause permet de fuir. L'équipe est soignée avant chaque combat.

## Les veilleuses

Dix petites niches de pierre, une par lieu, un peu à l'écart du chemin. On les allume avec la touche d'action. Chacune rallume, de proche en proche, les fenêtres éteintes autour d'elle ; les dix, toute la ville. Rien d'obligatoire, et aucune histoire derrière : c'est à Reda de dire si elles en ont une.

La liste est dans `src/map/nightlights.ts` : une ligne par veilleuse. `tests/nightlights.test.ts` vérifie qu'on peut toutes les atteindre et qu'aucune ne gêne la marche. La borne est une forme provisoire, à remplacer par le modèle d'Astra.

**Le geste (26/12).** Une des trois bougies est tombée au pied de la niche. Il met un genou à terre, la ramasse, l'allume à sa lanterne et la remet en place. Deux secondes environ, une fois devant. Pousser une direction l'interrompt tout de suite : la bougie retombe où elle était. Les veilleurs continuent leur ronde pendant ce temps. Si on ne touche pas à la souris, la caméra s'approche et passe un peu sur sa droite.

## La mission

Demandée par Reda le 26/12 : un bouton qui rappelle l'objectif. J ouvre un panneau en haut à gauche, J le referme. Le jeu ne s'arrête pas, et le panneau suit la partie : le but, l'étape en cours, et les flammes déjà allumées. Il ne dit jamais la suite. Pendant un combat, il se cache.

| Étape | Elle commence |
| --- | --- |
| Aller vers la cathédrale | Au départ |
| Allumer les flammes | Devant la grille fermée, ou à la première flamme |
| Monter et pousser les portes | Quand la grille s'ouvre |

**Changer les textes :** tout est dans `src/data/mission.ts`. `goal` est le but, `steps` les étapes, chacune avec son texte et sa condition de fin. Aucun autre fichier à toucher. Le but actuel, « Rejoins la cathédrale », est celui de la carte d'aujourd'hui.

**Décidé par Reda le 26/12, pour le nouveau début :** au village, encore dans le prologue, la première mission est de récupérer son arme, la suivante de chercher sa famille. À mettre en même temps que ce début, pas avant : aujourd'hui, le jeu n'a ni arme à reprendre ni famille à chercher. `mission.ts` ne connaît qu'un but à la fois : il faudra alors une liste de missions, chacune avec ses étapes.

## Dans le code

Tout est dans `src/map`.

| Fichier | Rôle |
| --- | --- |
| `plan.ts` | Le plan du lieu : zones, mobilier, flammes, rondes, lieux de combat. Les collisions et le décor le suivent |
| `areas.ts` | Ce qu'on dessine depuis chaque lieu |
| `world.ts`, `quarters.ts` | Le décor : la première carte, puis les cinq lieux ajoutés |
| `stone.ts`, `nature.ts`, `build.ts` | Matières, ciel, eau, bougies |
| `trim.ts` | La planche des petites matières : bois, fer, verre, toile, pierre de taille |
| `growth.ts` | Herbes, lierre, linge |
| `nightlights.ts` | Les veilleuses |
| `walker.ts` | Le corps que le joueur dirige : élan, freinage, virages |
| `stride.ts`, `steps.ts`, `gait.ts` | La foulée, les deux pieds posés dans le monde, puis tout le corps qui les suit |
| `gesture.ts`, `kindling.ts` | Se baisser et tendre la main vers un point ; allumer une veilleuse |
| `lamp.ts`, `pendulum.ts` | La lanterne et son poids |
| `sway.ts`, `smooth.ts`, `glide.ts` | Robe, amortis, trajets en un temps donné |
| `view.ts` | Souris, doigt, manette |
| `mission.ts` | Le panneau de mission. Ses textes sont dans `src/data/mission.ts` |
| `watcher.ts` | Ce que fait un veilleur. Que des nombres, donc facile à tester |
| `fight.tsx`, `stage.ts`, `cut.ts` | Le combat dans la carte, les décors du dehors, la coupe |
| `main.ts` | Assemble le tout |

- `src/data/foes.ts` : la vie, les coups et la force de chaque adversaire.
- La carte et le combat partagent un seul moteur 3D. Le combat se prépare pendant le chargement, pour ne rien attendre ensuite.
- On ne dessine que ce qui peut se voir d'ici : ajouter un lieu ne doit rien ralentir.
- **Ajouter un veilleur :** une ligne dans `data/foes.ts` (comment il se bat), une ligne dans `FOES` de `plan.ts` (sa ronde). Les tests vérifient que la ronde passe au large des murs.
- **Ajouter un lieu :** ses zones dans `plan.ts`, son décor dans `quarters.ts`, qui le voit dans `areas.ts`. Deux zones voisines se recouvrent d'au moins 1,3 m.

```bash
npx vite build -c vite.map.config.ts --mode test       # version d'essai, dans dist-map
node scripts/perf/map.mjs http://localhost:5301 5      # la carte, puis 5 minutes de marche
node scripts/perf/encounters.mjs http://localhost:5301 # les combats, puis 60 allers-retours
npx vite build -c vite.map.config.ts && node scripts/pack-map.mjs  # version à partager
```

| Au pire moment | Carte | Combat depuis la carte |
| --- | --- | --- |
| Dessins | 101, limite 110 (98 avant les façades) | 87, limite 130 |
| Triangles | 173 000, limite 200 000 (144 000 avant) | 140 000, limite 220 000 |
| Mémoire gagnée | 0,2 Mo en 2 tours complets | 0,1 Mo après 10 combats |

Jamais mesuré sur une vraie carte graphique ni sur un téléphone.

**À surveiller :** sur 20 marches mesurées, 3 ont préparé un programme graphique en route, au lieu de zéro. Un à-coup possible, une seule fois par partie. Cause pas encore trouvée.

**Manque connu :** à la manette, on marche et on regarde, mais le bouton pour agir n'est pas encore branché.

## À décider

- La carte agrandie plaît-elle ? Si oui, elle rejoint `prologue`, puis `main`.
- Les dix veilleuses : on garde, on enlève, ou elles prennent un sens dans l'histoire ?
- Quatre flammes pour ouvrir la grille, ou deux comme avant ?
- Soigner l'équipe avant chaque combat, ou garder les blessures ?
- Où s'ennuie-t-on, et où a-t-on envie d'aller voir ?
