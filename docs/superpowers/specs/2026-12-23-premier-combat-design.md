> Copie de la conception validée le 23/12/2026. Version vivante : https://claude.ai/artifact/AKBJ4HreUQ9kEtvnRcQcM5

> Gardé pour mémoire. L'état actuel du jeu est décrit dans `docs/GAMEPLAY.md` et les documents cités par le `README.md`.
>
> **Modifiée le 24/12/2026** par `2026-12-24-amelioration-combat-design.md` : fenêtres de défense, vie du boss, nouveaux coups, ultimes, Rupture, niveaux de difficulté. Là où les deux se contredisent, c'est l'autre document qui compte.

# Conception du premier combat

Dec 23, 2026 · @Reda

## Objectif

Le premier combat de Requiem, complet et jouable du début à la fin dans le navigateur. Il servira de base au reste du jeu. Rien d’autre n’est développé tant qu’il n’est pas validé.

Il doit répondre à une question : **est-ce que parer, esquiver et sauter donne envie de recommencer ?**

| Dans ce combat | Plus tard |
| --- | --- |
| 3 héros contre 1 boss | Exploration et map |
| Parade, esquive, saut | Histoire, dialogues, noms définitifs |
| Menus, sons, musique, victoire et défaite | Niveaux, équipement, sauvegarde |
| Clavier, souris et manette sur PC | Téléphone |

À éviter absolument : un combat joli mais mou, où l’on ne sait pas pourquoi on a raté une parade.

## Déroulé

Chacun joue à son tour selon sa vitesse, et les 6 prochains tours sont toujours affichés (4 sur une petite fenêtre).

1. **Tour d’un héros.** Le temps s’arrête. Tu choisis Attaque, Compétence, Soin ou Relever. L’attaque porte un nom par héros : Taille, Hache, Marque.
2. **Tour du boss.** Il vise un héros ou tout le groupe, et tu défends en temps réel.
3. **À la moitié de sa vie,** une courte scène montre son masque qui se fissure. Il accélère et change ses enchaînements.
4. **Fin.** Victoire : écran de bilan avec tes parades réussies et ta durée. Défaite, quand les trois héros sont à terre : tu recommences en un appui.

**Points d’action (PA) :** chaque héros a les siens, de 0 à 9. Une attaque ou une parade rapporte 1 PA.

**Soin :** 3 fioles pour toute l’équipe, 60 PV chacune. **Relever** un allié le ramène à 40 % de sa vie. Les deux prennent le tour du héros.

## Défenses

Trois touches, une réponse par type de coup. Ces durées sont un point de départ, à régler en jouant.

*Chart: La parade laisse bien moins de temps que l’esquive (fenêtres de défense · valeurs de départ)*

Moment où l’appui compte, par rapport à l’impact\
Saut\
Esquive\
Parade

| Défense | Clavier | Manette | Réussie | Contre |
| --- | --- | --- | --- | --- |
| Parade | F | RB | 0 dégât, +1 PA | Coups d’arme |
| Esquive | D | B | 0 dégât | Coups d’arme |
| Saut | Espace | A | 0 dégât | Onde au sol |

- **Contre-attaque :** parer tous les coups d’une attaque la déclenche. Dégâts et mise en scène : document du 24/12, partie 6.
- **Attaque de groupe :** un seul appui défend pour les trois héros.
- **Pas de martelage :** un appui raté bloque la défense 300 ms (parade) ou 400 ms (esquive, saut). Un appui réussi la libère aussitôt.
- **On comprend ses erreurs :** après chaque coup, l’écran affiche « trop tôt » ou « trop tard ».

## Les trois héros

Chacun a sa propre façon de jouer, et les trois se complètent.

| Héros | PV | Vitesse | Attaque (+1 PA) | Compétence (3 PA) |
| --- | --- | --- | --- | --- |
| Duelliste | 100 | 12 | 40 | Estocade : 120 |
| Colosse | 160 | 7 | 50 | Coup de bélier : 110, et retarde le prochain tour du boss d’un tiers |
| Mage | 80 | 9 | 25, et pose 1 marque (4 max) | Éclat : 60 par marque, puis les efface |

- **Duelliste, Élan :** chacune de ses parades augmente sa prochaine attaque de 25 %, jusqu’à +100 %.
- **Colosse, Rempart (1 PA, prend son tour) :** il défend à la place du prochain allié visé.
- **Mage, Marques :** elles restent sur le boss jusqu’à l’Éclat, soit 240 dégâts au maximum.

## Le boss

Un géant au masque blanc, armé d’une grande lame : 1 400 PV, vitesse 16. Il joue à peu près une fois pour deux tours de héros.

| Coup | Cible | Dégâts | Impacts après le début du geste |
| --- | --- | --- | --- |
| Taillade | 1 héros | 50 | 0,9 s |
| Enchaînement | 1 héros | 3 × 30 | 0,8 s, 1,3 s, puis 2,2 s (retardé) |
| Onde au sol | Les trois | 45 | 1,2 s |

**Sous 50 % de vie :** vitesse +15 %. L’enchaînement passe à 5 coups, dont 2 retardés, et se termine par une onde à 35 dégâts. Il faut donc passer de la parade au saut.

