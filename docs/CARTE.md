# Carte et rencontres

**C'est un essai**, sur la branche `essai-map`. Rien de tout ça n'est dans `main` : Reda doit d'abord dire si la direction lui plaît.

## Le lieu

Une ville la nuit, au pied de la cathédrale. On va du sud au nord, la rosace toujours en vue.

**La jetée** → **le quai** → **la ruelle** → **la place**, avec le cloître à gauche et le cimetière à droite → **la grille** → **le grand escalier** → **la cathédrale**.

- La grille s'ouvre quand les **deux flammes** brûlent : une au cloître, une au cimetière. S'en approcher suffit.
- Les bougies s'allument à son passage.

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

## Les veilleurs errants

Robe noire, et une **lanterne de fer à la place de la tête**. La flamme dit leur humeur : dorée au calme, rouge quand ils l'ont vue.

| Veilleur | PV | Coups | Ce qu'il apprend |
| --- | --- | --- | --- |
| De la ruelle | 380 | Taillade, Fauche | Parer |
| Du cloître | 460 | Taillade, Enchaînement, Saignée | Lire une série |
| Des tombes | 460 | Taillade, Onde, Fauche | Sauter |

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

Contre un veilleur errant, l'image se fend comme sous une lame, dorée ou rouge selon qui frappe. On se bat dehors, là où on l'a croisé : la place, le cloître ou le cimetière.

**Après :** en cas de victoire, il s'éteint et on reprend la marche. En cas de défaite, on peut recommencer ou revenir un peu plus loin. Le menu de pause permet de fuir. L'équipe est soignée avant chaque combat.

## Dans le code

Tout est dans `src/map`, sur `essai-map`.

| Fichier | Rôle |
| --- | --- |
| `plan.ts` | Le plan du lieu. Les collisions, le plan de développement et le décor le suivent |
| `world.ts`, `stone.ts`, `nature.ts`, `build.ts` | Décor, matières, ciel, eau, bougies |
| `gait.ts`, `sway.ts`, `smooth.ts` | Foulée, robe, amortis |
| `view.ts` | Souris, doigt, manette |
| `watcher.ts` | Ce que fait un veilleur. Que des nombres, donc facile à tester |
| `fight.tsx`, `stage.ts`, `cut.ts` | Le combat dans la carte, les décors du dehors, la coupe |
| `main.ts` | Assemble le tout |

- `src/data/foes.ts` : la vie, les coups et la force de chaque adversaire.
- La carte et le combat partagent un seul moteur 3D. Le combat se prépare pendant le chargement, pour ne rien attendre ensuite.
- On ne dessine que ce qui peut se voir d'ici : ajouter un lieu ne doit rien ralentir.

```bash
npx vite build -c vite.map.config.ts --mode test       # version d'essai, dans dist-map
node scripts/perf/map.mjs http://localhost:5301 5      # la carte, puis 5 minutes de marche
node scripts/perf/encounters.mjs http://localhost:5301 # les combats, puis 60 allers-retours
npx vite build -c vite.map.config.ts && node scripts/pack-map.mjs  # version à partager
```

| Au pire moment | Carte | Combat depuis la carte |
| --- | --- | --- |
| Dessins | 88, limite 110 | 81, limite 130 |
| Triangles | 138 000, limite 200 000 | 136 000, limite 220 000 |
| Mémoire gagnée | 0,5 Mo en 5 minutes | 0,5 Mo après 60 combats |

Jamais mesuré sur une vraie carte graphique ni sur un téléphone.

**Manque connu :** à la manette, on marche et on regarde, mais le bouton pour agir n'est pas encore branché.

## À décider

- La direction plaît-elle ? Si oui : conception écrite, validée par Reda, puis entrée dans `main`.
- Soigner l'équipe avant chaque combat, ou garder les blessures ?
- Où s'ennuie-t-on, et où a-t-on envie d'aller voir ?
