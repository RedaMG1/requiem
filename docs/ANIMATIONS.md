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
7. **Les gestes du boss se lisent.** On ne touche jamais à l'instant d'un impact pour faire plus joli. Sa lame est tenue, puis part 0,2 s avant de toucher, toujours pareil.
8. **On enchaîne par inertie, pas en fondu.** Le nouveau geste joue seul, tout de suite ; le corps part de sa pose et de sa vitesse réelles, et l'écart s'éteint (`ClipPlayer`, dans `pose.ts`).

## Les bras, les mains et ce qu'elles tiennent

Demande de Reda, 25/12/2026 : surveiller surtout les bras et la tenue des objets. **C'est ce qu'on voit le plus, caméra dans le dos.**

1. **Une main qui tient est fermée** sur ce qu'elle tient, pouce compris. L'objet touche la paume : ni jour, ni objet qui flotte, ni doigt qui le traverse.
2. **Une main vide est au repos**, doigts à peine pliés. Ni raide, ni en poing.
3. **Les bras tombent le long du corps**, coudes proches des côtes. Celui qui porte la lanterne bouge moins que l'autre.
4. **Une arme à deux mains se tient à deux mains.** La gauche va chercher la hampe toute seule (`twoHands` dans `engine.ts`, `holdShaft` dans `reach.ts`).
5. **Le bras est d'une pièce**, de l'épaule au bout des doigts : pas de trou au poignet, dans aucun geste.
6. **De la marche au coup d'épée, le corps passe d'une pose à l'autre**, il ne saute pas (`src/map/handover.ts`).

| Prise | Quand |
| --- | --- |
| `soft` | Main vide |
| `run` | Main vide en plein effort |
| `fist` | Une poignée, un manche, un bâton |
| `hook` | L'anneau de la lanterne |
| `flat` | Paume contre la lame, pour parer |

- Les angles des doigts sont dans `src/scene/hands.ts`, une table par sorte de main : `human` et `watcher`. Le frère et le Veilleur ont **un os par phalange** ; un doigt plié se ferme vers la paume avec un angle positif.
- **La Duelliste, le Colosse et la Mage n'en ont pas** : leurs mains gardent la forme de leur modèle.
- **La petite et la mère non plus, et leurs doigts plient encore à l'envers**, comme ceux du frère avant le 25/12. La cause est corrigée dans `scripts/humains/hands.py` : il suffit de refaire leurs modèles (voir `TECHNIQUE.md`), le jour où l'on reprend le prologue.

**À chaque changement de personnage, d'arme ou de geste**, regarder les mains de près et de dos avant de pousser :

`node scripts/tenue.mjs <dossier> '{"a":{"who":"brother","clip":"Taille","times":[0.3,0.8],"views":[0,120,240],"shot":"right"}}'`

`who` : `town`, `brother`, `duelist`, `colossus`, `mage`, `boss`, `wanderer`. `shot` : `right`, `left`, `full`. Les tests `hands`, `reach` et `assets` gardent le sens des doigts, la hauteur des mains et l'écart des bras.

## Se déplacer et se servir de ses mains

Demande de Reda, 26/12/2026 : plus de souplesse pour marcher, courir et ramasser. Tout est calculé à chaque image, par-dessus la pose de repos.

1. **Un pied posé ne bouge plus**, même si le corps freine, tourne ou s'arrête. C'est en l'air qu'il rattrape son retard. À l'arrêt, un pied mal placé fait un petit pas.
2. **Un pied se pose sur une marche, pas dans la pente** : `treadAt` dans `plan.ts`. Le corps et la caméra, eux, montent sans à-coup.
3. **En marche, le bassin passe par-dessus la jambe qui porte. En course, il s'enfonce dessus, puis s'envole.**
4. **Les bras et la lanterne ont leur propre poids** : ils finissent leur mouvement après le corps. À allure égale, la lanterne pend droit.
5. **Une main va toucher l'objet, l'objet ne vient pas à la main.** On donne un point à `Gesture`, il plie les genoux et le dos juste ce qu'il faut (`stoopFor`).
6. **Un geste s'interrompt à tout instant**, sans saut, et rend la main au joueur aussitôt.

