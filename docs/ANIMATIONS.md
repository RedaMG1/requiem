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
5. **Rien ne saute d'une image à l'autre.** `tests/director.test.ts` joue des combats entiers et le vérifie. Un nouveau geste s'annonce (`renew`), et arrive toujours en fondu.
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

## Les animations d'un seul tenant

Chaque attaque de la Duelliste est **une seule animation**, faite par Astra et jouée à sa vitesse, sans posture ajoutée par le code. Seul le contre à trois en reprend un morceau : la première entaille de `Taille`, puis son bond en arrière. Le jeu ne règle que le trajet, les bonds, les tours et la caméra.

| Animation | Durée | Coups | Côté où part la lame |
| --- | --- | --- | --- |
| `Garde` | 2,40 s, en boucle | | |
| `Taille` | 2,05 s | 0,56 · 0,80 · 1,24 | sa gauche, sa droite, tout droit |
| `Estocade` | 2,25 s | 1,02 · 1,44 | tout droit, sa droite |
| `Danse` | 3,30 s | 0,90 · 1,30 · 1,70 · 2,35 | gauche, droite, gauche, tout droit |
| `Contre` | 1,45 s | 0,43 · 0,69 | gauche, droite |
| `Parade` | 0,42 s | 0 | Lame en travers dès l'appui, immobile. Le choc ne part qu'au contact |
| `Esquive` | 0,48 s | | |

Elle emprunte cinq gestes à l'ancien pack (`Hit_A`, `Death_A`, `Lie_StandUp`, `Use_Item`, `Jump_Full_Short`). `scripts/retarget.mjs` les adapte à son corps et repose ses pieds au sol.

**Pour livrer une nouvelle version :** remplacer `art/duelist.glb`, lancer `node scripts/assets.mjs`, puis `npm test`. Les tests vérifient les durées, l'instant et le côté de chaque coup.

## Où ça se règle

| Je veux changer… | Fichier |
| --- | --- |
| Le moment d'un impact | `src/data/actions.ts` (héros), `src/data/boss.ts` (boss) |
| Le trajet, les bonds, les tours, la caméra d'une attaque | `src/scene/choreography.ts` |
| Les attaques d'un seul tenant de la Duelliste | `WHOLE`, dans le même fichier |
| Le geste des autres, et la force du buste (`coil` : torsion, `whip` : cambrure, `wind` : temps d'élan) | Les `Move`, dans le même fichier |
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
- [x] La Duelliste d'Astra, avec ses jambes et ses sept animations d'un seul tenant
- [ ] Les attaques du boss en une seule animation chacune (Astra, mission dans `art/boss/ANIMATIONS.md`)
- [ ] Le Colosse et la Mage : leurs robes cachent encore les appuis
