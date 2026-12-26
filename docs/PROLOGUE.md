# Prologue

**À remplacer.** Cette page décrit le prologue joué aujourd'hui. Reda a réécrit le début le 26/12/2026 : voir `SCENES-DU-DEBUT.md`. Ne pas le changer dans le jeu avant sa demande.

Le début du jeu, écrit par Reda. Refait le 25/12/2026 sur la branche `prologue-dos` : même style que la ville, on marche soi-même, caméra dans le dos. À valider avant d'entrer dans `main`. L'ancienne version, filmée comme au cinéma, reste sur `batiments`.

## Ce qui se passe

Le joueur est **le frère**. Sa petite sœur lui apprend à se battre avec un bâton. Le soir, à table, elle lui demande qui il sauverait, leur mère ou elle. La nuit, le Veilleur arrache le toit et repose la question.

| Scène | Lieu | Ce qu'on joue |
| --- | --- | --- |
| 1. La cour | Derrière la maison | On rejoint la petite, elle attaque : la parade, l'esquive, le saut. Puis on la suit, ou on file à la porte |
| 2. La maison | À table, puis au lit | On s'assoit, on répond à sa question (la réponse est gardée), on la porte jusqu'à son lit |
| 3. La nuit | La maison, toit arraché | On va à la porte, puis seul contre le Veilleur. Même parfait, l'épée se brise sur une parade |
| 4. Le choix | Au même endroit | Le Veilleur cite la réponse du repas. **On choisit en courant** vers l'une ou vers l'autre |
| 5. L'aube | Les ruines | On ramasse le bâton, on parle à la mère ou on reste devant sa tombe, on sort par le portillon. Puis le titre |

Il part en fredonnant l'air de sa sœur. Sa voix se casse. **REQUIEM**

## La caméra et la marche

- **Toujours dans le dos.** Aucun gros plan. Pendant un dialogue, elle tourne un peu autour du frère (`stage.orbit`), sans le quitter.
- **Elle reste dans la pièce.** Un mur, un meuble ou quelqu'un entre elle et lui s'efface ou la fait approcher (`wallsBefore`, `shun`).
- **La même marche qu'en ville :** `src/map/drive.ts`, `walker.ts`, `chase.ts`. Un réglage changé là-bas change ici aussi.
- **Au ralenti,** le corps ralentit, pas le regard.
- **Au téléphone,** toucher l'écran sert à marcher et à regarder : cela ne choisit jamais personne.

## Les répliques de Reda

Elles restent mot pour mot dans le jeu : un test le vérifie.

### 1. Le jour

Un bâton claque contre le tien.

- LA PETITE : Trop lent !
- LE FRÈRE : Pourquoi tu veux apprendre à te battre ?
- LA PETITE : Pour te protéger.
- LE FRÈRE : C'est moi, le grand.
- LA PETITE : Justement. Toi, personne te protège.

Elle repart en fredonnant son petit air.

### 2. Le soir

La mère ferme les volets et allume une bougie.

- LA PETITE : Pourquoi tu fais ça tous les soirs ?
- LA MÈRE : Mange, ça va refroidir.
- LA PETITE : Si un monstre attaque, tu sauves qui, maman ou moi ?

| Réponse | On lui dit |
| --- | --- |
| Toi. | LA MÈRE : Merci, mon fils. Ça fait plaisir. |
| Maman. | LA PETITE : Traître ! |
| Les deux. | LA PETITE : Tricheur. |
| Je sais pas. | LA PETITE : Moi, je sais. Je vous sauve tous les deux. |

Elle s'endort à table. Il la porte au lit.

- LA MÈRE : Tu veilleras sur elle ?
- LE FRÈRE : Toujours.

### 3. La nuit

La bougie s'éteint. Les grillons se taisent. Un pas, puis un autre. Le toit est arraché : un masque blanc, les yeux clos.

### 4. Le choix

Le Veilleur lève un bras sur chacune.

- LA MÈRE : Prends ta sœur !
- LA PETITE : Sauve maman !

Le son se coupe. Tout ralentit.

- LE VEILLEUR : Tu connais cette question. Tout à l'heure, *(la réponse du repas)*. Réponds-moi encore.

**Sa mère.** Il pare le coup. Derrière lui, le géant tient déjà la petite.
LA PETITE, la voix qui tremble : C'est bien. C'est ce que j'avais dit.

**Sa sœur.** Il la serre contre lui et lui cache les yeux. Le bras tombe sur leur mère. Puis une main énorme se referme sur la petite.
LA PETITE : Me lâche pas !
Ses doigts glissent.

| À table | Cette nuit | Le Veilleur |
| --- | --- | --- |
| Les deux, ou je sais pas | N'importe | Tu vois. Tu avais une réponse. |
| Toi, ou maman | La même | Tu ne mentais pas. |
| Toi, ou maman | L'autre | Tu mentais. |

### 5. L'aube

Dans les ruines, il ramasse son bâton.

- **Mère vivante :** elle tient la bougie éteinte, sans le regarder. « Ramène-la. »
- **Mère morte :** une tombe, la bougie posée dessus.

Il part en fredonnant l'air de sa sœur. Sa voix se casse. **REQUIEM**

## Les répliques provisoires

Le 25/12/2026, Reda a demandé des dialogues plus profonds, puis de les mettre dans le jeu : « mets les dialogues, c'est pas grave, de toute façon je vais les retravailler après ». Le texte complet est dans `src/prologue/script.ts`, **le seul fichier à modifier**. Chaque réplique de Reda y porte `// Reda`, le reste est provisoire.

Trois fils : les yeux qu'il ferme quand ça tape, la porte qu'il vérifie, l'air qu'on ne doit pas arrêter au milieu.

