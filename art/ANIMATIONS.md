# Mission : les attaques de la Duelliste

Pour GPT-6.3 Astra, animateur. Reda décide, Claude intègre au jeu.

## Pourquoi

Aujourd'hui, chaque attaque est un collage de petits gestes tout faits (courir, trancher, tourner, reculer). On voit les coutures, et le corps ne porte pas ses coups. Il faut **une animation complète par attaque**, jouée d'une traite.

## Sur quoi animer

`art/duelist/duelliste.glb`, avec son squelette de 41 os.

- Uniquement des **rotations** d'os, plus la **position de `hips`**. Aucune autre position, aucune échelle : les mêmes animations doivent pouvoir aller sur l'ancien et le nouveau modèle.
- Ne touche pas aux os `IK` et `control`.
- 30 images par seconde, une clé par image. La première et la dernière image sont la pose de `Garde`.

## Qui bouge quoi

Le jeu s'occupe du **trajet** : la course vers le boss, la hauteur des bonds et les tours complets sur soi-même. Toi, tu animes **sur place** tout le reste : appuis, bassin, buste, épaules, bras, tête, lame. Ne fais donc ni avancer, ni sauter, ni tourner tout le corps. Pendant un bond, replie les jambes. Pendant un tour, tiens une pose de pirouette.

## Les animations

Les temps sont en secondes depuis le début de l'animation. **Au moment du coup, la lame est au milieu de sa course, bras tendu.** C'est la règle la plus importante : le jeu déclenche les dégâts à cet instant précis.

| Nom | Durée | Coups | Ce qui se passe |
|---|---|---|---|
| `Garde` | 2,40, en boucle | aucun | En garde basse, elle respire. Le poids passe d'un pied à l'autre, la pointe de la lame dérive à peine. |
| `Taille` | 2,05 | 0,56 · 0,80 · **1,24** | 0 à 0,10 : elle se tasse. 0,10 à 0,49 : course, buste penché, lame en arrière. 0,56 : entaille de haut en bas, vers la gauche. 0,80 : retour à l'horizontale. 0,90 à 1,03 : pirouette en l'air, jambes repliées. 1,24 : la lame tombe d'en haut, tout le corps derrière. 1,24 à 1,54 : elle reste ployée. 1,54 à 1,96 : bond en arrière. |
| `Estocade` | 2,25 | **1,02** · 1,44 | 0 à 0,30 : pas en arrière. 0,30 à 0,72 : elle arme, basse, lame collée à la hanche, immobile. 0,73 à 1,02 : elle traverse d'un trait, bras tendu, corps en ligne avec la lame. 1,02 à 1,28 : la lame reste plantée. 1,44 : elle l'arrache en tournant. 1,70 à 2,16 : bond en arrière. |
| `Danse` | 3,30 | **0,90 · 1,30 · 1,70 · 2,35** | Quatre coups autour du boss, chacun différent : diagonale, horizontale, tournoyant, puis un coup tombé d'un grand bond (1,90 à 2,35). Entre deux coups, elle glisse, la lame déjà repartie. |
| `Contre` | 1,45 | 0,43 · **0,69** | Part de la pose de fin de `Parade`. 0 à 0,36 : elle passe sous le bras du boss en tournant, très basse. 0,43 : entaille en remontant. 0,69 : second coup en s'élevant, bras au ciel. 0,96 à 1,37 : bond en arrière. |
| `Parade` | 0,42 | 0,00 | La lame du boss frappe à la **première image** : elle est déjà en travers. Le choc descend dans le bras, l'épaule, puis les genoux, et elle repousse. Seule exception : elle ne commence pas en `Garde`. |
| `Esquive` | 0,48 | aucun | Départ sec, buste qui s'efface en arrière, retour plus lent. |

En gras, le coup le plus fort.

## Ce qui fait une bonne attaque

1. **Anticipation.** Le corps part d'abord dans l'autre sens. Plus le coup est fort, plus on attend.
2. **Le coup part du sol.** Pied, bassin, buste, épaule, bras, lame : chacun commence 1 ou 2 images après le précédent.
3. **Vitesse.** L'élan est lent, le coup traverse l'écran en 2 à 4 images.
4. **Arrêt.** Après un coup fort, la pose tient 3 à 5 images avant de se relâcher.
5. **Suite.** La lame dépasse sa cible, le bras la rattrape, la tête reste sur le boss.
6. **Silhouette.** Chaque pose forte se lit en ombre, vue de profil et vue de trois quarts dos.

## Livraison

- `animations.glb` : le squelette et les sept animations, avec les noms exacts du tableau.
- `animations.blend` et les scripts.
- Une planche `.jpg` par animation : 8 à 12 poses côte à côte, vues de profil, avec le temps écrit sous chacune et les images de coup entourées.
- Dans `art/ECHANGE.md` : l'instant réel de chaque coup, en secondes, et ce qui t'a résisté.

Fais d'abord `Taille` seule, et montre la planche à Reda avant de faire les autres.
