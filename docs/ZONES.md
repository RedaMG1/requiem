# Les zones : une grande carte dans un navigateur

## Le problème

Un navigateur n'a ni disque rapide, ni mémoire à volonté : un téléphone ferme l'onglet qui en prend trop. Bâtir toute la carte d'un coup marche pour un lieu, pas pour trente. Et charger en marchant fait sauter l'image, sauf si le travail est coupé en miettes.

## La solution

**Une zone est une recette, pas un fichier.** On ne garde que celle où l'on est, ses voisines, et le décor lointain qu'on voit d'ici.

1. **Un atelier à part fabrique les zones.** Le code qui dessine murs, herbe et arbres tourne sur un autre fil du navigateur : l'image ne l'attend jamais. Rien à télécharger pour une zone de plus.
2. **Le résultat est posé par petites étapes**, 2 ms par image au plus, avec tous ses programmes graphiques déjà prêts.
3. **Une seule palette de matières** pour tout le monde : 12 matières, 0,8 Mo. Une zone puise dedans, elle n'en ajoute pas. C'est pour ça qu'aucun programme ne se prépare en marchant.
4. **Le lointain est un seul dessin**, toujours là. Quand une zone arrive en vrai, sa silhouette s'efface. Quand elle repart, elle revient.
5. **Les images sont tassées sur la carte graphique** au chargement (BC7 sur ordinateur, ASTC sur téléphone) : quatre fois moins de mémoire, sans différence visible, et des fichiers toujours aussi légers.
6. **Le combat emprunte les zones déjà là** au lieu de rebâtir la ville une deuxième fois.

| | Avant | Maintenant |
| --- | --- | --- |
| Mémoire graphique, 1 280 × 720 | 359 Mo | 146 Mo |
| Même chose, en qualité téléphone | pas mesuré | 101 Mo |
| Zones | 6, toutes bâties d'un coup | 11, chargées en marchant |

## Ce qu'on écarte, et pourquoi

| Idée | Pourquoi non |
| --- | --- |
| Images KTX2 ([comparaison](https://discourse.threejs.org/t/webp-vs-ktx2-for-web-textures/58651), [guide](https://www.donmccurdy.com/2024/02/11/web-texture-formats/)) | Même gain en mémoire que le tassage, avec un décodeur et un outil en plus. Pas essayé ici |
| Un fichier 3D par zone, dans un `AssetContainer` ([forum Babylon](https://forum.babylonjs.com/t/additive-scene-management/38695)) | Nos décors sont faits par le code : l'atelier rend directement ce que la carte graphique attend. À reprendre pour un lieu modelé à la main |
| Fabriquer la zone sur le fil du jeu | Des images jusqu'à 52 ms, contre 11 avec l'atelier. Gardé en secours, si l'hébergeur interdit un deuxième fil |
| Libérer une zone d'un coup ([connu pour bloquer](https://forum.babylonjs.com/t/disposing-everything-in-a-large-scene-takes-a-very-long-time/49906)) | On défait aussi par étapes, six secondes après être parti, sans laisser le moteur vider ses listes de dessin |

**Trois pièges trouvés en mesurant :** vider la liste des ombres avant de la remplir fait revérifier toutes les matières (20 ms) ; changer l'exposition aussi, à chaque image ; et le reflet de l'eau a ses propres programmes, à préparer avec les autres (97 ms sinon).

## Ce qu'une zone a le droit de peser

| | Limite par zone | La plus lourde |
| --- | --- | --- |
| Triangles | 66 000 | 61 000, le haut de la vallée |
| Morceaux (un dessin chacun) | 28 | 26, le creux |
| Mémoire | 3 Mo | 2,7 Mo |
| Bougies | 180, et 460 avec les voisines | 171, la jetée |
| Images et programmes | 0 de plus | 0 |

Et à l'écran, au pire moment, ombres, reflets et personnages compris : 110 dessins, 200 000 triangles, 12 ms pour l'image la plus longue. `tests/world.test.ts` vérifie les premières limites, `scripts/perf/zones.mjs` les secondes.

## Ajouter une zone

1. **Son nom** dans `src/world/types.ts`.
2. **Sa fiche** dans `src/world/zones.ts` : où elle est, ses voisines, ce qu'on en voit, où l'on marche, ce qu'on contourne, ce qu'on entend. Les voisines se citent l'une l'autre.
3. **Sa recette** dans `src/world/recipes/`, avec les briques de `flora.ts` (herbe, arbres, murets) et `mason.ts` (murs, maisons, pavés). Un `yield` après chaque gros morceau. Une ligne dans `recipes.ts`.
4. **Sa silhouette** dans `src/world/horizon.ts` : moins de 500 triangles, juste la forme.
5. **Vérifier** : `npx vitest run tests/world.test.ts`, puis `scripts/perf/zones.mjs`, puis des images à hauteur de joueur avec `map.html?carte&zone=son-nom`.