**Lisibilité :** chaque coup a son geste et son bruit de préparation. L’onde fait rougeoyer le sol avant de partir. Le boss choisit au hasard, mais jamais trois fois de suite le même coup.

**Équilibre estimé** en simulant 500 combats par niveau de joueur, avec des taux de réussite supposés. Seul un vrai test le confirmera.

| Joueur | Parades réussies | Victoires | Durée d’une victoire |
| --- | --- | --- | --- |
| Débutant | 15 % | 4 % | 3 min |
| Moyen | 40 % | 80 % | 3 min |
| Bon | 65 % | 99 % | 2 min |

## Image et son

Une ruine presque noire, éclairée par 100 bougies, en or et rouge sombre. **Les bougies sont la vie de l’équipe :** elles s’éteignent quand tu prends des coups et se rallument quand tu te soignes.

```
 ORDRE   Duelliste > BOSS > Mage > Duelliste > BOSS > Colosse

                 GÉANT AU MASQUE BLANC
              [##############--------]


                       (boss)

        (mage)   (duelliste)   (colosse)

 > Attaque     +1 PA      DUELLISTE [########] PA 2
   Estocade     3 PA      COLOSSE   [######--] PA 1
   Soin         x3        MAGE      [###-----] PA 3
```

| Moment | Ce qu’on ressent |
| --- | --- |
| Tour d’un héros | Caméra derrière lui, calme, le temps de réfléchir |
| Tour du boss | Caméra derrière le héros visé, qui montre le geste en entier |
| Parade réussie | Bref arrêt sur image, étincelles, son métallique net |
| Contre-attaque | Ralenti et caméra qui se rapproche |
| Coup reçu | Choc sourd, image qui tremble, bougies soufflées |

Une option réduit les tremblements et les flashs. Une musique tourne en boucle et s’intensifie dans la seconde moitié.

## Technique

TypeScript, Babylon.js, React et Vite, publié en site statique sur Vercel. Aucun serveur pour l’instant.

*Diagram: Le moteur de combat ne dépend pas de l’affichage (architecture · le moteur décide, le reste affiche)*

Données · héros, coups, dégâts, temps d’impact\
Commandes · clavier, manette\
Moteur de combat · TypeScript pur, testable sans 3D · tours, dégâts, fenêtres de défense\
événements : impact, parade, tour suivant\
Scène 3D · Babylon.js\
Interface · React\
Son · Babylon.js

Le jeu pourra grandir sans réécrire le combat : un nouvel ennemi, c’est surtout de nouvelles données et un modèle.

- **Timing :** calculé en millisecondes sur l’horloge du jeu, jamais en nombre d’images. Même exigence à 60 et à 144 Hz, ralentis compris.
- **Réglages en direct :** un panneau de test modifie les fenêtres de défense et les dégâts sans relancer le jeu.
- **Performance :** premier chargement sous 15 Mo, 60 images par seconde sur un PC portable sans carte graphique dédiée. La résolution baisse toute seule si ça rame.
- **Fichiers 3D :** modèles .glb compressés (Meshopt), textures KTX2, bougies dessinées en une seule fois.
- **Tests automatiques :** ordre des tours, dégâts, PA et fenêtres de défense.

**Modèles et animations :** l’[Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) et [sa suite](https://quaternius.com/packs/universalanimationlibrary2.html) ont une version gratuite, sous licence CC0 et au format glTF. Les personnages restent à choisir, avec une licence vérifiée pour chacun.

### Options écartées

| Option | Pourquoi non |
| --- | --- |
| 2D illustrée (Phaser) | Plus légère, mais chaque coup est à dessiner et la caméra reste presque fixe |
| 2.5D | Beaucoup de charme, mais les mêmes dessins à faire, plus les décors 3D |
| Three.js | Plus léger, mais une bonne partie du moteur de jeu serait à construire |

## Le combat est complet quand

- [ ] On peut le jouer de l’écran titre au bilan, puis recommencer, sans recharger la page
- [ ] Les 3 héros ont leur attaque, leur compétence et leur particularité
- [ ] Les 3 coups du boss et sa seconde moitié fonctionnent
- [ ] Parade, esquive, saut et contre-attaque répondent au clavier et à la manette
- [ ] Chaque défense ratée dit si c’était trop tôt ou trop tard
- [ ] Sons, musique, caméra et bougies sont en place
- [ ] Les objectifs de chargement et de fluidité sont mesurés et tenus
- [ ] Reda y a joué et a dit « c’est bon »

Le dernier point décide de la suite : l’exploration et l’histoire ne commencent qu’après.

## Choix à vérifier

Ces points n’ont pas été discutés. Ce sont des propositions de Claude, à corriger si besoin.

- **PC d’abord,** au clavier et à la manette. Le téléphone viendra plus tard.
- **Le combat est gardé comme base** du vrai jeu. Seuls les visuels sont provisoires.
- **Touches :** F parade, D esquive, Espace saut. Elles tombent au même endroit en AZERTY et en QWERTY.
- **Soins partagés :** 3 fioles pour l’équipe, au lieu de 2 soins pour un héros seul.
- **Tous les chiffres** (vie, dégâts, durées) sont là pour être réglés en jouant.

**À décider avant de coder :** où mettre le projet, dans un dossier de ton PC ou dans un dépôt GitLab ?
