# Feuille de route

Mise à jour le 26/12/2026.

## Où on en est

**Étape 1 : un premier combat excellent.** Le 24/12, Reda a dit de le garder comme ça pour l'instant : il suffit comme exemple.

- [x] Combat complet, du titre au bilan
- [x] Parade plus juste : ralenti, cercle, trois niveaux, entraînement
- [x] Contre-attaque, et choix entre parade et esquive
- [x] Une touche par action à son tour, comme dans Clair Obscur : plus besoin de la souris
- [x] La Duelliste d'Astra et ses attaques animées d'un seul tenant
- [x] Personnages plus réalistes : tissus, acier, masques sculptés, vraies mains
- [ ] En pause : animations du Colosse et de la Mage, quatre retouches sur la Duelliste

**Étape 2, à l'essai : l'aventure.** Sur la branche `prologue`. Le jeu commence chez le frère, puis on part vers la ville et la cathédrale.

- [x] Le prologue de Reda, joué du début à la fin : la leçon, le repas, la nuit, le choix, l'aube. Voir `PROLOGUE.md`
- [x] Trois personnages réalistes, faits d'après les images de Reda : le frère, la petite, la mère
- [x] Le frère devient le héros de la carte et des combats
- [x] Attaques refaites : le Veilleur, le frère et la petite. Voir `ANIMATIONS.md`
- [x] Petits sons du prologue et des combats
- [x] Sons et musique de la carte : pas selon le sol, un air par lieu, cinq nouveaux morceaux. Branche `sons`, à valider par Reda. Voir la partie Son de `DIRECTION-ARTISTIQUE.md`
- [x] La première carte, après le prologue. Voir `CARTE.md`
- [x] Carte agrandie, sur la branche `map-agrandie` : cinq lieux et six veilleurs de plus, marche et sprint plus rapides
- [x] Façades et matières de la ville refaites, herbes, lierre, et dix veilleuses à découvrir. Branche `batiments`, qui réunit aussi la carte agrandie et les sons
- [x] Le prologue refait dans le style de la ville : on marche soi-même, caméra dans le dos, dialogues plus profonds mais provisoires. Branche `prologue-dos`
- [x] Le Veilleur d'Astra, dans la cathédrale et dans le prologue, avec les gestes et les règles d'avant. Branche `veilleur-astra`
- [x] La lanterne d'Astra dans la main du frère, en ville et dans le prologue. Même branche
- [x] La cathédrale, les menus et l'affichage de combat dans le style de la ville. Le frère porte son nom dans les combats. Branche `direction-artistique`, qui réunit tout
- [x] Les bras et les mains : doigts qui se ferment sur l'épée, la lanterne et la hampe, bras le long du corps, vraies mains aux veilleurs errants. Le curseur ne se montre que dans les menus. Même branche. Voir `ANIMATIONS.md`
- [x] Le rendu des deux images de Reda dans la ville, les combats et la cathédrale : fenêtres qui réchauffent la rue, ombres lisibles, matières peintes. Branche `rendu-film`. Voir `DIRECTION-ARTISTIQUE.md`
- [x] Tous les essais automatiques rejoués et la fluidité mesurée, le 26/12, sur `rendu-film` : 891 et 34 essais passés, toutes les limites tenues
- [x] Des gestes plus souples en ville : marche, course, départs, virages et arrêts refaits, lanterne qui a son poids, veilleuse ramassée et allumée à la main, portes de la cathédrale poussées. Branche `gestes-souples`, partie de `rendu-film`. Voir `ANIMATIONS.md`
- [x] Le pack de sons : de vrais enregistrements pour les bruits de la ville, accordés aux nouveaux gestes, et tout rangé par dossiers pour le PC de Reda. Branche `sons-et-voix`, partie de `gestes-souples`. Voir la partie Son de `DIRECTION-ARTISTIQUE.md`
- [x] Coups, parades et esquives en vrai acier dans tous les combats, Veilleur compris. Reda l'a accepté le 26/12, après avoir pu les comparer. Ses annonces n'ont pas changé. Branche `sons-et-voix`
- [x] Un bouton « Mission » en ville, touche J : il rappelle l'objectif et les flammes déjà allumées. Textes dans un seul fichier, `src/data/mission.ts`. Branche `mission`, partie de `sons-et-voix`. Voir `CARTE.md`
- [ ] Le Colosse, la Mage et le veilleur errant dans ce rendu : modèles demandés à Astra, message prêt
- [ ] **En cours : l'avis de Reda**, puis entrée dans `main`

`essai-map` garde l'ancien essai de carte, avec la Duelliste.

## En attente d'une réponse

