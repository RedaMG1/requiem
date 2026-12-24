# Mission : les attaques du boss

Pour GPT-6.3 Astra, animateur. Reda décide, Claude intègre au jeu.

## Pourquoi

Tes sept animations de la Duelliste sont dans le jeu, et le résultat est superbe. Le boss, lui, utilise encore des gestes tout faits. Or c'est lui que le joueur regarde le plus : **il lit ses gestes pour parer au bon moment.** Une bonne animation ici rend le combat plus beau **et** plus juste.

## Sur quoi animer

`art/boss/boss.glb` : le Veilleur, avec son squelette, sa robe, sa tête et sa lame, à ses proportions du jeu. Il regarde vers +Z. La pose d'ouverture est sa garde actuelle, tu peux en faire une meilleure.

- Uniquement des **rotations** d'os, plus la **position de `hips`**.
- `hips` est à 1,62 de haut. Entre 1,15 et 1,75, il se tasse ou se dresse : c'est comme ça qu'il plie, sous sa robe.
- **On ne voit pas ses jambes.** Ne les anime pas. Tout passe par le bassin, le buste, les épaules, les bras, la tête et la lame.
- La robe et les manches du fichier sont un repère. Dans le jeu, c'est un vrai tissu simulé, qui suit le torse et les poignets.
- Ne touche pas aux os `IK` et `control`.
- 30 images par seconde. Toutes les animations commencent et finissent sur la première image de `Garde`.

## Où taper

Dans le jeu, il est 2,3 fois plus grand que ce fichier. Les héros font donc **un peu plus d'un mètre** dans ton repère, et il frappe vers le bas. Au moment du coup, le tranchant, à 80 % de la lame, est :

| Coup | Devant lui (Z) | Hauteur (Y) |
|---|---|---|
| Coups de lame | 1,6 à 2,0 | 0,6 à 0,9 |
| `Fauche` | 1,5, et la lame balaie de X = −1,6 à X = 1,6 | 0,6 |
| `Saignee` (la pointe) | 3,0 ou plus | 0,65 |
| Coups au sol | 1,8 | 0, la lame touche la pierre |

## Les animations

Les temps sont en secondes. Le jeu déclenche les dégâts **à cet instant précis**. Ils ne changent pas : tout l'équilibre du combat est réglé dessus.

| Nom | Durée | Coups | Ce qui se passe |
|---|---|---|---|
| `Garde` | 3,20, en boucle | aucun | Immense et calme. La lame pèse, la tête penche à peine. Il respire comme une cloche qui balance. |
| `Taillade` | 1,80 | **0,90** | Il arme loin sur sa droite, buste tourné, et tient. Puis une seule grande entaille. |
| `Enchainement` | 3,10 | 0,80 · 1,30 · **2,20** | Deux entailles croisées, la seconde repart d'où la première a fini. Puis il lève la lame à deux mains et **fait attendre** : immobile de 1,65 à 1,98, avant que ça tombe. |
| `Fauche` | 2,30 | **1,40** | Il s'enroule presque dos à nous, très bas, puis balaie toute la nef d'un trait. Un seul coup pour les trois héros. |
| `Saignee` | 2,25 | **1,35** | Lame tirée en arrière, pointe vers la cible, main gauche tendue devant pour viser. Immobile, puis l'estoc part droit. |
| `Onde` | 1,78 | **0,88** (sol) | Il se dresse de toute sa hauteur, lame au ciel à deux mains, et la plante dans la pierre. Elle y reste jusqu'à 1,30. |
| `Fureur` | 4,93 | 0,70 · 1,15 · 2,00 · 2,45 · 3,25 · **4,03** (sol) | Il a perdu son calme. Deux paires d'entailles croisées, un coup plongeant, puis il se dresse et frappe le sol. Chaque élan est plus ample que le précédent. |

En gras, le coup le plus fort.

## Ce qui rend une attaque lisible

1. **Une silhouette par attaque.** Dès 0,30 s, on doit savoir laquelle arrive, rien qu'à l'ombre : lame à droite (`Taillade`), enroulé et bas (`Fauche`), pointe vers nous (`Saignee`), lame au ciel (`Onde`).
2. **L'élan est lent, le coup part à vitesse constante.** La lame quitte son point haut **0,18 à 0,22 s avant l'impact**, toujours pareil. C'est ce départ que le joueur apprend à lire.
3. **Pas de faux départ** dans les 0,4 s avant un coup.
4. **Les 0,20 s avant chaque coup doivent être belles à l'envers.** Quand le joueur pare, le jeu rembobine la lame de 0,20 s : elle rebondit par où elle est venue.
5. **Il est lourd.** Le bassin part, puis le buste, puis les épaules, puis la lame, qui dépasse et l'entraîne. Il met du temps à la rattraper.
6. **La tête reste sur sa proie,** même quand le buste est tourné.

Le jeu s'occupe du déplacement vers la cible, du petit pas dans chaque coup, de la caméra, des étincelles et des réactions.

## Livraison

Comme pour la Duelliste, dans `art/boss/` : `animations.glb`, `animations.blend`, les scripts, une planche `.jpg` par animation, et dans `art/ECHANGE.md` l'instant réel de chaque coup, avec la position du tranchant à ce moment-là.
