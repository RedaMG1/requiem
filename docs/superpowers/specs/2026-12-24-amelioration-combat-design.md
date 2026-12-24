# Requiem : amélioration du premier combat

Demande de Reda, le 24/12/2026 : la parade est trop dure (« add a slow motion »), et le jeu doit être plus fluide, plus beau, avec de meilleures animations et un combat plus riche. Complète `2026-12-23-premier-combat-design.md`. **En cas de contradiction, ce document l'emporte.**

Toutes les durées sont en temps du jeu, sauf mention contraire : pendant un ralenti, elles durent plus longtemps pour le joueur.

## 1. Une parade juste

| | Histoire | Normal (par défaut) | Maître |
| --- | --- | --- | --- |
| Fenêtre de parade, avant l'impact | 220 ms | 170 ms | 130 ms |
| Fenêtre d'esquive | 320 ms | 290 ms | 260 ms |
| Fenêtre de saut | 360 ms | 330 ms | 300 ms |
| Tolérance après l'impact | 80 ms | 60 ms | 40 ms |
| Vitesse du temps avant l'impact | × 0,35 | × 0,5 | × 1 |
| Cercle de timing | oui | oui | non |
| Dégâts reçus | × 0,7 | × 1 | × 1 |

- **Ralenti :** il commence 320 ms avant l'impact, ou 40 ms avant l'ouverture de la fenêtre si elle s'ouvre plus tôt. Il s'arrête dès que la défense est lancée ou que le coup est tombé. C'est une aide à la défense : « Réduire les effets » ne le coupe pas.
- **Cercle :** il apparaît 720 ms avant l'impact, se referme sur chaque héros visé et atteint sa cible exactement à l'impact. Il s'allume quand la réponse conseillée serait acceptée, s'éteint tant qu'un appui raté bloque la défense, et porte la touche à presser. (L'esquive, plus tolérante, passe déjà un peu avant qu'il ne s'allume.) Sa couleur dit quoi faire : or pour parer ou esquiver, bleu pour esquiver seulement, rouge orangé pour sauter. La lame du boss chauffe dans la même couleur.
- **Parade parfaite :** appui à 60 ms ou moins de l'impact. Rapporte 2 PA au lieu de 1 et remplit davantage la Rupture.
- **Trop tard :** un appui en retard est signalé, mais ne bloque plus la défense du coup suivant.
- **Son immédiat :** pendant une attaque, chaque appui s'entend tout de suite, accepté ou non. La musique s'étouffe tant que le temps ralentit.
- Le choix du niveau se fait sur l'écran titre et en pause, à la souris ou aux flèches gauche et droite. Il est gardé dans le navigateur, et vaut dès le coup suivant.
- Le premier coup du boss est toujours une Taillade, le plus simple à lire. Le nom de chaque coup s'affiche, avec sa réponse, sauf en Maître où seul le nom reste.

**Entraînement.** Depuis l'écran titre ou après une défaite. Le boss attaque sans fin, personne ne tombe, et la vie revient après chaque attaque. On choisit le coup à travailler (haut et bas, ou un clic) parmi les six, ou tous à la suite. La série en cours, la meilleure et les parades parfaites restent affichées. Une ligne montre où est tombé le dernier appui par rapport à l'impact, la zone acceptée et la zone parfaite, et dit de combien il a manqué. Il suit le niveau choisi.

**Réglages d'essai.** La touche T ouvre un panneau qui change en direct les fenêtres, la tolérance, la vitesse du ralenti et les dégâts du niveau en cours, et permet de les copier. Il ne garde rien après un rechargement.

## 2. Fluidité

- Tous les effets, tous les sons et tous les niveaux de qualité sont préparés pendant le chargement. Rien n'est compilé ni téléchargé pendant le combat. (Si le réseau est très lent, le jeu n'attend pas les sons plus de 8 s.)
- Les pièces fixes d'un personnage sont fusionnées par matière.
- Cinq niveaux de qualité : haute, moyenne, légère, basse, minimale. Un ordinateur commence en haute, un écran tactile en moyenne. Sous 56 images par seconde pendant 2 s, on descend d'un cran, seulement quand c'est au joueur de choisir ou hors combat. Après une minute sans accroc, on redonne sa chance au niveau quitté. Un écran rapide, au-dessus de 90 images par seconde, remonte après 12 s. Un niveau qui a ramé deux fois n'est plus jamais proposé. Les trois premières secondes, et celles qui suivent un changement de taille ou une absence, ne comptent pas. Si le plus léger ne change rien, l'écran est bridé : on revient à la belle image.
- Si le téléphone vide la carte graphique pendant qu'on est dans une autre application, le jeu refait son image au retour.
- L'interface et les sons répondent à l'appui lui-même, sans attendre l'image suivante.

Limites vérifiées par `scripts/perf`, sur le combat complet : 90 dessins par image au plus, ombres et reflets compris ; 150 000 triangles ; 150 Ko de mémoire jetée par image ; aucun programme graphique ni aucune texture créés pendant le combat.

## 3. Combat plus riche