**Pas décidé, à confirmer ou à retirer par Reda :**

- Le frère se lève chaque nuit pour vérifier la porte, et ne l'avoue pas.
- La mère s'inquiète de la bougie éteinte avant même de voir le Veilleur.

## Ce que le choix change ensuite

Les deux coûtent. S'il a choisi sa mère, elle vit, mais la petite sait qu'il ne l'a pas choisie. S'il a choisi sa sœur, leur mère meurt, mais la petite sait qu'il l'a choisie. Quand il la retrouvera, elle ne lui parlera pas pareil.

La violence se devine, elle ne se montre pas : ni sang, ni coup visible sur la mère ou sur la petite.

## Le décor

`createHouse(scene)`, dans `src/prologue/house.ts`. Un seul lieu, quatre heures. L'appeler après `createPipeline`, avec une caméra active.

- **Places :** dans `src/prologue/house/layout.ts`. `bed` : debout à côté du lit. `stick` : là où le bâton est posé. `grave` : debout devant la tombe.
- **Le soir commence volets ouverts, bougie éteinte :** c'est l'histoire qui ferme et qui allume.
- **La nuit,** l'âtre se renverse quand le toit part : le feu au sol éclaire en chaud, la lune en froid. Il monte avec `tearRoof`. Avant, les braises et trois lames de lune par les volets suffisent à lire un visage.
- **Caméra au-delà d'un mur :** `setCut` retire le mur et tout ce qui y tient.
- **Tout ce qui bouge** partage un squelette, un os par morceau. Les trajets sont dans `tear.ts`.
- **Lumière et couleurs de chaque heure :** `moods.ts`. Quatre lumières, toujours les mêmes : changer d'heure ne prépare aucun programme.
- **Matières :** `node scripts/textures.mjs house`, à partir de `art/paint/house.ts`.
- **La rue autour** (`house/court.ts`) : maisons voisines, pavés, mur et portillon, avec les matières de la ville. Son budget est à part.
- **Voir et mesurer :** `src/dev/house.html` avec `npx vite`, `node scripts/house-shots.mjs`, `node scripts/perf/house.mjs`.

| Limites, vérifiées par `tests/house.test.ts` | La maison | La rue autour |
| --- | --- | --- |
| Triangles | 45 000 | 13 000 |
| Dessins | 34 | 12 |
| Matières | 12 | 5 de plus |

En jeu, les deux ensemble : 53 100 triangles et 32 dessins.

## Dans le code

Tout est dans `src/prologue`. `map.html` est la page du jeu : titre, prologue, puis la carte.

| Fichier | Rôle |
| --- | --- |
| `script.ts` | Toutes les répliques. C'est ici qu'on change un texte |
| `scenes/*.ts` | Une fonction par scène, qui se lit comme un scénario |
| `flow.ts`, `stage.ts` | Le temps de l'histoire, et les ordres : marcher, dire, regarder, tendre la main |
| `stroll.ts` | La marche : où l'on peut aller, à quelle allure, ce qui cache la vue |
| `lens.ts`, `shots.ts` | La caméra et les cadres |
| `footing.ts` | L'ombre sous les pieds, pour tout le monde en un seul dessin |
| `duel.ts`, `exchange.ts` | Parer, esquiver, sauter. Mêmes fenêtres que le grand combat. La leçon est toujours au niveau Histoire |
| `streaks.ts`, `impacts.ts` | Traînées des lames, éclairs, poussière |
| `sound.ts` | Sons et musiques, fabriqués par `scripts/make-prologue-sounds.mjs` |

- **Aller droit à une scène :** `map.html?scene=day`, `evening`, `night`, `choice` ou `dawn`. `map.html?carte` : droit à la carte.
- **Tout se joue au clavier :** ZQSD ou flèches pour marcher, Maj pour courir, F parer, D esquiver, Espace sauter, chiffres pour répondre à table, Entrée pour passer une réplique, Échap pour la pause. Le choix de la nuit ne se passe pas.
- **Le photographier :** `node scripts/prologue-shots.mjs <dossier> <scène> <instants>`. Le frère joue tout seul (`scripts/prologue-alone.mjs`).
- **Mesurer :** `node scripts/perf/prologue.mjs <adresse> [tours] [scènes]`.

| Par image, au pire | Limite | Avant le Veilleur d'Astra | Avec lui |
| --- | --- | --- | --- |
| Dessins | 110 | 107 | 94, la nuit |
| Triangles | 200 000 | 178 000 | 170 000, la nuit |
| Calcul, médiane | 6 ms | 2,1 ms | 1,9 ms |
| Mémoire jetée, moyenne | 150 Ko | 107 Ko | 103 Ko |
| Programmes graphiques créés en jouant | 0 | 0 | 0 |

**La nuit reste la scène la plus chargée :** seize dessins de marge, gagnés avec le Veilleur d'Astra, fait de moins de morceaux. Un objet de plus dans la maison doit quand même rejoindre une matière qui existe.

**À ne pas refaire :** écrire deux fois par image la même expression du visage, ou passer par `updateVerticesData` à chaque image. Babylon vérifie alors toute la matière, à chaque fois.

## Reste à trouver

- Les répliques provisoires, que Reda va retravailler.
- Des modèles d'Astra pour les meubles, aujourd'hui des formes simples. La lanterne a déjà un premier modèle, sans image (`art/lantern.glb`, puis `node scripts/lantern.mjs`). Le message est prêt. Fichier attendu : `maison-objets.glb`.
- Pourquoi le Veilleur emporte la petite au lieu de la tuer.
- Ce que sait la mère, qui ferme les volets et allume une bougie tous les soirs.
