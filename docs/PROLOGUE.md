# Prologue

Le début du jeu, écrit par Reda. Sur la branche `prologue`, à valider avant d'entrer dans `main`.

## Ce qui se passe

Le joueur est **le frère**. Sa petite sœur lui apprend à se battre avec un bâton. Le soir, à table, elle lui demande qui il sauverait, leur mère ou elle. La nuit, le Veilleur arrache le toit et repose la question.

| Scène | Lieu | Ce qu'on joue |
| --- | --- | --- |
| 1. Le jour | La cour, derrière la maison | La petite attaque : on apprend la parade, l'esquive et le saut |
| 2. Le soir | À table | On répond à sa question. La réponse est gardée |
| 3. La nuit | La maison, toit arraché | Seul contre le Veilleur. Même parfait, l'épée se brise sur une parade |
| 4. Le choix | Au même endroit | Le Veilleur cite la réponse du repas, et la repose |
| 5. L'aube | Les ruines | La mère vivante, ou sa tombe. Puis le titre |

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
- **Voir et mesurer :** `src/dev/house.html` avec `npx vite`, `node scripts/house-shots.mjs`, `node scripts/perf/house.mjs`.

| Par image, sans les ombres | Limite | Aujourd'hui |
| --- | --- | --- |
| Triangles | 45 000 | 44 990 |
| Dessins | 34 | 24 |
| Matières | 12 | 10 |

## Dans le code

Tout est dans `src/prologue`. `map.html` est la page du jeu : titre, prologue, puis la carte.

| Fichier | Rôle |
| --- | --- |
| `script.ts` | Toutes les répliques. C'est ici qu'on change un texte |
| `scenes/*.ts` | Une fonction par scène, qui se lit comme un scénario |
| `flow.ts`, `stage.ts` | Le temps de l'histoire, et les ordres : marcher, dire, regarder, tendre la main |
| `lens.ts`, `shots.ts` | La caméra et les cadres |
| `duel.ts`, `exchange.ts` | Parer, esquiver, sauter. Mêmes fenêtres que le grand combat. La leçon est toujours au niveau Histoire |
| `streaks.ts`, `impacts.ts` | Traînées des lames, éclairs, poussière |
| `sound.ts` | Sons et musiques, fabriqués par `scripts/make-prologue-sounds.mjs` |

- **Aller droit à une scène :** `map.html?scene=day`, `evening`, `night`, `choice` ou `dawn`. `map.html?carte` : droit à la carte.
- **Tout se joue au clavier :** F parer, D esquiver, Espace sauter, flèches ou chiffres pour répondre, Entrée pour passer une réplique, Échap pour la pause. Le choix de la nuit ne se passe pas.
- **Mesurer :** `node scripts/perf/prologue.mjs <adresse> [tours]`.

| Par image, au pire | Limite |
| --- | --- |
| Dessins | 110 |
| Triangles | 200 000 |
| Calcul, médiane | 6 ms |
| Mémoire jetée, médiane | 150 Ko |
| Programmes graphiques créés en jouant | 0 |

## Reste à trouver

- Pourquoi le Veilleur emporte la petite au lieu de la tuer.
- Ce que sait la mère, qui ferme les volets et allume une bougie tous les soirs.
