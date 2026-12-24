# Animations et attaques

Le chantier en cours. Une attaque réussie se **sent** : on voit le corps se charger, on attend, ça part d'un coup, et le boss encaisse.

## Les cinq temps d'un coup

| Temps | Durée | Ce qu'on voit |
| --- | --- | --- |
| **Élan** | 260 à 520 ms, jusqu'à 900 pour un ultime | Le corps part dans l'autre sens. Plus le coup est fort, plus on attend |
| **Départ** | 100 ms | Le bassin d'abord, puis les épaules, puis la lame |
| **Impact** | 1 image | La lame est au milieu de sa course, **sur la cible**. Arrêt sur image, étincelles, son |
| **Dépassement** | 130 ms | La lame et le buste passent de l'autre côté, et tiennent |
| **Retour** | 320 ms et plus | Il se relâche, ou enchaîne en partant de là où la lame a fini |

## Les règles

1. **La lame touche au moment des dégâts.** `tests/moves.test.ts` mesure la pointe de l'arme dans chaque geste.
2. **Deux coups qui se suivent partent de côtés opposés.** Le second repart d'où le premier a fini.
3. **Un tour sur soi-même se fait dans le sens du dernier coup.** Pour les héros, c'est la mise en scène qui tourne le corps, jamais le geste.
4. **Le boss encaisse dans le sens de la lame.**
5. **Rien ne saute d'une image à l'autre.** `tests/director.test.ts` joue des combats entiers et le vérifie.
6. **Un choc dure autant pour le joueur au ralenti.** La secousse se compte en temps réel.
7. **Les gestes du boss se lisent.** On ne touche jamais à l'instant d'un impact pour faire plus joli.

## Les attaques des héros

En ms depuis le début. En gras, le coup le plus fort, celui qui porte le cercle.

| Héros | Action | Impacts | Fin | Mise en scène |
| --- | --- | --- | --- | --- |
| Duelliste | Taille | 560 · 800 · **1240** | 2050 | Course, deux entailles croisées, pirouette, et la lame tombe d'en haut |
| Duelliste | Estocade | **1020** · 1440 | 2250 | Elle recule, arme, traverse la nef d'un trait, puis arrache la lame en tournant |
| Duelliste | Danse des lames | **900 · 1300 · 1700 · 2350** | 3300 | Quatre coups autour du boss, le dernier d'un bond |
| Duelliste | Contre | 430 · **690** | 1450 | Elle passe sous son bras en tournant et remonte |
| Colosse | Hache | 780 · **1330** | 2200 | Course lourde, fauchée, tour complet, la hache s'abat |
| Colosse | Coup de bélier | **960** · 1420 | 2300 | Il se ramasse, charge de l'épaule, puis relève la hache |
| Colosse | Séisme | **1500** | 2700 | Un bond de trois mètres |
| Colosse | Contre | **580** | 1450 | Un pas dans la garde, et la hache s'abat |
| Mage | Marque | **860** | 1600 | Elle s'élève en tournant et lance sa braise |
| Mage | Éclat | 1150, puis 170 par marque de plus | 2000, et 170 par marque de plus | Les marques éclatent l'une après l'autre. Le cercle est sur la dernière |
| Mage | Requiem | **1900** | 3100 | Elle flotte, et toute la nef répond |
| Mage | Contre | **520** | 1350 | À bout portant, le souffle la renvoie en arrière |

## Où ça se règle

| Je veux changer… | Fichier |
| --- | --- |
| Le moment d'un impact | `src/data/actions.ts` (héros), `src/data/boss.ts` (boss) |
| Le trajet, les bonds, les tours, la caméra d'une attaque | `src/scene/choreography.ts` |
| Le geste, et la force du buste (`coil` : torsion, `whip` : cambrure, `wind` : temps d'élan) | Les `Move` en haut du même fichier |
| Les gestes et réactions du boss | `src/scene/director.ts` |
| Arrêts sur image, ralentis, étincelles, sons | `src/scene/spectacle.ts` |
| La façon dont les gestes se mélangent | `src/scene/pose.ts` |

Pour regarder une attaque précise : `?actor=duelist&ap=6`, `?actor=boss&open=chain`.

## Qui fait quoi

- **Claude :** le trajet, l'élan du buste, les enchaînements, la caméra, les réactions, les effets.
- **Astra :** des animations complètes, une par attaque. Sa mission est dans `art/ANIMATIONS.md`, sur la branche `visuels`.

## Où on en est

- [x] Impacts mesurés sur la lame, et corrigés
- [x] Vraies entailles croisées, pour les héros et le boss
- [x] Pirouettes visibles
- [x] Buste qui s'arme et se déroule
- [x] Boss qui encaisse dans le sens du coup
- [ ] Taille en une seule animation (Astra)
- [ ] Les six autres animations de la Duelliste (Astra)
- [ ] Le Colosse et la Mage
- [ ] Des jambes : les robes cachent les appuis. Le nouveau modèle de la Duelliste règle ce point