- **L'histoire :** les cinq questions de `HISTOIRE.md`, une par une. Le nouveau début est écrit, dans `SCENES-DU-DEBUT.md`.
- **Le prologue :** les répliques provisoires, que Reda va retravailler dans `src/prologue/script.ts`, et deux idées à confirmer. Voir `PROLOGUE.md`.
- **Voix des dialogues :** outils comparés (https://claude.ai/artifact/BDRuciujKXwDE2GeWH4Etc) et court essai fait, le 26/12. Conseil : ElevenLabs. Reda choisit l'outil et ouvre lui-même le compte. On n'enregistre qu'une fois les dialogues du prologue arrêtés.
- **Bug de caméra dans le combat :** elle traverse le Colosse pendant une fraction de seconde quand son tour suit une rupture, et quand il porte le dernier coup. Correction proposée, pas encore acceptée.
- **Soins :** l'équipe est soignée avant chaque combat. Ou garder les blessures ?
- **Objets de la ville par Astra :** étals, barques, puits, enseignes, tombes, veilleuse. Le message est prêt. En attendant, des formes simples.
- **Le Veilleur d'Astra :** l'avis de Reda. Il paraît un dixième plus petit que l'ancien. Le grandir oblige à reprendre les distances de ses coups. Son masque montre surtout la bouche : les yeux sont cachés par la capuche.
- **Vraies images par seconde :** à lire sur le PC et le téléphone de Reda, avec la touche T. Ici, aucune carte graphique ne permet de les mesurer.

## Ensuite

**Le Colosse et la Mage dans le style de la ville.** C'est le dernier morceau qui n'y est pas. Nouveaux modèles à demander à Astra. Voir `DIRECTION-ARTISTIQUE.md`.

3. **La suite de l'histoire :** la rencontre avec le Colosse et la Mage.
4. **Une tranche d'aventure complète :** vingt minutes qui donnent envie de la suite.
5. **Mise en ligne,** pour la faire jouer à d'autres.
6. **Le reste de l'aventure.**

## Qui fait quoi

| | |
| --- | --- |
| **Reda** | Décide, joue, valide. Fait passer les messages à Astra |
| **Claude** | Conçoit, code, intègre, teste. Dit quand il faut demander quelque chose à Astra |
| **Astra** | Modèles et animations 3D, sur la branche `visuels` |

## Décisions prises

| Date | Décision |
| --- | --- |
| 23/12 | Un vrai jeu, une aventure originale, en 3D, dans le navigateur |
| 23/12 | Le combat d'abord. Rien d'autre avant sa validation |
| 24/12 | La parade était trop dure : on penche vers le facile |
| 24/12 | Parer déclenche une contre-attaque. On a toujours le choix entre parer et esquiver |
| 24/12 | Les animations d'attaque passent avant le design des personnages |
| 24/12 | Le combat reste comme ça pour l'instant. On passe à la carte et à l'exploration |
| 24/12 | La vue du joueur d'abord. Le plan vu de dessus reste un outil de développement |
| 25/12 | Reda écrit le prologue. Le joueur est le frère, et le jeu commence là |
| 25/12 | Retour à la première carte. La carte en zones est mise de côté, sur la branche `prologue-zones` |
| 25/12 | Plus de carte, plus d'ennemis, une marche et un sprint plus rapides. Fait sur la branche `map-agrandie` |
| 25/12 | Texturer les bâtiments et ajouter un peu de contenu. Fait sur la branche `batiments` |
| 25/12 | Le prologue se marche, caméra dans le dos, sans gros plan, dans le style de la ville. Fait sur la branche `prologue-dos` |
| 25/12 | Tout le jeu dans une seule direction artistique : celle de la ville repeinte. La cathédrale, les menus et l'affichage sont faits sur la branche `direction-artistique` |
| 25/12 | Des dialogues plus profonds dans le prologue, mis dans le jeu en version provisoire : Reda les retravaillera |
| 25/12 | Attaques plus fluides, plus réalistes, plus belles. Des petits sons partout |
| 25/12 | Surveiller surtout les bras et la tenue des objets, à chaque changement de personnage. Pas de curseur dans le jeu, sauf dans les menus. Le prologue attend : on travaille sur le jeu |
| 25/12 | Une conversation par sujet, des agents plus légers pour les petites tâches, pas de vidéo sans demande |
| 26/12 | Le rendu visé est celui des deux images de Reda, un film d'animation peint. D'abord dans le jeu, pas dans le prologue. Fait sur la branche `rendu-film` |
| 26/12 | Ordre de la suite : ce rendu, puis des gestes plus souples, puis les sons et les voix |
| 26/12 | Marche, course et ramassage plus souples, dans le jeu et pas dans le prologue. Fait sur la branche `gestes-souples` |
| 26/12 | Oui aux coups d'épée en vrai acier, dans tous les combats, Veilleur compris |
| 26/12 | Un bouton « Mission » qui rappelle l'objectif. Fait sur la branche `mission` |
| 26/12 | Le pack de sons rangé par dossiers dans `assets\sounds`, sur le PC de Reda. Des voix réalistes pour les dialogues |
| 26/12 | L'histoire reprise depuis le début. Le héros s'appelle Arthas, et le jeu parle de devenir quelqu'un d'autre. Voir `HISTOIRE.md` |
| 26/12 | Un bouton Mission rappelle l'objectif à tout moment. À faire avec le gameplay |
| 26/12 | Après la maison brûlée, le jeu commence dans le village, encore dans le prologue. Première mission : récupérer son arme. Ensuite : chercher sa famille. Pas encore dans le jeu |
| 26/12 | Arthas doit choisir entre sa mère et la petite, il hésite, et sa mère décide de mourir pour qu'il n'ait pas à choisir. Claude propose de ne pas le montrer. Voir `SCENES-DU-DEBUT.md` |

## Questions ouvertes

- Mettre le jeu en ligne sur Vercel : quand ?
