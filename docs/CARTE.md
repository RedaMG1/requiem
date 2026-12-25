# Carte et rencontres

**À l'essai**, après le prologue. Reda doit encore dire si la direction lui plaît. Comment les zones se chargent : `ZONES.md`.

## Le lieu

Du sud au nord, sans écran de chargement. La cathédrale est toujours en vue, et grandit.

| Zone | Ce qu'on y trouve |
| --- | --- |
| **La vallée**, le haut | Le portillon refermé, la maison en ruines derrière. Un verger. À l'ouest, un promontoire et son banc : des oiseaux s'envolent |
| Son détour | Un sentier à peine marqué, derrière la haie, à l'est. Trois tertres sous un arbre d'or. Leurs bougies s'allument quand on approche : les seules de la vallée |
| **La vallée**, le creux | Un pont sur un ruisseau. Deux maisons au toit arraché, comme celle du frère. Des dizaines de bougies éteintes sur les seuils et le long du chemin. Une chaise tournée vers la porte |
| **La vallée**, la rive | Le chêne mort, puis le soir bleu. Un veilleur seul au bord du lac, qu'on peut contourner |
| **La jetée** et **le quai** | Des bougies sur l'eau |
| **La ruelle** → **la place** | Le cloître à gauche, le cimetière à droite |
| **La grille** → **le grand escalier** → **la cathédrale** | La fin de l'essai |

- **La vallée se marche en deux minutes et demie.** Personne n'y parle : on voit, on comprend, ou pas.
- **La lumière suit le chemin**, pas l'horloge : aube grise, matin voilé, fin de jour, soir bleu, nuit. Revenir sur ses pas ramène le jour. La lanterne s'allume toute seule quand il baisse.
- La grille s'ouvre quand les **deux flammes** brûlent : une au cloître, une au cimetière. S'en approcher suffit.
- En ville, les bougies s'allument à son passage, et le restent même si l'on part et revient.
- **Pas de murs invisibles bruts** : le chemin est bordé d'herbe haute, de murets et de haies. On glisse le long.

## Se déplacer

| | Clavier et souris | Tactile |
| --- | --- | --- |
| Marcher | ZQSD ou flèches | Pouce gauche |
| Courir | Maj | Pouce gauche à fond |
| Regarder | La souris, après un clic. La molette zoome | Pouce droit |
| Agir | F, E ou clic gauche | Bouton rond |
| Pause et vitesse de la souris | Échap | |
| Plan vu de dessus, pour le développement | M | Bouton « Plan » |

Marche 2,3 m/s, course 6,2 m/s. La foulée est calculée à chaque image : le pied posé ne glisse jamais. Astra n'est pas nécessaire pour la marche et la course.

## Ce qu'on entend

Le vent, les oiseaux en haut de la vallée, le ruisseau et le lac du côté où ils sont, des charpentes qui craquent dans le hameau, les grillons sur la rive, la cloche au loin. Les pas changent avec le sol : terre, herbe, sable, pierre. **Pas de musique dans la vallée** : elle arrive avec la rive, et prend sa place en ville.

## Les veilleurs errants

Ils n'existent que dans la zone où l'on est, et ses voisines.

Robe noire, et une **lanterne de fer à la place de la tête**. La flamme dit leur humeur : dorée au calme, rouge quand ils l'ont vue.

| Veilleur | PV | Coups | Ce qu'il apprend |
| --- | --- | --- | --- |
| De la ruelle | 380 | Taillade, Fauche | Parer |
| Du cloître | 460 | Taillade, Enchaînement, Saignée | Lire une série |
| Des tombes | 460 | Taillade, Onde, Fauche | Sauter |
| De la rive | 380 | Taillade, Fauche | Le premier qu'on peut croiser. Les mêmes coups que celui de la ruelle |

Ils frappent à 60 % de la force du Veilleur et ne se mettent jamais en colère.

1. **Ronde** à 1,1 m/s, avec une pause à chaque borne.
2. **Il la remarque** : il voit à 9 m devant lui, et entend courir à 4,6 m, même dans son dos. Pas à travers les murs. Un « ! » s'affiche.
3. **Il hésite** 0,75 s, puis poursuit à 4,5 m/s. Elle court plus vite que lui.
4. **Il renonce** si elle quitte son quartier ou s'il la perd de vue, cherche un instant, et reprend sa ronde.

## Entrer en combat

