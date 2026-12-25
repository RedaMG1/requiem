# Feuille de route

Mise à jour le 25/12/2026.

## Où on en est

**Étape 1 : un premier combat excellent.** Le 24/12, Reda a dit de le garder comme ça pour l'instant : il suffit comme exemple.

- [x] Combat complet, du titre au bilan
- [x] Parade plus juste : ralenti, cercle, trois niveaux, entraînement
- [x] Contre-attaque, et choix entre parade et esquive
- [x] Une touche par action à son tour, comme dans Clair Obscur : plus besoin de la souris
- [x] La Duelliste d'Astra et ses attaques animées d'un seul tenant
- [x] Personnages plus réalistes : tissus, acier, masques sculptés, vraies mains
- [ ] En pause : animations du Veilleur, du Colosse et de la Mage, quatre retouches sur la Duelliste

**Étape 2, à l'essai : une carte à explorer.** Sur la branche `essai-map`, tout est dans `CARTE.md`.

- [x] Un lieu de la jetée à la cathédrale, marche et course souples, caméra à la souris
- [x] Trois veilleurs errants, trois façons d'entrer en combat, et le retour sur la carte
- [ ] **En cours : l'avis de Reda sur l'essai**
- [ ] Conception écrite et validée, puis entrée dans `main`

## En attente d'une réponse

- **Bug de caméra dans le combat :** elle traverse le Colosse pendant une fraction de seconde quand son tour suit une rupture, et quand il porte le dernier coup. Correction proposée, pas encore acceptée.
- **Animations du Veilleur par Astra :** la mission est prête sur `visuels`, dans `art/boss/ANIMATIONS.md`. En pause.

## Ensuite

3. **L'histoire :** choisir une piste dans `HISTOIRE.md`.
4. **Une tranche d'aventure :** un lieu, trois ennemis, un boss, des dialogues. Vingt minutes qui donnent envie de la suite.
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
| 25/12 | Une conversation par sujet, des agents plus légers pour les petites tâches, pas de vidéo sans demande |

## Questions ouvertes

- L'histoire : voir `HISTOIRE.md`.
- Mettre le jeu en ligne sur Vercel : quand ?
