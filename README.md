# Requiem

Jeu d'aventure au tour par tour, en 3D, dans le navigateur. Pendant le tour de l'ennemi, tout se joue en temps réel : parade, esquive, saut.

**État : premier combat jouable, du titre au bilan.** Une carte à explorer, avec ses rencontres, est à l'essai sur la branche `essai-map`. L'histoire reste à choisir.

| | Clavier | Manette | Tactile |
| --- | --- | --- | --- |
| Parade | F | RB | Bouton, ou toucher la scène |
| Esquive | D | B | Bouton |
| Saut | Espace | A | Bouton |
| Frappe juste, pendant ses attaques | F, Espace ou Entrée | RB ou A | Toucher la scène |
| À ton tour | Une touche par action, écrite dans le menu | RB, X, RT, LB, Y, LT | Toucher |
| Menus | Flèches, Entrée, Retour arrière | Croix, A, B | Toucher |
| Pause | Échap | Start | Bouton |

- **Parer ou esquiver, au choix :** chaque coup d'arme accepte les deux. L'esquive est plus facile. La parade rapporte des PA, et parer **tous** les coups d'une attaque déclenche une contre-attaque. L'onde au sol, elle, se saute.
- **Entraînement** (écran titre) : le boss attaque sans fin, sans danger, et une ligne montre de combien chaque appui a manqué.
- **Touche T** : images par seconde, qualité en cours, et réglage en direct des fenêtres de défense.
- Les réglages et le meilleur combat de chaque niveau sont gardés dans le navigateur.

## Documents

| Document | Pour quoi |
| --- | --- |
| [Feuille de route](docs/FEUILLE-DE-ROUTE.md) | Où on en est, ce qui vient, ce qui est décidé |
| [Gameplay](docs/GAMEPLAY.md) | Toutes les règles et tous les chiffres |
| [Carte](docs/CARTE.md) | L'essai d'exploration : le lieu, les veilleurs errants, l'entrée en combat |
| [Animations](docs/ANIMATIONS.md) | Comment une attaque est faite, et comment la changer |
| [Histoire](docs/HISTOIRE.md) | Ce qui est posé, trois pistes, ce qu'il reste à décider |
| [Contenu](docs/CONTENU.md) | Ce qui existe, ce qui manque, comment en ajouter |
| [Direction artistique](docs/DIRECTION-ARTISTIQUE.md) | Lumière, couleurs, personnages, caméra |
| [Technique](docs/TECHNIQUE.md) | Organisation du code, limites, vérifications |

[CLAUDE.md](CLAUDE.md) est la page que Claude lit en premier : où on en est, quel document ouvrir, comment travailler.

`docs/superpowers` garde les premières conceptions, pour mémoire. En cas de désaccord, les documents ci-dessus l'emportent.

## Lancer

```bash
npm install
npm run dev        # http://localhost:5173
```

Node 22.22, 24.15 ou plus récent.

## Commandes utiles

| Commande | Effet |
| --- | --- |
| `npm test` | Règles du combat, défenses, commandes |
| `npm run balance` | 500 combats simulés par niveau de joueur |
| `npm run e2e` | La page dans un vrai navigateur (`npx playwright install chromium` la première fois) |
| `node scripts/perf/measure.mjs http://localhost:5199 > apres.json` | Coût du jeu image par image et à-coups, sur un combat entier (servir d'abord `npm run build:test`) |
| `node scripts/perf/compare.mjs scripts/perf/baseline.json apres.json` | Compare avec la version du 23/12 et vérifie les limites |
| `npm run build` | Version à mettre en ligne, dans `dist/` |
| `npm run build:share` | La même en un seul paquet, dans `dist-share/` |
| `node scripts/assets.mjs` | Retélécharge et reprépare les modèles 3D |
| `node scripts/textures.mjs` | Repeint les matières des personnages |
| `node scripts/make-sounds.mjs` | Refabrique les annonces, la magie, les menus et la musique du Veilleur (ffmpeg requis). De même : `make-prologue-sounds`, `make-map-sounds` et `make-steel-sounds` (à partir des enregistrements de `art/sounds`), `make-themes` |
| `node scripts/pack-sounds.mjs dossier` | Range tous les sons par dossiers, avec des noms en français, pour les écouter |

Pour essayer une situation précise en développement, dans l'adresse : `?open=pierce,sweep` (premiers coups du boss), `?ap=6&actor=mage&marks=3`, `?enraged`, `?rupture=98`, `?bossHp=100`, `?bot=average&speed=4`, `?level=4` (qualité la plus légère).

## Organisation

- `src/core` : moteur de combat en TypeScript pur, sans 3D
- `src/data` : héros, boss, niveaux de difficulté, réglages. C'est ici qu'on change les chiffres
- `src/scene` : salle, personnages, tissus, lumière, caméra, effets, qualité
- `src/audio` : sons et musique
- `src/input` : horloge du jeu, clavier, manette
- `src/ui` : interface React
- `docs` : les documents du jeu

Voir `CREDITS.md` pour les modèles.
