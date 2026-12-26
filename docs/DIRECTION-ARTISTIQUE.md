# Direction artistique

## En une phrase

**Une nuit de velours et d'or, tenue par des bougies.**

## Les règles

1. **La nuit d'abord.** La plus grande partie de l'image est sombre, mais lisible. La lumière montre où regarder.
2. **Deux lumières seulement.** Chaude et basse : les bougies. Froide et haute : la rosace. Un personnage est toujours entre les deux.
3. **Une couleur par rôle.** Elle ne sert à rien d'autre.
4. **La silhouette avant le détail.** On reconnaît chacun en ombre, de loin.
5. **Tout ce qui brille veut dire quelque chose.** Pas d'étincelle pour décorer.

## Le rendu : un film d'animation peint

Demande de Reda, 26/12/2026, avec deux images (un repas à la bougie, une leçon au bâton sous un soleil d'automne) : « this is the graphic i need ». C'est la cible **du jeu** : ville, combats, cathédrale, personnages. Fait sur la branche `rendu-film`, à valider par Reda.

- **Les ombres se lisent.** On voit la pierre et le tissu dans le sombre. Le noir complet est réservé à l'intérieur d'une capuche ou au fond d'une nef.
- **Chaude près d'une flamme, bleue ailleurs.** Une fenêtre allumée réchauffe le mur et le pavé autour d'elle, un vitrail aussi. Le ciel est bleu nuit, jamais gris.
- **Rien ne grille.** Près d'une bougie ou de la lanterne, un mur, une main ou un masque garde son dessin. À vérifier de près, sur la peau pâle surtout.
- **Doux, pas lisse.** Peau, laine et cheveux prennent la lumière en douceur et n'ont pas de reflet blanc. Les textures sont peintes sans grain dur. Seuls le fer et le pavé mouillé brillent.
- **Le ciel et la distance détachent les gens** : un fin liseré bleu sur les épaules, et l'ombre du porteur derrière sa lanterne.

Le code est dans `docs/TECHNIQUE.md`, partie « La lumière ». Les deux images de Reda sont dans les fichiers du projet, dossier `rendu`.

## Une seule direction artistique, dans tout le jeu

Demande de Reda, 25/12/2026 : « je veux tout le jeu dans la même DA ». La référence est **la ville repeinte**. Tout ce qu'on ajoute ou refait la suit.

- **Pierre** irrégulière et chaude, **colombages** sombres, plâtre usé, toits d'ardoise.
- **Vitraux d'ambre** aux fenêtres, **pavés mouillés** qui renvoient la lumière.
- **Ciel de nuit froid**, brume bleue au loin. Même « le jour » est un soir : pas de plein soleil.
- **La lanterne** du héros est la lumière chaude qu'on promène. Le reste de l'image reste sombre.
- **La caméra reste dans le dos**, basse, même en intérieur et pendant les dialogues. Pas de gros plan sur un visage. Les émotions passent par la voix, la posture, la lumière.
- **Personne ne flotte** : une ombre courte sous chaque pied (`src/prologue/footing.ts`).

Les matières sont partagées : partir de `src/map/stone.ts`, `houses.ts`, `trim.ts` et `lamp.ts`, ne pas en peindre d'autres pour la même chose.

| Où | Dans ce style ? | Ce qui manque |
| --- | --- | --- |
| La ville, et les combats dans ses rues | Oui | Des objets provisoires, demandés à Astra |
| Le prologue | Oui | L'avis de Reda |
| La cathédrale, combat du Veilleur | Oui, sur `direction-artistique` | L'avis de Reda. Les règles du combat n'ont pas changé |
| Menus : titre, écran de départ, pause, bilan | Oui, sur `direction-artistique` | L'avis de Reda |
| Affichage pendant un combat, dans la ville et dans le prologue | Oui, sur `direction-artistique` | L'avis de Reda. L'emblème du frère, une lanterne, est provisoire |
| Le Colosse, la Mage | Pas encore | Costumes de cérémonie, armure lisse. À côté du frère, ils semblent venir d'un autre jeu. Message prêt pour Astra, avec le veilleur errant : `rendu/message-astra-personnages.md`, dans les fichiers du projet |
| Le Veilleur, les veilleurs errants | À décider | Velours, or et cire. C'est voulu : ils sont l'étrange dans ce monde. À confirmer par Reda |

Il reste les personnages : c'est Astra qui les fait.

### Les menus et l'affichage

**Ce qui est choisi s'allume comme une fenêtre.** C'est la seule règle. Le reste est du chêne, du fer, ou du verre éteint.

| Élément | Matière |
| --- | --- |
| Écran de départ, chargement | Le mur de la ville, éclairé par une lanterne posée au pied des mots |
| Grands titres | Feuille d'or, éclairée d'en bas. Éteinte après une défaite |
| Bouton, ordre, réponse | Une poutre. Choisie : un carreau d'ambre serti de plomb |
| Panneau de pause, de bilan, de réglage | Des planches cerclées de fer, un clou à chaque coin |
| Touche du clavier | Une petite plaque de fer. La bonne défense s'allume dans la couleur de son cercle |
| Barre de vie | Un vitrail : la vie perdue, ce sont des carreaux qui s'éteignent |
| Ordre des tours | Une fenêtre en ogive par personnage. Celle de qui joue est allumée |
| Ordre impossible | La fenêtre reste éteinte |

Tout est dans `src/ui/style.css`, partagé par les deux pages et par le prologue. Un nouvel écran prend `beam`, `beam lit`, `board`, `wall` et `gilt`, sans peindre autre chose.

**Pas de curseur dans le jeu.** Demande de Reda, 25/12/2026. La souris ne se montre que dans un menu : écran de départ, pause, réglages, bilan. En ville, en combat et dans le prologue, elle est cachée et ne touche rien.

- **Un nouveau menu porte `data-menu`.** C'est tout : le curseur revient tant qu'il est à l'écran (`src/ui/style.css`, `src/input/mouse.ts`).
- Ce qui n'est pas un menu se joue donc **entièrement au clavier, à la manette ou au doigt**.

## Couleurs qui ont un sens

| Couleur | Sens |
| --- | --- |
| Or | On peut parer |
| Bleu | On peut esquiver |
| Rouge orangé | Il faut sauter |
| Rouge profond | La Duelliste |
| Brun et acier | Le Colosse |
| Gris lavande | La Mage |
| Blanc de cire | Les masques, la mort, le Veilleur |

## Personnages

- Costumes de cérémonie : velours, broderies d'or, gouttes de cire, un emblème par personnage.
- Visages cachés ou masqués. L'émotion passe par la posture, le regard et la voix.
- Proportions adultes et élégantes. Le Colosse a une taille, prise dans une ceinture. Chacun a de vrais doigts.
- **Rien de neuf, rien de lisse.** L'acier est cabossé, rayé, un peu rouillé. La laine et le velours ne brillent pas : seuls les fils de métal accrochent la lumière. La porcelaine a quelques veines, jamais un quadrillage.
- **L'ombre se niche dans les creux** : plis, dessous de pèlerine, intérieur des manches, orbites. C'est ce qui donne du poids, bien plus que le nombre de détails.
- Le Veilleur fait plus de deux fois la taille des héros. On doit lever la tête. Son modèle est d'Astra : velours noir, masque d'ivoire fendu dans l'ombre de la capuche, onze bougies, une lame percée de trois trous. En colère, l'or passe dans les fissures du masque.
- Les veilleurs errants (à l'essai) portent une lanterne de fer à la place de la tête. Flamme dorée : calme. Flamme rouge : il l'a vue. **Jamais de cagoule pointue** : elle évoque le Ku Klux Klan.

Limites d'un modèle : 13 000 triangles, 2 matières, textures 1 024, fichier de 1,5 Mo, un seul maillage pour le corps. Mêmes noms d'os que `public/assets/brother.glb`, avec un os par phalange, 56 os au plus. Seul le Veilleur, plus grand que l'écran, a une image de 2 048.

## Caméra

- **Marcher, parler :** dans le dos du héros, un peu basse. Elle reste dans la pièce, et un mur qui la gêne s'efface. Voir `PROLOGUE.md`.
- **Choisir :** derrière le héros, posée, un peu basse.
- **Se défendre :** basse, le geste du boss en entier. Elle ne coupe jamais pendant un coup à parer.
- **Frapper :** elle court avec le héros, puis coupe sur le coup fort.
- **Contre-attaque :** par-dessus l'épaule, face à la rosace, au ralenti.

## Son

Du métal, de la pierre, du souffle. Chaque coup du boss a son bruit d'annonce : on doit pouvoir se défendre les yeux fermés.

Depuis le 26/12/2026, deux familles :

- **Les bruits de la ville** (pas, étoffe, mer, vent, bêtes, portes, bougies) et **les coups** (parade, entaille, pointe, choc, lame dans l'air, esquive, garde) viennent de **vrais enregistrements libres de droits**, gardés dans `art/sounds`, que `scripts/make-map-sounds.mjs` et `scripts/make-steel-sounds.mjs` coupent, ralentissent et mélangent. Chacun a sa ligne et son auteur dans `art/sounds/SOURCES.md`. N'y ajouter que du CC0 ou du MIT.
- **La musique, les chœurs, les annonces du Veilleur, la magie et le prologue** sont calculés par nos scripts.

Les fichiers du jeu sont dans `public/audio`. Leur catalogue en français est `scripts/sounds.list.mjs`.

- **Un vrai bruit se mélange peu.** Une prise principale, une seconde très discrète. Empilées, elles sonnent comme une batterie.
- **Son écho est celui d'un vrai lieu** : `echo` (option `wet`). La nef calculée (`reverb`, option `mix`) reste pour la musique : elle chante, et change une chouette en flûte.
- **Même force pour toutes les versions d'un bruit** : option `loud`, en dB ressentis. Au pas -33, en course -29, étoffe -27, air d'un lieu -22 à -27.
- **Un choc commence à la première milliseconde du fichier.** Le jeu le lance à l'instant du contact ; l'air fendu, lui, part 150 ms avant. Un enregistrement a presque toujours un petit silence au début : le couper avec `from`.
- **Un plafond à la sortie** (`src/audio/ceiling.ts`) : plusieurs lames au même instant dépassaient ce que les haut-parleurs acceptent, et grésillaient. Les pointes sont arrondies, le reste ne change pas. Mesuré sur 45 s de combat : 23 dépassements avant, aucun après, même force moyenne.

### Musique

Tout est en ré mineur, autour des quatre notes de l'air de la petite (fa mi fa ré). On passe d'un morceau à l'autre sans fausse note.

| Où | En marchant | En combat |
| --- | --- | --- |
| Jetée, port, canal | `quays` : guitare et viole, l'air de la petite devenu mineur | `blades` : tambours et archets courts, rapide |
| Ruelle, place, halles | `city` : un piano feutré | `blades` |
| Cloître, verger, tombes, chapelle | `gardens` : clochettes, chœur lointain, flûte | `waltz` : une valse à qui il manque un temps |
| Grand escalier, nef | La musique du Veilleur, en sourdine | La même, qui monte sans coupure |

- **Le chant se repose.** Une minute de mélodie, puis une demi-minute de fond seul, pour entendre le lieu.
- **Repéré :** le chant se tait, un cœur cogne. Il revient quand le veilleur renonce.
- **Combat :** le morceau part de sa première note, sur le choc. Sous 45 % de vie, une seconde couche s'ajoute.

### Petits sons

- **Les pas** suivent le sol : pierre, pierre mouillée, planches, herbe. Les murs les renvoient plus ou moins, surtout sous les halles. Le son part quand le pied touche vraiment (`fell` dans `src/map/steps.ts`), même pour un petit pas sur place ; en course, le pied tombe à plat, puis la pointe pousse (`rose`).
- **Le corps :** étoffe en marchant, cape en courant, souffle après quelques secondes de sprint. La lanterne grince au bout de son balancement, donc au départ, à l'arrêt et dans les virages ; la semelle racle quand il freine.
- **Les gestes, les portes, les veilleurs** : la table `ACTS` de `src/map/sound.ts`. Un geste nouveau : une ligne, puis `sound.act('son nom')` à l'instant où cela se voit. Allumer une veilleuse a sept sons, un par moment du geste.
- **En pause**, tout s'éloigne sans s'arrêter.
- **Chaque lieu a son air** (mer, canal, charpente, feuilles, ruines, orgue derrière les portes) et des bruits rares au loin : cordages, chouette, corbeau, goutte, cloche de bouée.
- **Un veilleur s'entend à 15 m**, à gauche ou à droite.
- **Jamais deux fois de suite le même fichier.** Les coups fréquents ont trois versions. Les annonces du boss n'en ont qu'une, exprès.

### Limites

Une musique décodée pèse environ 10 Mo pour 30 secondes et par couche. On ne garde donc que celle du lieu et celle de son combat : 60 Mo au plus, quel que soit le nombre de morceaux. Les autres sont chargées en approchant et rendues quinze secondes après les avoir quittées. Tous les sons du combat et de la carte ensemble : 9 Mo de fichiers au plus. `tests/sound.test.ts` vérifie les deux.

### Ajouter

| Quoi | Où |
| --- | --- |
| L'air, l'écho et la musique d'un lieu | Une ligne dans `src/map/ambience.ts`. Sans elle, le code ne compile pas |
| Un morceau | `scripts/make-themes.mjs`, puis une ligne dans `src/audio/themes.ts` |
| Un bruit de la carte | `scripts/make-map-sounds.mjs`, puis `ambience.ts` ou `src/map/sound.ts`, et sa ligne dans `scripts/sounds.list.mjs` |
| Un enregistrement | Le mp3 dans `art/sounds` et sa ligne dans `SOURCES.md` : d'où il vient, qui l'a fait, sa licence |
| Refaire les dossiers pour le PC de Reda | `node scripts/pack-sounds.mjs dossier` |

## À ne pas faire

- Copier un personnage, un décor ou un plan de *Clair Obscur* ou d'un autre jeu.
- Des néons, du violet électrique, des effets qui cachent le geste du boss.
- Plus de trois flashs par seconde.
