# Crédits

Les modèles 3D sont sous licence CC0 (domaine public), les polices sous SIL Open Font License 1.1. Le reste (costumes, masques, matières, armes, colonnes, vitraux, effets, sons, musique) est fabriqué par le code du projet.

| Fichiers | Auteur | Source |
| --- | --- | --- |
| Corps, habits, rapière et animations de la Duelliste (`art/duelist.glb`). Ses gants servent aussi aux autres | GPT-6.3 Astra, dirigé par Reda | Fait pour ce projet, sur le squelette de Kay Lousberg |
| Corps, robe, masque, couronne et épée du Veilleur (`art/veilleur.glb`) | GPT-6.3 Astra, dirigé par Reda | Fait pour ce projet, sur le squelette de Kay Lousberg |
| Lanterne du frère (`art/lantern.glb`) | GPT-6.3 Astra, dirigé par Reda | Fait pour ce projet |
| Morphologie, visages, mains et poids des trois humains du prologue : maillage et cibles de MakeHuman (CC0), masques de MPFB (CC0) | MakeHuman Community (Data Collection AB, Joel Palmius, Jonas Hauquier) | https://github.com/makehumancommunity/makehuman et https://github.com/makehumancommunity/mpfb2 |
| Squelettes et gestes des héros et des trois humains | Kay Lousberg | https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 |
| Gestes du Veilleur, et attaques du frère et de la petite (`scripts/gestes`) | Claude, dirigé par Reda | Faits pour ce projet |
| Squelette du boss | Kay Lousberg | https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0 |
| Dalles du sol | Kay Lousberg | https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0 |
| Police IM Fell English (OFL 1.1) | Igino Marini | https://fonts.google.com/specimen/IM+Fell+English |
| Police Alegreya Sans (OFL 1.1) | Juan Pablo del Peral, Huerta Tipográfica | https://fonts.google.com/specimen/Alegreya+Sans |

Les habits, les cheveux, la peau et les objets des trois humains sont fabriqués par `scripts/humains`. Leurs visages sont inventés.

`scripts/assets.mjs` télécharge les modèles, n'en garde que ces parties et les compresse dans `public/assets`. Les polices viennent des paquets `@fontsource`.

Bibliothèques : Babylon.js (Apache 2.0), React (MIT), meshoptimizer (MIT).
