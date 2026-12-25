# Gameplay

Les règles du combat, telles qu'elles sont dans le jeu aujourd'hui. Les chiffres viennent de `src/data` : un test vérifie que ce document dit la même chose que le code.

## L'idée

Chacun joue à son tour, mais **le tour de l'ennemi se joue en temps réel**. On choisit au calme, on se défend au réflexe. Le plaisir vient de là : lire un geste, appuyer au bon moment, et rendre le coup.

Trois promesses à tenir partout dans le jeu :

1. **On comprend toujours pourquoi on a raté.** Trop tôt, trop tard, mauvaise touche : c'est affiché.
2. **Tout coup peut être évité.** Aucun dégât obligatoire.
3. **Bien se défendre fait gagner.** La défense rapporte autant que l'attaque.

## Un tour

- L'ordre dépend de la vitesse. Les prochains tours sont affichés en haut à gauche.
- **Héros :** le temps s'arrête. On choisit entre attaque, compétence, ultime, soin, relever, et Rempart pour le Colosse.
- **Boss :** il attaque, on se défend.
- **PA (points d'action) :** de 0 à 9 par héros. Ils paient les compétences et les ultimes.

### Touches à son tour

Une touche lance l'action tout de suite, sans souris ni menu à parcourir. Elle est écrite à côté de l'action, avec la lettre du clavier du joueur.

| Action | AZERTY | QWERTY | Manette |
| --- | --- | --- | --- |
| Attaque | F | F | RB |
| Compétence | E | E | X |
| Ultime | A | Q | RT |
| Soin | Z | W | Y |
| Rempart (Colosse) | R | R | LB |
| Relever | C | C | LT |

- **Soigner ou relever qui ?** A, Z, E (Q, W, E en QWERTY) pour le premier, deuxième ou troisième allié. F valide celui qui est choisi, Retour arrière annule.
- Flèches et Entrée marchent aussi, et le doigt sur un écran tactile. **Pas la souris** : son curseur ne se montre que dans les menus.
- Une défense ou une frappe juste en retard ne lance rien : F, Espace et Entrée ne comptent pas pendant les 300 premières ms du tour, sauf si le joueur a déjà bougé dans le menu.

## Se défendre

| Réponse | Touche | Contre quoi | Ce qu'on gagne |
| --- | --- | --- | --- |
| Parade | F | Tout coup d'arme | 1 PA, de la Rupture, et la contre-attaque |
| Parade parfaite | F, à 60 ms de l'impact ou moins | Tout coup d'arme | 2 PA, plus de Rupture. Sur la Fauche : 1 PA pour chaque héros, même parfaite |
| Esquive | D | Tout coup d'arme | Rien, mais elle est plus facile |
| Saut | Espace | L'onde au sol | Rien |

Un appui raté bloque la défense : 300 ms pour la parade, 400 ms pour l'esquive et le saut. Marteler ne marche pas.

### Niveaux

| | Histoire | Normal | Maître |
| --- | --- | --- | --- |
| Fenêtre de parade | 220 ms | 170 ms | 130 ms |
| Fenêtre d'esquive | 320 ms | 290 ms | 260 ms |
| Fenêtre de saut | 360 ms | 330 ms | 300 ms |
| Retard toléré | 80 ms | 60 ms | 40 ms |
| Vitesse du temps avant l'impact | × 0,35 | × 0,5 | × 1 |
| Cercle de timing | oui | oui | non |
| Dégâts reçus | × 0,7 | × 1 | × 1 |

### Contre-attaque

- Parer **tous** les coups parables d'une attaque la déclenche toute seule.
- 60 dégâts, + 15 par coup de plus dans l'attaque.
- Toutes les parades parfaites : dégâts × 1,5.
- Fauche parée : chaque héros debout contre-attaque, pour 40 chacun.

## Les héros

| Héros | PV | Vitesse | Attaque | Compétence, 3 PA | Ultime, 6 PA |
| --- | --- | --- | --- | --- | --- |
| Duelliste | 100 | 12 | Taille : 40 | Estocade : 120 | Danse des lames : 4 × 55 |
| Colosse | 160 | 7 | Hache : 50 | Coup de bélier : 110, retarde le boss d'un tiers de tour | Séisme : 220, retarde le boss d'un demi-tour |
| Mage | 80 | 9 | Marque : 25, et pose une marque (4 au plus) | Éclat : 60 par marque | Requiem : 100, + 60 par marque, et 30 PV à l'équipe |

- **Duelliste, Élan :** chaque parade ajoute 25 % à sa prochaine attaque, jusqu'à 100 %. *Elle récompense la prise de risque.*
- **Colosse, Rempart (1 PA) :** il prend le prochain coup destiné à un allié. *Il protège et ralentit.*
- **Mage, Marques :** elle prépare, puis fait tout éclater. *Elle récompense la patience.*

**Frappe juste :** pendant ses propres attaques, appuyer quand le cercle se ferme ajoute 30 % des dégâts de toute l'attaque.

**Soins :** 3 fioles pour l'équipe, 60 PV chacune. Relever un allié le ramène à 40 % de sa vie.

## Rupture

Une jauge de 0 à 100 sous la vie du boss. Pleine, il est **brisé** : il perd un tour et subit × 1,5.

| Action | Rupture |
| --- | --- |
| Parade | 10 |
| Parade parfaite | 16 |
| Contre-attaque | 10 |
| Attaque | 3 |
| Compétence | 6 (bélier : 14) |
| Ultime | 12 (Séisme : 24) |
| Frappe juste | 3 en plus |

## Le Veilleur

2 000 PV, vitesse 16. Sous 50 % de vie, il entre en **colère** : vitesse + 15 %, et la Fureur remplace l'Enchaînement.

| Coup | Cible | Dégâts | Impacts | Réponse |
| --- | --- | --- | --- | --- |
| Taillade | 1 héros | 50 | 0,9 s | Parade ou esquive |
| Enchaînement | 1 héros | 3 × 30 | 0,8 · 1,3 · 2,2 s | Parade ou esquive |
| Onde | Les trois | 45 | 1,2 s | Saut |
| Fauche | Les trois | 35 | 1,4 s | Parade ou esquive |
| Saignée | 1 héros | 55, et 2 PA perdus | 1,35 s | Parade ou esquive |
| Fureur | 1 héros, puis les trois | 5 × 30, puis onde 35 | 0,7 · 1,15 · 2 · 2,45 · 3,25 · 4,35 s | Parade ou esquive, puis saut |

Il ne fait jamais trois fois de suite le même coup.

## Fin de combat

Victoire : un rang selon la part de coups évités. **S** à 95 % (avec un tiers de parades parfaites), **A** à 85 %, **B** à 65 %, **C** sinon. Le meilleur combat de chaque niveau est gardé.

## Équilibre visé

En Normal, sur 500 combats simulés (`npm run balance`). Réussites supposées, pas de vrais joueurs.

| Joueur | Victoires aujourd'hui | Objectif | Durée |
| --- | --- | --- | --- |
| Débutant | 21 % | 10 à 40 % | 3,8 min |
| Moyen | 95 % | 60 à 96 % | 2,8 min |
| Bon | 100 % | 93 % et plus | 2,1 min |

Entre un peu trop facile et un peu trop dur, on penche vers le facile : c'est le choix de Reda.