| Mesuré sur le même trajet | Avant | Maintenant |
| --- | --- | --- |
| Glissement des pieds, départ et arrêt au trot | 132 cm | 7 cm |
| Départ et arrêt au sprint | 122 cm | 7 cm |
| Demi-tour | 178 cm | 7 cm |

**Ajouter un objet à ramasser :** copier `src/map/kindling.ts`. C'est une suite d'instants et d'endroits (se baisser, saisir, porter, poser), sans calcul d'angles. Il faut un modèle à demander à Astra, assez fin pour tenir dans sa main : 5 cm environ.

Pour regarder un déplacement ou un geste image par image, le sol marqué tous les 50 cm :

`node scripts/tenue.mjs <dossier> '{"a":{"who":"town","route":[[0,0,0],[0.4,0,4],[1.8,0,0]],"times":[0.5,1,1.9,2.2],"views":[90,180]}}'`

`route` : des lignes `[instant, direction en degrés, allure]`. Ou `"task":"kindle"` pour la veilleuse. Les tests `walker`, `kindling`, `pendulum` et `gait` gardent ces règles.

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

## La forge à gestes

`scripts/gestes` fabrique les gestes du Veilleur, du frère et de la petite à partir de **poses clés** : bassin, reins, torse, tête, poing, un point par où passe la lame, main gauche, pieds. La forge plie les bras et les jambes, trace les courbes, fait partir le bassin avant la lame, et choisit la façon la plus naturelle de tenir l'arme sur tout le geste.

| Fichier | Rôle |
| --- | --- |
| `veilleur.mjs`, `frere.mjs`, `petite.mjs` | Les poses. **C'est ici qu'on anime** |
| `corps.mjs` | Les mesures de chaque corps, et les vieux gestes à retirer |
| `forge.mjs` | Le calcul. Le début du fichier explique ce que dit une pose |
| `greffe.mjs` | Forge, puis écrit dans `public/assets/*.glb`, sans toucher aux maillages ni aux images |
| `mesures.mjs` | Distance de la lame à sa cible, bras trop courts, poignets cassés, à-coups |
| `planche.mjs` | Une planche d'images par geste, de face et de profil |
| `enjeu.mjs` | Les mêmes instants, dans le vrai jeu |

**Après chaque nouvelle version d'un modèle, ou après avoir fusionné un `.glb` :** `node scripts/gestes/greffe.mjs`. Les gestes se refont aux mesures du nouveau corps. Puis `npm test`.

### Le Veilleur

| Geste | Durée | Coups | Silhouette dès 0,3 s |
| --- | --- | --- | --- |
| `Garde` | 3,20 s, en boucle | | Droit, la lame pend à sa droite |
| `Taillade` | 1,80 s | 0,90 | Lame haute, à droite |
| `Enchainement` | 3,10 s | 0,80 · 1,30 · 2,20 | Lame haute, à gauche. Puis au ciel, immobile de 1,66 à 1,99 |
| `Fauche` | 2,30 s | 1,40 | Enroulé et bas |
| `Saignee` | 2,25 s | 1,35 | Pointe vers nous, main gauche tendue |
| `Onde` | 1,78 s | 0,88 dans la pierre | Lame au ciel |
| `Fureur` | 4,93 s | 0,70 · 1,15 · 2,00 · 2,45 · 3,25 · 4,03 dans la pierre | Comme l'enchaînement, plus bas et plus violent |
| `Couperet` | 2,65 s | 1,75 | Le dernier coup du prologue |

Ce qu'il subit : `Touche` (0,70 s), `Choc` (0,95 s), `Repousse` (1,70 s, sa lame parée), `Brise` (1,90 s, à genoux sur son épée), `Abattu` (2,80 s, en boucle), `Releve` (1,00 s), `Chute` (2,70 s). Et `Colere` (3,00 s, le masque se fend à 0,90 s).

