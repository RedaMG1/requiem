# Requiem : à lire en premier

Jeu d'aventure au tour par tour, en 3D, dans le navigateur, avec parade, esquive et saut en temps réel. Un vrai jeu, pas une vitrine. Reda décide, Claude conçoit et code.

Cette page suffit pour démarrer. **N'ouvre que le document du sujet**, jamais tous d'un coup.

## Où on en est (26/12/2026)

- **Combat contre le Veilleur** : jouable, sur `main`. Reda a dit de le garder comme ça : on n'y touche pas sans son accord.
- **L'aventure** : sur la branche `prologue`. Le prologue écrit par Reda, puis la première carte et les combats, avec le frère pour héros et des attaques refaites. À valider par Reda avant d'entrer dans `main`.
- **Carte agrandie** : sur la branche `map-agrandie`, partie de `prologue`. Port, halles, canal, verger, chapelle, neuf veilleurs, marche et sprint plus rapides. À valider par Reda.
- **La ville repeinte** : sur la branche `batiments` : `map-agrandie` et `sons` réunies, façades et matières refaites, herbes, lierre, dix veilleuses. À valider par Reda.
- **Le prologue refait** : sur la branche `prologue-dos`, partie de `batiments`. On marche soi-même, caméra dans le dos, dans le style de la ville. Dialogues provisoires, tous dans `src/prologue/script.ts` : Reda va les retravailler. À valider par Reda.
- **Une seule direction artistique** pour tout le jeu, celle de la ville : la règle et ce qui n'y est pas encore sont dans `docs/DIRECTION-ARTISTIQUE.md`.
- **Le Veilleur d'Astra** : sur la branche `veilleur-astra`, partie de `prologue-dos`. Nouveau corps, mêmes gestes, mêmes règles. La lanterne du frère est aussi d'Astra. À valider par Reda.
- **Tout dans le style de la ville** : sur la branche `direction-artistique`, qui réunit les deux d'avant. La cathédrale, les menus et l'affichage de combat, puis les bras et les mains (doigts qui se ferment sur l'épée, la lanterne, la hampe) et le curseur caché hors des menus. À valider par Reda.
- **Le rendu des deux images de Reda** (film d'animation peint, 26/12) : sur la branche `rendu-film`, partie de `direction-artistique`. Ville, combats, cathédrale. Règles dans `docs/DIRECTION-ARTISTIQUE.md`, code dans `docs/TECHNIQUE.md`. Essais et fluidité vérifiés le 26/12. À valider par Reda avant `main`. Restent le Colosse, la Mage et le veilleur errant : modèles demandés à Astra.
- **Des gestes plus souples** (26/12) : sur la branche `gestes-souples`, partie de `rendu-film`. Marche, course, lanterne, veilleuse ramassée et allumée à la main, portes poussées. Règles dans `docs/ANIMATIONS.md`. Le combat n'a pas changé. À valider par Reda.
- **Le pack de sons** (26/12) : sur la branche `sons-et-voix`, partie de `gestes-souples`. Vrais enregistrements libres de droits pour les bruits de la ville, accordés aux nouveaux gestes, et pour les coups d'épée de tous les combats (accord de Reda le 26/12). Règles dans la partie Son de `docs/DIRECTION-ARTISTIQUE.md`. À valider par Reda, à l'oreille. En attente de sa réponse : l'outil pour les voix, voir `docs/FEUILLE-DE-ROUTE.md`.
- **Le bouton Mission** (26/12) : sur la branche `mission`, **la plus à jour**, partie de `sons-et-voix`. J en ville rappelle l'objectif. Pour changer l'objectif avec l'histoire : `src/data/mission.ts`, rien d'autre. Voir `docs/CARTE.md`. À valider par Reda.
- **Le prologue attend**, demande de Reda du 25/12, rappelée le 26/12 : on travaille sur le jeu, ville et combats. N'y toucher que si un changement le casse. L'écran de départ va droit en ville ; « Voir le prologue » est le second bouton (`src/aventure.ts`).
- **Carte en zones** (vallée, ville refaite) : Reda a préféré revenir à la première carte, le 25/12. Elle est mise de côté sur la branche `prologue-zones`. Ne pas la reprendre sans sa demande.
- **Histoire** : reprise depuis le début avec Reda, le 26/12. Le nouveau début est écrit dans `docs/SCENES-DU-DEBUT.md`, sur la branche `histoire`, et n'est pas dans le jeu. Le héros s'appelle Arthas. Ne rien inventer, poser les questions de `docs/HISTOIRE.md`.
- **En attente** : le détail est dans `docs/FEUILLE-DE-ROUTE.md`.

## Quel document ouvrir

| Sujet | Fichier |
| --- | --- |
| Ce qui est fait, décidé, en attente | `docs/FEUILLE-DE-ROUTE.md` |
| Le prologue : répliques, scènes, décor, code | `docs/PROLOGUE.md` |
| Règles et chiffres du combat | `docs/GAMEPLAY.md` |
| Carte, zones, veilleurs errants, entrée en combat | `docs/CARTE.md` |
| Attaques et animations | `docs/ANIMATIONS.md` |
| Histoire | `docs/HISTOIRE.md`, puis les scènes dans `docs/SCENES-DU-DEBUT.md` |
| Ce qui existe, ajouter un ennemi ou un coup | `docs/CONTENU.md` |
| Lumière, couleurs, silhouettes, caméra | `docs/DIRECTION-ARTISTIQUE.md` |
| Code, limites de performance, branches | `docs/TECHNIQUE.md` |

`docs/superpowers` est une archive : ne pas la lire.

## Travailler avec Reda

- Réponses courtes et directes, en français, sauf s'il écrit en anglais.
- Pas de code avant d'avoir le contexte et sa demande claire. Une question sur le jeu n'est pas une demande de code.
- Texte du jeu et commentaires en français, noms dans le code en anglais.
- Le jeu doit rester fluide sur la durée : les limites de `docs/TECHNIQUE.md` ne se dépassent pas.
- Besoin d'un modèle 3D ou d'une animation ? Lui donner un message prêt à coller pour GPT-6.3 Astra, son autre IA.
- Une version validée part directement sur `main`. Vercel seulement quand il le demande.

## À vérifier à chaque changement

Demandes de Reda, 25/12/2026. Le détail est dans les documents.

- **Les bras et la tenue des objets d'abord.** Un personnage, une arme ou un geste a changé : regarder ses mains de près et ses bras de dos, avec `scripts/tenue.mjs`. Main fermée sur ce qu'elle tient, objet contre la paume, main vide au repos, bras le long du corps, pas de trou au poignet. Règles dans `docs/ANIMATIONS.md`.
- **Pas de curseur dans le jeu**, sauf dans un menu. Un nouveau menu porte `data-menu`, et tout le reste se joue sans souris. Voir `docs/DIRECTION-ARTISTIQUE.md`.

## Dépenser peu

1. **Une conversation par sujet.** À la fin, mettre à jour le document concerné et la partie « Où on en est » de cette page, puis proposer d'en ouvrir une nouvelle.
2. **Pas de vidéo** sans demande : c'est ce qui prend le plus de temps. Quelques images suffisent pour vérifier.
3. **Chercher avant de lire** : trouver la ligne, puis ouvrir seulement ce passage.
4. **Confier les tâches bien délimitées à un agent**, avec ce modèle et cet effort :

| Tâche | Modèle | Effort |
| --- | --- | --- |
| Chercher dans le code, lancer les tests, mesurer | `haiku` | `low` |
| Mettre à jour les documents, petite correction | `sonnet` | `medium` |
| Combat, carte, animations, gros bug | `opus` | `high` |

Reda demande expressément ces modèles et ces efforts. Un agent repart de zéro : lui donner les chemins exacts, ce qu'il doit rendre et comment vérifier. Pas d'agent pour une question ou un changement de quelques lignes. Sur un gros changement, un seul agent de contrôle, pour les bugs et la fluidité.

Le modèle et l'effort de la conversation elle-même, c'est Reda qui les choisit dans l'application.

## Avant de pousser

`npx tsc --noEmit`, `npm test`, puis `npm run e2e` si la page a changé. La suite est dans `docs/TECHNIQUE.md`.
