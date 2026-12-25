# Technique

## Outils

TypeScript, Babylon.js 9 pour la 3D, React 19 pour l'interface, Vite, Vitest et Playwright. Aucun serveur : un site statique.

## Qui fait quoi

| Dossier | Rôle | Règle |
| --- | --- | --- |
| `src/core` | Le combat | Aucune 3D, aucun hasard caché, aucune heure réelle |
| `src/data` | Les chiffres | C'est ici qu'on équilibre |
| `src/scene` | Ce qu'on voit | Écoute le combat, ne décide de rien |
| `src/audio`, `src/input`, `src/ui` | Sons, commandes, interface | |

**Le moteur décide, le reste raconte.** Une animation en retard ne change jamais un dégât.

**Une seule horloge.** Tout se compte en millisecondes de jeu. Un ralenti ralentit l'horloge, jamais les règles. Même exigence à 60 et à 144 images par seconde.

## Limites à tenir

| Par image | Limite | Aujourd'hui |
| --- | --- | --- |
| Dessins, au pire moment | 90 | 84 |
| Triangles, médiane | 150 000 | 136 000 |
| Mémoire jetée, médiane | 150 Ko | 82 Ko |
| Calcul, médiane | 5,9 ms | 1,7 ms |
| Programmes graphiques créés en combat | 0 | 0 |

Les mesures se font avec `scripts/perf`. Elles ne disent pas la fluidité sur un vrai PC : pour ça, touche **T** en jeu.

## Matières des personnages

Peintes une fois pour toutes par `node scripts/textures.mjs`, à partir de `art/paint`, dans `public/textures` : 1 Mo en tout. Le jeu ne fait que les lire.

| Matière | Sert à | Taille |
| --- | --- | --- |
| `cloth` | Robes, pèlerines, manches, mailles, capuche, chapeau. Les zones sont dans `src/scene/atlas.ts` | 2 048, relief en 1 024 |
| `iron` | Armures et armes | 512, se répète |
| `wax` | Masques, larmes, mains du Veilleur | 512, se répète |
| `weave` | Trame du tissu vue de près, coupée sur les appareils lents | 256, se répète |

- Un nouveau costume prend une zone de l'image existante, ou réutilise ces matières. **Pas une image par personnage.**
- L'ombre des plis est calculée une fois, au chargement, et portée par les points du tissu : elle ne coûte rien ensuite.
- Les avant-bras et les mains viennent du modèle de la Duelliste (`scripts/hands.mjs`), pour tous.

## Avant de pousser une version

1. `npx tsc --noEmit` et `npm test`
2. `npm run balance` si un chiffre a changé
3. `npm run e2e`
4. `scripts/perf` si la scène a changé
5. Regarder le résultat en image, pas seulement les tests

## Branches

- `main` : le jeu. Toujours jouable.
- `essai-map` : l'essai de carte et de rencontres. Contient tout `main`, plus `src/map`. Voir `CARTE.md`.
- `visuels` : l'atelier de GPT-6.3 Astra (modèles et animations). Claude prend ce qui est prêt et l'intègre dans `main`.

## Mise en ligne

Vercel, quand Reda le décidera.
