# Duelliste · étape 1

Ouvrir `duelliste.blend` dans Blender 4.3 ou importer `duelliste.glb` pour voir la garde. Les deux fichiers contiennent le personnage, la rapière et les textures. Les trois PNG sont des rendus de cette pose. Le studio de rendu reste hors des deux modèles.

- 11 164 triangles pour la Duelliste et 684 pour la rapière, soit 11 848 au total.
- Une matière PBR double face, deux cartes intégrées de 1 024 × 1 024 pixels (couleur et métal/rugosité).
- 41 os repris de `public/assets/duelist.glb` (Kay Lousberg, CC0, voir `CREDITS.md`). Le repère glTF conserve +Y vers le haut et +Z vers l’avant. L’armature est masquée dans la vue Blender. Alt+H permet de la retrouver.
- La garde utilise des translations locales pour donner leurs proportions aux membres. Garder la pose à l’ouverture. Réinitialiser les transformations des os ramène les proportions du petit squelette source.
- La rapière est un objet distinct, enfant de `handslot.r`. Les doigts sont modélisés et suivent chaque main. La robe suit le bassin.
- Aucun clip, aucune clé et aucun instant d’impact à cette étape.

## Aperçu dans le jeu

Ce modèle complet se charge seul. Pour un aperçu, conserver sa pose, sa matière et son arme. Les anciens correctifs de taille du torse et des bras, le costume procédural et la seconde épée feraient doublon. Le chargeur actuel attend aussi des clips. Le modèle de jeu existant reste inchangé.

## Reproduire les rendus

À la racine de la branche `visuels`, utiliser Blender 4.3.2 avec Pillow et NumPy accessibles à son interpréteur Python. La commande régénère les deux modèles et les trois images dans ce dossier.

```bash
blender -b --factory-startup -t 8 -P art/duelist/duelliste.py -- production
```

## Étape 2 · Les sept animations

Le modèle statique ci-dessus est inchangé. Pour les animations, ouvrir `animations.blend` ou importer `animations.glb`. Dans Blender 4.3, sélectionner Rig et choisir l’action dans l’éditeur d’actions. La scène s’ouvre sur Danse. Ajuster la plage de lecture à l’action sélectionnée. Le projet tourne à 30 images/s. La fin et certains impacts utilisent des clés fractionnaires. Les marqueurs d’action sont arrondis à l’image entière.

| Action | Fin en secondes | Dernière image | Impacts en secondes |
| --- | ---: | ---: | --- |
| Garde | 2,40 | 72 | Aucun, boucle |
| Taille | 2,05 | 61,5 | 0,56 · 0,80 · **1,24** |
| Estocade | 2,25 | 67,5 | **1,02** · 1,44 |
| Danse | 3,30 | 99 | **0,90** · **1,30** · **1,70** · **2,35** |
| Contre | 1,45 | 43,5 | 0,43 · **0,69** |
| Parade | 0,42 | 12,6 | 0,00 |
| Esquive | 0,48 | 14,4 | Aucun |

Le moteur pilote l’avancée, les bonds et les rotations complètes. Ne pas superposer les anciens gestes. Les clips modifient seulement les rotations articulaires et la position locale de hips. Les horaires exacts sont aussi dans les propriétés des actions Blender et dans chaque champ extras du GLB.

Pour reproduire les exports à partir des deux fichiers statiques du dépôt, utiliser Blender 4.3.2 avec NumPy et SciPy, puis Node, Inkscape et ImageMagick pour les planches. Les polices sont Cormorant Garamond, Jost et DM Mono.

```bash
blender -b --factory-startup -t 8 -P art/duelist/animations.py -- production
node art/duelist/planches.mjs
```

Le script complet conserve par défaut la planche validée de Taille. Pour la refaire aussi, ajouter `-- production` à la commande Blender exécutant `art/duelist/taille.py` dans une copie de travail séparée. Ce script de la première passe produit des fichiers à une seule action.