**Son habit** vient d'Astra : `art/veilleur.glb`. Pour une nouvelle version, remplacer ce fichier, puis `node scripts/veilleur.mjs` et `npm test`. Le script le met debout, allège ses images, donne cinq anneaux à sa robe et cinq à sa cape, et **refait ses deux mains** (`veilleur-mains.mjs`) : la gauche était figée de travers, la droite avait le pouce du mauvais côté. Il en tire aussi les mains des veilleurs errants (`Mains`). Les gestes ne changent pas.

Son branchement est dans `src/scene/bossMoves.ts` : le geste, ses instants, sa distance, et le moment où la caméra suit la lame levée.

### Le frère et la petite

| Qui | Geste | Durée | Coups |
| --- | --- | --- | --- |
| Frère | `Garde` | 2,40 s, en boucle | |
| Frère | `Taille`, `Estocade`, `Danse`, `Contre`, `Parade` | Ceux de la Duelliste | Les mêmes, plus bas et de plus près, avec la lame brisée |
| Frère | `Assaut` | 1,65 s | 0,56 · 0,80, la nuit du prologue |
| Petite | `Attente` | 1,60 s, en boucle | |
| Petite | `CoupHaut` | 1,55 s | 0,62 |
| Petite | `CoupTravers` | 1,50 s | 0,60 |
| Petite | `CoupPointe` | 1,50 s | 0,60 |
| Petite | `CoupBas` | 1,85 s | 0,90 |

Pour le frère, `roughly` (dans `choreography.ts`) retire les pirouettes et réduit les bonds de la Duelliste.

## Où ça se règle

| Je veux changer… | Fichier |
| --- | --- |
| Le moment d'un impact | `src/data/actions.ts` (héros), `src/data/boss.ts` (boss) |
| Le trajet, les bonds, les tours, la caméra d'une attaque | `src/scene/choreography.ts` |
| Les attaques d'un seul tenant de la Duelliste | `WHOLE`, dans le même fichier |
| Le geste des autres, et la force du buste (`coil` : torsion, `whip` : cambrure, `wind` : temps d'élan) | Les `Move`, dans le même fichier |
| Les gestes du boss, du frère et de la petite | `scripts/gestes`, puis `greffe.mjs` |
| Quel geste pour quelle attaque du boss, et à quelle distance | `src/scene/bossMoves.ts` |
| Ses déplacements et ses réactions | `src/scene/director.ts` |
| Arrêts sur image, ralentis, étincelles, sons | `src/scene/spectacle.ts` |
| La façon dont les gestes s'enchaînent | `src/scene/pose.ts` |
| La robe : enroulement, chocs, manches | `src/scene/cloth.ts` |
| La robe et la cape du Veilleur | `src/scene/skirt.ts`, avec les mêmes ressorts |

Pour regarder une attaque précise : `?actor=duelist&ap=6`, `?actor=boss&open=chain`.

## Qui fait quoi

- **Claude :** le trajet, l'élan du buste, les enchaînements, la caméra, les réactions, les effets.
- **Claude encore :** les gestes du Veilleur, du frère et de la petite, avec la forge.
- **Astra :** les animations de la Duelliste. Sa mission est dans `art/ANIMATIONS.md`, sur la branche `visuels`.

## Où on en est

- [x] Impacts mesurés sur la lame, et corrigés
- [x] Vraies entailles croisées, pour les héros et le boss
- [x] Pirouettes visibles
- [x] Buste qui s'arme et se déroule
- [x] Boss qui encaisse dans le sens du coup
- [x] La Duelliste d'Astra, avec ses jambes et ses sept animations d'un seul tenant
- [x] Les attaques et les réactions du boss, forgées d'un seul tenant
- [x] Des gestes à eux pour le frère et la petite
- [x] Enchaînements par inertie
- [x] Le frère et le Veilleur ont des doigts qui se ferment sur ce qu'ils tiennent ; le Colosse tient sa hallebarde à deux mains
- [x] Les veilleurs errants ont de vraies mains au bout des bras
- [ ] La petite et la mère : doigts à remettre dans le bon sens, avec le prologue
- [ ] Le Colosse et la Mage : leurs robes cachent encore les appuis