- **Frappe juste :** pendant l'attaque, la compétence ou l'ultime d'un héros, appuyer quand le cercle se ferme sur le boss donne × 1,3 aux dégâts du coup. La fenêtre est celle de la parade du niveau. F, Espace, Entrée, un clic ou un toucher de la scène, RB ou A à la manette. Un appui trop tôt annule le bonus de ce coup ; à plus de 420 ms de l'impact, il est ignoré.
- **Rupture :** une jauge de 0 à 100 sous la vie du boss. Parade +10, parade parfaite +16, contre-attaque +16, attaque +3, compétence +6 (bélier +14), ultime +12 (Séisme +24), frappe juste +3 en plus. À 100, à la fin de l'action en cours, le boss est **brisé** : il perd un tour et subit × 1,5 jusqu'à son tour suivant. La jauge repart à 0 et ne monte pas pendant ce temps. Si la colère arrive en même temps, elle passe d'abord.
- **Ultimes, 6 PA :**

| Héros | Ultime | Effet |
| --- | --- | --- |
| Duelliste | Danse des lames | 4 coups de 55, l'Élan compte pour tous |
| Colosse | Séisme | 220 dégâts, retarde le boss d'un demi-tour |
| Mage | Requiem | 100 dégâts, +60 par marque (consommées), rend 30 PV à chaque héros debout |

- **Deux nouveaux coups du boss :**

| Coup | Cible | Dégâts | Impact | Réponse |
| --- | --- | --- | --- | --- |
| Fauche | Les trois | 35 | 1,4 s | Parade ou esquive, un seul appui pour tous. Parée : +1 PA à chacun, même parfaite |
| Saignée | 1 héros | 55, et retire 2 PA | 1,35 s | Esquive seulement |

- **Rempart** prend les coups qui visent un seul héros, Saignée comprise. Il ne détourne ni la Fauche ni l'Onde, et reste levé.
- **Vie du boss :** 2 000 PV au lieu de 1 400, pour compenser les nouveaux dégâts.
- **Équilibre en Normal**, sur 500 combats simulés par niveau de joueur (taux de réussite supposés, temps de réflexion de 4 s par tour, ralentis non comptés) :

| Joueur | Victoires | Durée d'une victoire | Objectif |
| --- | --- | --- | --- |
| Débutant | 12 % | 3,9 min | 10 à 40 % |
| Moyen | 91 % | 3,0 min | 60 à 93 % |
| Bon | 100 % | 2,3 min | 93 % et plus |

## 4. Animations et image

- Traînée lumineuse derrière chaque lame.
- Manches amples à la place des bras d'origine, et armes dessinées par le code : lame d'exécution, épée fine, grande hache, crosse à lanterne.
- Tissus brodés, avec un emblème par personnage. Le col suit le corps, l'ourlet traîne.
- Le boss met tout son poids dans chaque coup : il se fléchit et se penche. Une parade renvoie sa lame et le repousse. Brisé, il s'agenouille.
- Reflets des bougies et de la rosace sur le sol, brume basse, vitraux latéraux. Le métal et la cire reflètent la nef.
- Pendant le ralenti, le cadre se resserre, les bords s'assombrissent et la couleur se retire. Chaque ultime a ses plans.
- **Ouverture** de 3,4 s, qu'on peut passer : la nef est noire, les bougies s'allument une à une et la caméra monte jusqu'au visage du Veilleur.
- Un coup reçu laisse une trace claire sur la barre de vie, qui se vide ensuite.

- **Regards :** chacun suit des yeux ce qui compte. Le boss regarde celui qu'il va frapper, les héros regardent le boss. La tête tourne de 32° au plus sur le côté, jamais d'un coup. À terre ou brisé, on ne regarde plus rien.
- **Colère :** des braises montent du boss jusqu'à la fin du combat.
- **Lumière :** des rais pâles tombent de la rosace jusqu'au sol de la nef.
- **Dernier plan :** le boss tombe au ralenti, les bougies de sa couronne s'éteignent une à une, puis le jour se lève derrière la rosace. L'interface s'efface. Le bilan arrive après 4,2 s, ou dès qu'on appuie sur Entrée.
- **Acier :** le tranchant de chaque lame est plus clair que son plat, pour la suivre des yeux dans le noir.

## 5. Confort et envie de rejouer

- **Luminosité :** un curseur de 70 % à 160 %, par pas de 10, sur l'écran titre et en pause. Gardé dans le navigateur.
- **Rang :** une victoire reçoit un rang, d'après la part de coups évités.

| Rang | Coups évités | En plus |
| --- | --- | --- |
| S | 95 % et plus | un tiers des parades au moins sont parfaites, et il y en a au moins une |
| A | 85 % et plus | |
| B | 65 % et plus | |
| C | toute autre victoire | |

- **Record :** le meilleur combat de chaque niveau est gardé dans le navigateur : d'abord le rang, puis la durée. L'écran titre le montre sous le niveau choisi, et le bilan annonce un nouveau record. L'entraînement ne compte pas, ni un combat dont les réglages ont été changés avec T. Si le niveau a changé en route, le combat compte pour le plus facile des niveaux joués.
- **Vibrations :** à la manette et sur un téléphone qui sait vibrer, on sent les parades, les coups reçus et les coups forts. « Réduire les effets » les coupe.
- **Téléphone tenu droit :** le cadre s'élargit pour garder le héros visé à l'image. Le conseil de tourner le téléphone s'efface après quelques secondes. Les lignes du menu font au moins 44 px de haut au doigt, et un bouton met le combat en pause.

## Hors de cette passe

Exploration, histoire, sauvegarde, équipement : inchangé, après validation du combat. Un vrai réglage pour téléphone reste à faire : cette passe le rend jouable, sans plus.
