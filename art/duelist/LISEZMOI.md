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
