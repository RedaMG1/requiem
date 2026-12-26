# Crédits

Les modèles 3D sont sous licence CC0 (domaine public), les polices sous SIL Open Font License 1.1. Le reste (costumes, masques, matières, armes, murs, dalles, vitraux, effets, musique) est fabriqué par le code du projet. Les bruits de la ville et les coups des combats viennent de vrais enregistrements libres de droits, voir plus bas.

| Fichiers | Auteur | Source |
| --- | --- | --- |
| Corps, habits, rapière et animations de la Duelliste (`art/duelist.glb`). Ses gants servent aussi aux autres | GPT-6.3 Astra, dirigé par Reda | Fait pour ce projet, sur le squelette de Kay Lousberg |
| Corps, robe, masque, couronne et épée du Veilleur (`art/veilleur.glb`) | GPT-6.3 Astra, dirigé par Reda | Fait pour ce projet, sur le squelette de Kay Lousberg |
| Lanterne du frère (`art/lantern.glb`) | GPT-6.3 Astra, dirigé par Reda | Fait pour ce projet |
| Morphologie, visages, mains et poids des trois humains du prologue : maillage et cibles de MakeHuman (CC0), masques de MPFB (CC0) | MakeHuman Community (Data Collection AB, Joel Palmius, Jonas Hauquier) | https://github.com/makehumancommunity/makehuman et https://github.com/makehumancommunity/mpfb2 |
| Squelettes et gestes des héros et des trois humains | Kay Lousberg | https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 |
| Gestes du Veilleur, et attaques du frère et de la petite (`scripts/gestes`) | Claude, dirigé par Reda | Faits pour ce projet |
| Squelette du boss | Kay Lousberg | https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0 |
| Police IM Fell English (OFL 1.1) | Igino Marini | https://fonts.google.com/specimen/IM+Fell+English |
| Police Alegreya Sans (OFL 1.1) | Juan Pablo del Peral, Huerta Tipográfica | https://fonts.google.com/specimen/Alegreya+Sans |

Les habits, les cheveux, la peau et les objets des trois humains sont fabriqués par `scripts/humains`. Leurs visages sont inventés.

`scripts/assets.mjs` télécharge les modèles, n'en garde que ces parties et les compresse dans `public/assets`. Les polices viennent des paquets `@fontsource`.

## Bruits

Les pas, les gestes, la mer, le vent, les bêtes et les portes sont mélangés par `scripts/make-map-sounds.mjs`, les coups des combats par `scripts/make-steel-sounds.mjs`, à partir d'enregistrements gardés dans `art/sounds`. La liste complète, avec chaque auteur, est dans `art/sounds/SOURCES.md`.

| Bruits | Auteurs | Licence |
| --- | --- | --- |
| Impact Sounds, RPG Audio | Kenney (https://kenney.nl) | CC0 |
| Bruits divers | Contributeurs d'OpenGameArt et de Freesound | CC0 |
| earshot (https://github.com/Leonxlnx/earshot), d'après des enregistrements du domaine public, surtout de BigSoundBank | Leon Lin | MIT |

earshot demande que cette mention suive le jeu : Copyright (c) 2026 Leon Lin. Licence MIT, texte complet livré avec le jeu dans `public/licences/earshot.txt`.

Bibliothèques : Babylon.js (Apache 2.0), React (MIT), meshoptimizer (MIT).
