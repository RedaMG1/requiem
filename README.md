# Requiem

Jeu d'aventure au tour par tour, en 3D, dans le navigateur. Pendant le tour de l'ennemi, tout se joue en temps réel : parade, esquive, saut.

**État : premier combat en construction.** Les règles sont codées et testées. La salle et les personnages s'affichent. L'interface arrive ensuite.

## Lancer

```bash
npm install
npm run dev        # http://localhost:5173
```

Node 22 ou plus récent.

## Commandes utiles

| Commande | Effet |
| --- | --- |
| `npm test` | Règles du combat, défenses, commandes |
| `npm run balance` | 500 combats simulés par niveau de joueur |
| `npm run e2e` | La page dans un vrai navigateur (`npx playwright install chromium` la première fois) |
| `npm run build` | Version à mettre en ligne, dans `dist/` |
| `node scripts/assets.mjs` | Retélécharge et reprépare les modèles 3D |

## Organisation

- `src/core` : moteur de combat en TypeScript pur, sans 3D
- `src/data` : héros, boss, réglages. C'est ici qu'on change les chiffres
- `src/scene` : salle, personnages, lumière, caméra
- `src/input` : horloge du jeu, clavier, manette
- `src/ui` : interface React
- `docs/superpowers` : conception et plan

Voir `CREDITS.md` pour les modèles.
