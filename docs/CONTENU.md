# Contenu

Ce qui existe, ce qui manque, et comment en ajouter.

## Ce qui existe

| Quoi | Combien | Détail |
| --- | --- | --- |
| Combats | 1 | Le Veilleur, dans la nef |
| Héros | 3 | Duelliste, Colosse, Mage |
| Actions de héros | 9 + 3 contres | Attaque, compétence, ultime et contre-attaque chacun |
| Coups de boss | 6 | Taillade, Enchaînement, Onde, Fauche, Saignée, Fureur |
| Lieux | 1 | La cathédrale aux cent bougies |
| Musiques | 6 morceaux | Le Veilleur (calme, combat, colère), trois promenades, deux combats dehors. Voir la partie Son de `DIRECTION-ARTISTIQUE.md` |
| Matières de personnages | 4 | Étoffes, acier, porcelaine, trame. Peintes par `scripts/textures.mjs` |
| Sons du combat | 42, et 22 variantes | Coups, parades, esquive et garde en vrais enregistrements : `scripts/make-steel-sounds.mjs`. Annonces, magie, menus et musique du Veilleur, calculés : `scripts/make-sounds.mjs` |
| Modes | 2 | Combat et entraînement |
| Niveaux | 3 | Histoire, Normal, Maître |
| Écrans | 5 | Titre, combat, pause, bilan, réglages d'essai |

## À l'essai, sur la branche `prologue`

| Quoi | Combien | Détail |
| --- | --- | --- |
| Scènes jouées | 5 | Le jour, le soir, la nuit, le choix, l'aube. Voir `PROLOGUE.md` |
| Fins du prologue | 2 | La mère vivante, ou sa tombe |
| Humains | 3 | Le frère, la petite, la mère. Fabriqués par `scripts/humains` |
| Le Veilleur d'Astra | 1 | Nouveau corps, mêmes gestes, mêmes règles. Voir `ANIMATIONS.md` |
| Zones à explorer | Voir `CARTE.md` | Chargées en marchant |
| Veilleurs errants | 9 | 2 à 5 coups chacun, et huit décors de combat |
| Sons du prologue et des corps | 56 | `scripts/make-prologue-sounds.mjs`. Les fichiers commencent par `p-` |
| Sons de la carte | 111, en 2,8 Mo | De vrais enregistrements libres de droits (`art/sounds`), mélangés par `scripts/make-map-sounds.mjs`. Les fichiers commencent par `m-` |

## Ce qu'il faudra pour l'aventure

La carte et les ennemis ordinaires ont un premier essai. Le reste n'est pas commencé, et beaucoup dépend de l'histoire.

| Quoi | Première version | Dépend de |
| --- | --- | --- |
| Une carte à explorer | 1 lieu, 15 à 20 minutes | L'histoire |
| Ennemis ordinaires | 3, avec 2 ou 3 coups chacun | La carte |
| Un deuxième boss | 1 | L'histoire |
| Dialogues | Le prologue en a. Avant et après chaque combat ensuite | L'histoire |
| Campement | 1 lieu calme pour se parler et se soigner | L'histoire |
| Progression | Une amélioration à choisir après chaque combat | Le gameplay |
| Sauvegarde | Les deux réponses du prologue sont gardées. Le reste, à chaque combat gagné | La carte |

**Règle :** un petit nombre de choses très bien faites. Un ennemi de plus ne sert à rien s'il se combat comme un autre.

## Un bon ennemi

Avant d'en créer un, répondre à trois questions :

1. **Qu'apprend-il au joueur ?** Un rythme, une feinte, une réponse nouvelle.
2. **À quoi le reconnaît-on en ombre ?**
3. **Quel est son coup signature ?** Celui dont on parle après.

## Ajouter un coup de boss

1. `src/data/boss.ts` : le nom, le conseil, les impacts et les dégâts.
2. `scripts/gestes/veilleur.mjs` : son geste, en poses clés, puis `node scripts/gestes/greffe.mjs boss`. `src/scene/bossMoves.ts` : ses instants et sa distance.
3. `scripts/make-sounds.mjs` : son bruit d'annonce, différent de tous les autres.
4. `docs/GAMEPLAY.md` : sa ligne dans le tableau. Le test échoue tant qu'elle manque.
5. `npm run balance`, puis le jouer à l'entraînement, dans les trois niveaux.

## Ajouter une attaque de héros

1. `src/data/actions.ts` : ses impacts, la part de chacun et la durée.
2. `src/scene/choreography.ts` : sa mise en scène. Voir `ANIMATIONS.md`.
3. `docs/GAMEPLAY.md` et `docs/ANIMATIONS.md`.