| Façon | Qui commence | Avantage |
| --- | --- | --- |
| Frapper dans le dos, à 3,8 m ou moins | La Duelliste | Rupture à 45, 3 PA pour elle, 1 pour les autres |
| Frapper après avoir été vue | La Duelliste | Rupture à 15, 1 PA chacun |
| Se faire attraper | Le veilleur | Aucun |
| Pousser les portes de la cathédrale | La Duelliste | Aucun. C'est le Veilleur, avec son ouverture |

Contre un veilleur errant, l'image se fend comme sous une lame, dorée ou rouge selon qui frappe. On se bat dehors, près de là où on l'a croisé : la grève, la place, le cloître ou le cimetière.

**Après :** en cas de victoire, il s'éteint et on reprend la marche. En cas de défaite, on peut recommencer ou revenir un peu plus loin. Le menu de pause permet de fuir. L'équipe est soignée avant chaque combat.

## Dans le code

| Fichier | Rôle |
| --- | --- |
| `src/world/` | Les zones, leur chargement, la lumière, le lac, les bougies, les sons. Voir `ZONES.md` |
| `src/map/plan.ts` | Le plan de la ville et les rondes |
| `src/map/gait.ts`, `sway.ts`, `smooth.ts` | Foulée, habit, amortis |
| `src/map/view.ts` | Souris, doigt, manette |
| `src/map/watcher.ts`, `wanderer.ts` | Ce que fait un veilleur, et à quoi il ressemble |
| `src/map/fight.tsx`, `stage.ts`, `cut.ts` | Le combat dans la carte, les décors du dehors, la coupe |
| `src/map/main.ts` | Assemble le tout |

- `src/data/foes.ts` : la vie, les coups et la force de chaque adversaire.
- Essayer : `map.html?carte` part du portillon, `&zone=square` d'une autre zone.

```bash
npx vite build -c vite.map.config.ts --mode test       # version d'essai, dans dist-map
node scripts/perf/zones.mjs http://localhost:5301 50   # toutes les zones à pied, puis 50 allers-retours. « phone » en plus : un téléphone
node scripts/perf/encounters.mjs http://localhost:5301 # les combats, puis 60 allers-retours
npx vite build -c vite.map.config.ts && node scripts/pack-map.mjs  # version à partager
```

| Zone, au pire moment | Dessins | Triangles | Calcul médian | 99 % des images | Image la plus longue |
| --- | --- | --- | --- | --- | --- |
| Vallée, le haut | 62 | 133 000 | 1,8 ms | 2,8 ms | 11,2 ms |
| Vallée, le creux | 85 | 195 000 | 2,0 ms | 3,6 ms | 9,0 ms |
| Vallée, la rive | 89 | 181 000 | 2,6 ms | 4,7 ms | 9,9 ms |
| La jetée | 80 | 163 000 | 2,4 ms | 4,0 ms | 5,4 ms |
| La ruelle | 91 | 174 000 | 2,6 ms | 4,0 ms | 5,3 ms |
| La place | 96 | 149 000 | 2,0 ms | 4,1 ms | 6,0 ms |
| Le cloître | 69 | 106 000 | 1,8 ms | 2,9 ms | 3,7 ms |
| Le cimetière | 73 | 111 000 | 1,8 ms | 2,8 ms | 3,7 ms |
| L'escalier et le parvis | 67 | 121 000 | 2,0 ms | 3,2 ms | 4,5 ms |
| **Limite** | **110** | **200 000** | **5,9 ms** | | **12 ms** |

- **Programmes graphiques préparés en marchant :** aucun, dès le premier passage.
- **Mémoire graphique :** 146 Mo sur PC (limite 180), 101 Mo en qualité téléphone (limite 110).
- **Après 50 allers-retours entre la vallée et la place :** 0,5 Mo de plus dans le navigateur, rien de plus sur la carte graphique.
- **Combats :** 98 dessins et 158 000 triangles au pire, sur la rive (limites 130 et 220 000).

Jamais mesuré sur une vraie carte graphique ni sur un téléphone.

**Manque connu :** à la manette, on marche et on regarde, mais le bouton pour agir n'est pas encore branché.

## À décider

- La direction plaît-elle ? Si oui : conception écrite, validée par Reda, puis entrée dans `main`.
- Soigner l'équipe avant chaque combat, ou garder les blessures ?
- Où s'ennuie-t-on, et où a-t-on envie d'aller voir ?
