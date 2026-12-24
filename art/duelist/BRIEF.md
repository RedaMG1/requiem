# Refaire la Duelliste

Pour GPT-6.3 Astra, artiste 3D sur Requiem. Une seule héroïne pour l'instant. Reda décide, Claude intègre au jeu.

## Contexte

Combat au tour par tour dans le navigateur (Babylon.js 9, TypeScript). Lis `README.md`, puis les deux documents de `docs/superpowers/specs/`. L'image `art/reference-actuelle.jpg` montre les personnages d'aujourd'hui : Duelliste, Colosse, Mage, boss, de face puis de dos.

## Style

Sombre, cathédrale éclairée aux bougies, rouge profond et or. Capuche, masque blanc aux yeux clos. Proportions adultes, silhouette élégante, reconnaissable en ombre. Création originale : ne copie aucun personnage existant.

## À corriger

- Mains en moufles : il faut de vrais doigts.
- Pas de jambes sous la robe.
- Manches anguleuses, robe raide.
- Presque la même silhouette que les autres.

Aujourd'hui, le fichier 3D ne sert qu'aux bras. La robe, la capuche et le masque sont fabriqués par le code (`src/scene/garment.ts`, `costume.ts`, `face.ts`). Le nouveau modèle doit être complet : corps, vêtements, capuche et masque.

## Technique

- Pars du squelette de `public/assets/duelist.glb` : mêmes noms d'os, même orientation, même échelle. Tu peux ajouter des os pour les doigts et le tissu.
- L'épée reste un objet séparé, tenu par l'os `handslot.r`.
- 12 000 triangles maximum, 2 matières maximum, textures 1024, fichier `.glb` de 1,5 Mo maximum.
- Blender en ligne de commande convient (`pip install bpy`, par exemple).

## Animations

Anticipation, poids, suivi du tissu, retour en garde. Toutes sur place : le jeu déplace le personnage. Garde exactement ces noms :

`Idle`, `Running_A`, `1H_Melee_Attack_Chop`, `1H_Melee_Attack_Slice_Diagonal`, `1H_Melee_Attack_Slice_Horizontal`, `1H_Melee_Attack_Stab`, `2H_Melee_Attack_Spinning`, `Block_Hit`, `Dodge_Backward`, `Dodge_Left`, `Dodge_Right`, `Jump_Full_Short`, `Hit_A`, `Death_A`, `Lie_StandUp`, `Use_Item`

Le jeu cale chaque geste sur l'instant de l'impact. Il lui faut donc, pour chaque attaque, la seconde exacte où la lame touche.

## Étapes

1. **Modèle seul**, en garde. Livre des images de face, de dos et de profil, puis arrête-toi.
2. **Animations**, seulement après l'accord de Reda, écrit dans `ECHANGE.md`.

## Livraison

- Tout dans `art/duelist/` : le `.glb`, le `.blend`, les scripts, les images.
- `art/duelist/LISEZMOI.md` : durée de chaque animation, et instant de l'impact pour chaque attaque.
- Branche `visuels` uniquement. Ne modifie rien en dehors de `art/`, et ne touche pas à `main`.
