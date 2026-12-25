// Les gestes du Veilleur. Unités du modèle : en jeu, il est 2,3 fois plus grand, et sa proie, haute de 1,13, se tient à 2,1 devant lui au moment du coup.
// Les instants des coups viennent de `src/data/boss.ts` : on n'y touche jamais pour faire plus joli.
import { v3 } from './outils.mjs';

/** Immense et calme : la lame pend à sa droite, la pointe frôle la pierre. */
const REST = {
  hips: [0, 1.7, 0], turn: [-7, 0, 0], waist: [-2, 3, 0], chest: [-3, 4, 1.5], head: [2, 8, -3],
  hand: [-0.5, 1.68, 0.3], blade: [-0.7, -0.5, 0.5], both: 0, off: [0.42, 1.72, 0.3], point: [0.1, -0.9, 0.35], elbow: [0, 0, 0], elbow2: [0, 0, 0],
};
const from = [0, REST];
/** Un coup vertical atteint la proie ici. */
const PREY = [0, 0.95, 1.72];

const Garde = {
  name: 'Garde', seconds: 3.2, poses: [from],
  over(t, p) {
    const a = (t / 3.2) * Math.PI * 2;
    // Une cloche qui balance : le poids passe d'une hanche à l'autre, le souffle soulève la poitrine en retard.
    p.hips = v3.add(p.hips, [0.035 * Math.sin(a), -0.018 * (1 - Math.cos(a * 2)) / 2, 0]);
    p.turn = v3.add(p.turn, [1.2 * Math.sin(a), 0, 1.1 * Math.sin(a)]);
    p.waist = v3.add(p.waist, [0, 0.8 * Math.sin(a * 2), -1.3 * Math.sin(a - 0.4) - 0.5]);
    p.chest = v3.add(p.chest, [1.1 * Math.sin(a - 0.5) + 0.52, -1.5 * Math.sin(a * 2 - 0.7) - 0.96, 0]);
    p.head = v3.add(p.head, [0, 0.9 * Math.sin(a * 2 - 1.1) + 0.8, 1.4 * Math.sin(a - 0.8) + 1]);
    return p;
  },
};

/** Il arme loin sur sa droite, tient, puis une seule grande entaille. */
const Taillade = {
  name: 'Taillade', seconds: 1.8, hits: [0.9],
  poses: [
    from,
    [0.3, { hips: [-0.1, 1.68, -0.08], turn: [-34, -3, 4], waist: [-13, 0, 2], chest: [-12, -3, 2], head: [6, 8, -2], hand: [-0.78, 2.25, -0.2], blade: [-0.8, 0.45, -0.4], both: 0.9, off: [-0.2, 2, 0.4] }],
    [0.55, { hips: [-0.15, 1.72, -0.14], turn: [-46, -5, 5], waist: [-19, -3, 3], chest: [-17, -5, 3], head: [10, 9, -3], hand: [-0.8, 2.58, -0.52], blade: [-0.62, 0.62, -0.48], both: 1 }],
    [0.7, { hips: [-0.16, 1.7, -0.15], turn: [-48, -5, 5], waist: [-20, -3, 3], chest: [-18, -5, 3], head: [10, 10, -3], hand: [-0.78, 2.62, -0.58], blade: [-0.56, 0.65, -0.52] }],
    [0.8, { hips: [-0.04, 1.6, 0.05], turn: [-18, 4, 1], waist: [-9, 4, 0], chest: [-9, 4, 0], head: [6, 10, 0], hand: [-0.72, 2.15, 0.3], blade: [-0.8, 0.12, 0.58] }],
    [0.9, { hips: [0.05, 1.42, 0.2], turn: [16, 12, -3], waist: [7, 10, -2], chest: [7, 9, -2], head: [2, 13, 0], hand: [-0.1, 1.32, 0.98], aim: PREY }],
    [0.98, { hips: [0.1, 1.34, 0.24], turn: [34, 14, -5], waist: [14, 12, -4], chest: [13, 11, -4], head: [-2, 14, 2], hand: [0.6, 1.24, 0.72], blade: [0.84, -0.24, 0.48] }],
    [1.1, { hips: [0.12, 1.34, 0.24], turn: [43, 13, -6], waist: [17, 11, -5], chest: [16, 10, -5], head: [-5, 14, 3], hand: [0.86, 1.46, 0.22], blade: [0.93, 0.02, -0.36] }],
    [1.3, { hips: [0.12, 1.38, 0.21], turn: [42, 11, -5], waist: [16, 9, -4], chest: [15, 8, -4], head: [-4, 13, 2], hand: [0.84, 1.5, 0.2], blade: [0.93, -0.08, -0.36], both: 0.9 }],
    [1.55, { hips: [0.05, 1.6, 0.08], turn: [12, 5, -1], waist: [5, 5, 0], chest: [4, 5, 0], head: [0, 10, -1], hand: [0.1, 1.62, 0.55], blade: [0.25, -0.5, 0.83], both: 0.1, off: [0.45, 1.75, 0.4] }],
    [1.8, REST],
  ],
};

/** Deux entailles croisées, puis il lève la lame à deux mains et fait attendre. */
const Enchainement = {
  name: 'Enchainement', seconds: 3.1, hits: [0.8, 1.3, 2.2],
  poses: [
    from,
    [0.3, { hips: [0.06, 1.68, -0.02], turn: [28, -2, -3], waist: [11, 0, -2], chest: [11, -2, -2], head: [-3, 9, 2], hand: [0.45, 2.4, 0.56], blade: [0.72, 0.55, -0.4], free: [0.52, -0.42, 0.24] }],
    [0.5, { hips: [0.1, 1.7, -0.06], turn: [40, -4, -4], waist: [15, -2, -3], chest: [15, -4, -3], head: [-6, 10, 3], hand: [0.56, 2.56, 0.4], blade: [0.58, 0.6, -0.55], free: [0.56, -0.36, 0.16] }],
    [0.61, { hips: [0.1, 1.68, -0.06], turn: [41, -4, -4], waist: [16, -2, -3], chest: [16, -4, -3], head: [-6, 10, 3], hand: [0.57, 2.58, 0.36], blade: [0.52, 0.62, -0.58], free: [0.57, -0.35, 0.14] }],
    [0.71, { hips: [0.02, 1.58, 0.08], turn: [16, 4, -1], waist: [7, 4, 0], chest: [7, 4, 0], hand: [0.46, 2.02, 0.76], blade: [0.8, 0.25, 0.55], free: [0.6, -0.4, 0.1] }],
    [0.8, { hips: [-0.04, 1.46, 0.18], turn: [-12, 10, 2], waist: [-6, 8, 2], chest: [-6, 8, 2], head: [0, 12, 0], hand: [0.06, 1.38, 0.84], aim: PREY, free: [0.62, -0.36, -0.02] }],
    [0.88, { hips: [-0.08, 1.42, 0.2], turn: [-32, 11, 4], waist: [-13, 9, 3], chest: [-12, 8, 3], head: [4, 12, -2], hand: [-0.5, 1.36, 0.6], blade: [-0.84, -0.2, 0.5], free: [0.62, -0.3, -0.12] }],
    [1.0, { hips: [-0.12, 1.46, 0.14], turn: [-42, 7, 4], waist: [-17, 5, 3], chest: [-16, 4, 3], head: [8, 11, -3], hand: [-0.86, 1.62, 0.02], blade: [-0.9, 0.02, -0.42], free: [0.54, -0.2, 0.18] }],
    [1.1, { hips: [-0.12, 1.5, 0.08], turn: [-43, 4, 4], waist: [-17, 3, 3], chest: [-16, 1, 3], head: [8, 11, -3], hand: [-0.86, 1.82, -0.1], blade: [-0.84, 0.2, -0.5], free: [0.46, -0.18, 0.34] }],
    [1.21, { hips: [-0.03, 1.46, 0.12], turn: [-16, 6, 1], waist: [-8, 6, 0], chest: [-8, 5, 0], hand: [-0.78, 1.66, 0.42], blade: [-0.85, -0.02, 0.52], free: [0.52, -0.3, 0.26] }],
    [1.3, { hips: [0.05, 1.42, 0.2], turn: [14, 10, -2], waist: [7, 8, -2], chest: [6, 8, -2], head: [0, 12, 0], hand: [-0.08, 1.32, 0.98], aim: PREY, free: [0.6, -0.36, 0.08] }],
    [1.38, { hips: [0.09, 1.44, 0.2], turn: [32, 9, -4], waist: [13, 7, -3], chest: [12, 6, -3], head: [-4, 12, 2], hand: [0.5, 1.46, 0.6], blade: [0.86, 0.02, 0.5], free: [0.64, -0.32, -0.08] }],
    [1.5, { hips: [0.06, 1.62, 0.06], turn: [30, 0, -2], waist: [12, 0, -1], chest: [10, -2, -1], head: [-3, 10, 1], hand: [0.52, 2.3, 0.34], blade: [0.62, 0.76, 0.1], both: 0.2, free: [0.5, -0.1, 0.3] }],
    [1.66, { hips: [0, 1.84, -0.1], turn: [4, -8, 0], waist: [1, -7, 0], chest: [0, -9, 0], head: [0, 12, 0], hand: [0, 3.05, 0.1], blade: [0.06, 0.9, -0.42], both: 1 }],
    [1.99, { hips: [0, 1.86, -0.12], turn: [2, -9, 0], waist: [0, -8, 0], chest: [0, -10, 0], head: [0, 14, 0], hand: [-0.01, 3.08, 0.06], blade: [0.02, 0.88, -0.47], both: 1 }],
    [2.1, { hips: [0, 1.66, 0.05], turn: [0, 4, 0], waist: [0, 6, 0], chest: [0, 6, 0], head: [0, 14, 0], hand: [-0.02, 2.42, 1.02], blade: [0, 0.72, 0.69] }],
    [2.2, { hips: [0, 1.36, 0.2], turn: [0, 16, 0], waist: [0, 14, 0], chest: [0, 13, 0], head: [0, 16, 0], hand: [-0.03, 1.22, 1.12], aim: [0, 0.94, 1.72] }],
    [2.29, { hips: [0, 1.22, 0.24], turn: [0, 19, 0], waist: [0, 17, 0], chest: [0, 15, 0], head: [0, 18, 0], hand: [-0.03, 0.92, 1.12], blade: [0, -0.3, 0.95] }],
    [2.5, { hips: [0, 1.24, 0.22], turn: [0, 18, 0], waist: [0, 16, 0], chest: [0, 14, 0], head: [0, 16, 0], hand: [-0.03, 1.02, 0.96], blade: [-0.02, -0.33, 0.94], both: 1 }],
    [2.8, { hips: [-0.03, 1.56, 0.08], turn: [-6, 7, 0], waist: [-2, 7, 0], chest: [-2, 7, 1], head: [1, 11, -2], hand: [-0.34, 1.5, 0.55], blade: [-0.42, -0.48, 0.77], both: 0.1, off: [0.4, 1.66, 0.45] }],
    [3.1, REST],
  ],
};

/** Il s'enroule presque dos à nous, très bas, puis balaie toute la nef d'un trait. */
const Fauche = {
  name: 'Fauche', seconds: 2.3, reach: 2, hits: [1.4],
  poses: [
    from,
    [0.3, { hips: [-0.06, 1.46, 0], turn: [-52, 8, 4], waist: [-20, 9, 3], chest: [-16, 7, 3], head: [-30, 12, 0], hand: [-0.72, 1.42, -0.3], blade: [-0.72, -0.18, -0.66], both: 0.6, off: [-0.3, 1.4, 0.3] }],
    [0.7, { hips: [-0.08, 1.26, -0.06], turn: [-84, 14, 4], waist: [-32, 13, 3], chest: [-26, 9, 3], head: [-52, 12, 0], hand: [-0.45, 1.2, -0.62], blade: [-0.66, -0.08, -0.75], both: 1 }],
    [1.19, { hips: [-0.1, 1.2, -0.08], turn: [-92, 16, 4], waist: [-35, 14, 3], chest: [-28, 10, 3], head: [-55, 13, 0], hand: [-0.42, 1.14, -0.68], blade: [-0.58, -0.07, -0.81] }],
    [1.27, { hips: [-0.08, 1.18, -0.02], turn: [-70, 16, 3], waist: [-26, 14, 2], chest: [-22, 10, 2], head: [-36, 13, 0], hand: [-0.66, 1.07, -0.42], blade: [-0.84, -0.08, -0.54] }],
    [1.34, { hips: [-0.03, 1.14, 0.08], turn: [-34, 17, 1], waist: [-13, 15, 1], chest: [-12, 11, 1], head: [-14, 14, 0], hand: [-0.72, 0.98, 0.24], blade: [-0.94, -0.1, 0.34] }],
    [1.4, { hips: [0.02, 1.12, 0.14], turn: [2, 18, 0], waist: [2, 16, 0], chest: [2, 13, 0], head: [2, 15, 0], hand: [-0.12, 0.92, 0.78], aim: [0, 0.68, 1.58] }],
    [1.46, { hips: [0.07, 1.13, 0.14], turn: [34, 17, -2], waist: [14, 15, -1], chest: [13, 11, -1], head: [8, 14, 0], hand: [0.6, 0.96, 0.52], blade: [0.95, -0.08, 0.3] }],
    [1.55, { hips: [0.1, 1.17, 0.1], turn: [64, 14, -4], waist: [25, 12, -3], chest: [22, 9, -3], head: [16, 13, 1], hand: [0.68, 1.12, -0.24], blade: [0.62, 0.06, -0.78], both: 1 }],
    [1.75, { hips: [0.1, 1.24, 0.05], turn: [74, 11, -4], waist: [28, 10, -3], chest: [24, 7, -3], head: [18, 12, 1], hand: [0.58, 1.26, -0.38], blade: [0.34, 0.1, -0.93], both: 0.9, off: [0.5, 1.6, 0.4] }],
    [2.02, { hips: [0.04, 1.52, 0.02], turn: [30, 6, -1], waist: [10, 6, -1], chest: [8, 5, 0], head: [8, 10, -1], hand: [0.24, 1.46, 0.55], blade: [0.5, -0.42, 0.75], both: 0.1, off: [0.5, 1.72, 0.32] }],
    [2.3, REST],
  ],
};

/** La pointe vers la proie, la main gauche tendue devant pour viser. Immobile, puis l'estoc part droit. */
const Saignee = {
  name: 'Saignee', seconds: 2.25, lead: 0.3, reach: 2.9, hits: [1.35],
  poses: [
    from,
    [0.3, { hips: [-0.04, 1.6, -0.14], turn: [-34, 0, 2], waist: [-12, 2, 0], chest: [-10, 2, 0], head: [6, 9, -2], hand: [-0.6, 1.98, 0.02], blade: [0.04, -0.16, 0.98], elbow: [-0.9, -0.2, -0.3], off: [0.18, 2.02, 0.62], point: [0, 0.2, 1] }],
    [0.65, { hips: [-0.06, 1.48, -0.34], turn: [-58, 0, 3], waist: [-18, 2, 0], chest: [-14, 0, 0], head: [10, 10, -3], hand: [-0.5, 2.4, -0.34], aim: [0, 1.0, 3.2], elbow: [-0.95, 0.15, -0.1], off: [0.1, 2.06, 0.7], point: [0, 0.1, 1] }],
    [1.13, { hips: [-0.06, 1.43, -0.38], turn: [-61, 0, 3], waist: [-19, 2, 0], chest: [-15, 0, 0], head: [10, 11, -3], hand: [-0.5, 2.4, -0.4], aim: [0, 0.98, 3.2], elbow: [-0.95, 0.18, -0.1], off: [0.1, 2.04, 0.72] }],
    [1.25, { hips: [-0.02, 1.42, -0.06], turn: [-24, 10, 1], waist: [-8, 7, 0], chest: [-6, 7, 0], head: [4, 14, 0], hand: [-0.34, 1.92, 0.5], aim: [0, 0.68, 3.4], elbow: [-0.8, -0.3, -0.3], off: [0.5, 1.8, 0.3], point: [0.2, 0, 1] }],
    [1.35, { hips: [0.02, 1.36, 0.16], turn: [18, 15, -1], waist: [8, 12, 0], chest: [9, 11, 0], head: [-2, 18, 0], elbow: [-0.6, -0.8, -0.1], hand: [-0.05, 1.48, 1.18], aim: [0, 0.72, 3.4], off: [0.72, 1.7, -0.1], point: [0.6, -0.2, -0.5] }],
    [1.44, { hips: [0.03, 1.32, 0.26], turn: [28, 16, -1], waist: [11, 13, 0], chest: [11, 12, 0], head: [-4, 19, 0], hand: [-0.02, 1.4, 1.34], aim: [0, 0.72, 3.6], off: [0.72, 1.74, -0.24] }],
    [1.62, { hips: [0.03, 1.34, 0.24], turn: [27, 15, -1], waist: [11, 12, 0], chest: [11, 11, 0], head: [-4, 18, 0], hand: [-0.02, 1.42, 1.28], aim: [0, 0.72, 3.6], off: [0.72, 1.72, -0.2] }],
    [1.85, { hips: [0, 1.5, 0.14], turn: [-2, 8, 0], waist: [-1, 7, 0], chest: [0, 7, 0], head: [2, 12, -1], hand: [-0.36, 1.5, 0.5], blade: [-0.2, -0.42, 0.88], off: [0.5, 1.7, 0.24], point: [0.1, -0.6, 0.6] }],
    [2.25, REST],
  ],
};

/** Il se dresse de toute sa hauteur, lame au ciel, et la plante dans la pierre. */
const PLANTED = { hips: [0, 1.22, 0.24], turn: [0, 13, 0], waist: [0, 13, 0], chest: [0, 12, 0], head: [0, 16, 0], hand: [-0.02, 1.12, 1.08], blade: [0, -0.71, 0.7], both: 1 };
const Onde = {
  name: 'Onde', seconds: 1.78, reach: 2.6, hits: [0.88], ground: true,
  poses: [
    from,
    [0.3, { hips: [-0.02, 1.76, -0.04], turn: [-4, -4, 0], waist: [-1, -4, 0], chest: [0, -6, 0], head: [0, 10, 0], hand: [-0.2, 2.8, 0.32], blade: [-0.22, 0.95, 0.1], both: 0.85, off: [0.2, 2.4, 0.5] }],
    [0.52, { hips: [0, 1.9, -0.12], turn: [0, -9, 0], waist: [0, -9, 0], chest: [0, -11, 0], head: [0, 10, 0], hand: [-0.02, 3.16, 0.1], blade: [0, 0.98, -0.2], both: 1 }],
    [0.68, { hips: [0, 1.92, -0.14], turn: [0, -10, 0], waist: [0, -10, 0], chest: [0, -12, 0], head: [0, 12, 0], hand: [-0.02, 3.18, 0.04], blade: [0, 0.95, -0.3] }],
    [0.79, { hips: [0, 1.66, 0.04], turn: [0, 6, 0], waist: [0, 7, 0], chest: [0, 7, 0], head: [0, 14, 0], hand: [-0.02, 2.4, 1.05], blade: [0, 0.72, 0.69] }],
    [0.88, PLANTED],
    [0.96, { ...PLANTED, hips: [0, 1.1, 0.28], turn: [0, 16, 0], hand: [-0.02, 0.98, 1.12], head: [0, 20, 0] }],
    [1.28, { ...PLANTED, hips: [0, 1.13, 0.26], turn: [0, 15, 0], hand: [-0.02, 1.0, 1.1], head: [0, 14, 0] }],
    [1.48, { hips: [-0.02, 1.48, 0.06], turn: [-4, 9, 0], waist: [-1, 9, 0], chest: [-1, 8, 0], head: [1, 11, -1], hand: [-0.22, 1.64, 0.58], blade: [-0.2, -0.5, 0.84], both: 0.6, off: [0.38, 1.7, 0.5] }],
    [1.78, REST],
  ],
};

/** Il a perdu son calme : deux paires d'entailles croisées, un coup plongeant, puis le sol. Chaque élan est plus ample que le précédent. */
const Fureur = {
  name: 'Fureur', seconds: 4.93, hits: [0.7, 1.15, 2, 2.45, 3.25, 4.03], groundLast: true,
  poses: [
    from,
    [0.26, { hips: [0.08, 1.56, 0], turn: [36, 6, -5], waist: [14, 6, -3], chest: [14, 4, -3], head: [-8, 12, 4], hand: [0.56, 2.25, 0.58], blade: [0.86, 0.36, -0.36], free: [0.56, -0.4, 0.14], point: [0.5, -0.5, -0.4] }],
    [0.5, { hips: [0.12, 1.54, -0.05], turn: [48, 4, -6], waist: [18, 5, -4], chest: [17, 2, -4], head: [-10, 12, 5], hand: [0.66, 2.42, 0.44], blade: [0.66, 0.5, -0.56], free: [0.6, -0.3, 0.04] }],
    [0.61, { hips: [0.02, 1.48, 0.1], turn: [18, 9, -2], waist: [8, 8, -1], chest: [8, 6, -1], hand: [0.46, 1.98, 0.8], blade: [0.82, 0.24, 0.52], free: [0.62, -0.36, 0.04] }],
    [0.7, { hips: [-0.05, 1.38, 0.22], turn: [-14, 14, 2], waist: [-7, 11, 2], chest: [-7, 9, 2], head: [0, 16, 0], hand: [0.06, 1.36, 0.86], aim: PREY, free: [0.64, -0.34, -0.06] }],
    [0.78, { hips: [-0.1, 1.36, 0.22], turn: [-36, 13, 5], waist: [-15, 10, 4], chest: [-14, 8, 4], head: [6, 14, -4], hand: [-0.52, 1.34, 0.6], blade: [-0.85, -0.16, 0.5], free: [0.64, -0.26, -0.14] }],
    [0.94, { hips: [-0.15, 1.46, 0.12], turn: [-52, 6, 6], waist: [-20, 4, 4], chest: [-18, 2, 4], head: [12, 13, -5], hand: [-0.84, 1.96, -0.24], blade: [-0.74, 0.36, -0.56], free: [0.48, -0.1, 0.32] }],
    [1.06, { hips: [-0.05, 1.42, 0.12], turn: [-22, 9, 2], waist: [-10, 8, 1], chest: [-9, 6, 1], hand: [-0.8, 1.76, 0.38], blade: [-0.85, 0.04, 0.53], free: [0.54, -0.26, 0.26] }],
    [1.15, { hips: [0.06, 1.36, 0.22], turn: [16, 14, -2], waist: [8, 11, -2], chest: [7, 9, -2], head: [0, 16, 0], hand: [-0.08, 1.3, 1.0], aim: PREY, free: [0.62, -0.34, 0.06] }],
    [1.23, { hips: [0.11, 1.38, 0.22], turn: [38, 13, -5], waist: [16, 10, -4], chest: [15, 8, -4], head: [-6, 14, 4], hand: [0.52, 1.36, 0.58], blade: [0.88, -0.1, 0.46], free: [0.66, -0.28, -0.1] }],
    [1.4, { hips: [0.16, 1.44, 0.1], turn: [58, 6, -7], waist: [23, 5, -5], chest: [20, 2, -5], head: [-14, 14, 6], hand: [0.92, 1.95, 0.2], blade: [0.7, 0.3, -0.64], free: [0.66, -0.2, -0.1] }],
    [1.68, { hips: [0.18, 1.66, -0.1], turn: [66, -4, -8], waist: [26, -3, -5], chest: [22, -7, -5], head: [-16, 14, 7], hand: [0.72, 2.76, 0.16], blade: [0.42, 0.66, -0.62], free: [0.64, -0.12, 0.0] }],
    [1.8, { hips: [0.18, 1.64, -0.11], turn: [67, -4, -8], waist: [26, -3, -5], chest: [22, -7, -5], head: [-16, 14, 7], hand: [0.7, 2.78, 0.12], blade: [0.36, 0.66, -0.66], free: [0.64, -0.12, 0.0] }],
    [1.91, { hips: [0.04, 1.52, 0.12], turn: [24, 8, -2], waist: [10, 8, -1], chest: [10, 6, -1], hand: [0.46, 2.12, 0.9], blade: [0.8, 0.3, 0.52], free: [0.64, -0.26, 0.04] }],
    [2.0, { hips: [-0.06, 1.34, 0.26], turn: [-16, 16, 3], waist: [-8, 13, 2], chest: [-8, 11, 2], head: [0, 18, 0], hand: [0.06, 1.34, 0.88], aim: PREY, free: [0.66, -0.3, -0.1] }],
    [2.08, { hips: [-0.13, 1.3, 0.26], turn: [-42, 15, 6], waist: [-18, 12, 5], chest: [-16, 9, 5], head: [8, 16, -5], hand: [-0.56, 1.26, 0.56], blade: [-0.87, -0.18, 0.45], free: [0.66, -0.2, -0.18] }],
    [2.23, { hips: [-0.18, 1.48, 0.08], turn: [-64, 3, 8], waist: [-26, 1, 5], chest: [-22, -2, 5], head: [14, 14, -6], hand: [-0.86, 2.42, -0.56], blade: [-0.6, 0.52, -0.6], free: [0.46, 0.0, 0.4] }],
    [2.35, { hips: [-0.05, 1.42, 0.12], turn: [-28, 9, 3], waist: [-12, 8, 2], chest: [-11, 6, 2], hand: [-0.82, 1.92, 0.3], blade: [-0.86, 0.1, 0.5], free: [0.54, -0.2, 0.28] }],
    [2.45, { hips: [0.07, 1.32, 0.26], turn: [18, 16, -3], waist: [9, 13, -2], chest: [8, 11, -2], head: [0, 18, 0], hand: [-0.08, 1.28, 1.02], aim: PREY, free: [0.64, -0.3, 0.04] }],
    [2.53, { hips: [0.13, 1.32, 0.25], turn: [44, 14, -6], waist: [18, 11, -5], chest: [17, 8, -5], head: [-8, 16, 5], hand: [0.56, 1.3, 0.54], blade: [0.9, -0.12, 0.4], free: [0.66, -0.24, -0.12] }],
    [2.7, { hips: [0.16, 1.42, 0.12], turn: [58, 6, -6], waist: [22, 5, -4], chest: [19, 2, -4], head: [-10, 15, 5], hand: [0.8, 1.98, 0.22], blade: [0.7, 0.5, -0.5], both: 0.3, free: [0.56, -0.1, 0.12] }],
    [2.93, { hips: [0.06, 1.88, -0.16], turn: [22, -12, -3], waist: [7, -11, -2], chest: [5, -13, -2], head: [-2, 14, 2], hand: [0.12, 3.12, 0], blade: [0.18, 0.82, -0.54], both: 1 }],
    [3.05, { hips: [0.05, 1.88, -0.17], turn: [18, -13, -3], waist: [6, -12, -2], chest: [4, -14, -2], head: [-2, 15, 2], hand: [0.09, 3.12, -0.04], blade: [0.12, 0.78, -0.62] }],
    [3.16, { hips: [0.02, 1.62, 0.08], turn: [6, 6, -1], waist: [2, 8, 0], chest: [2, 7, 0], hand: [0.03, 2.38, 1.06], blade: [0.05, 0.7, 0.71] }],
    [3.25, { hips: [0, 1.28, 0.26], turn: [0, 20, 0], waist: [0, 17, 0], chest: [0, 15, 0], head: [0, 20, 0], hand: [-0.03, 1.18, 1.2], aim: [0, 0.94, 1.72] }],
    [3.34, { hips: [0, 1.12, 0.3], turn: [0, 24, 0], waist: [0, 20, 0], chest: [0, 17, 0], head: [0, 22, 0], hand: [-0.03, 0.78, 1.18], blade: [0, -0.24, 0.97] }],
    [3.48, { hips: [0, 1.2, 0.24], turn: [-2, 20, 0], waist: [0, 16, 0], chest: [0, 13, 0], head: [0, 20, 0], hand: [-0.05, 1.12, 0.92], blade: [-0.05, -0.22, 0.97] }],
    [3.7, { hips: [0, 1.92, -0.16], turn: [-2, -12, 0], waist: [0, -11, 0], chest: [0, -13, 0], head: [0, 8, 0], hand: [-0.03, 3.14, 0.06], blade: [0, 0.96, -0.26], both: 1 }],
    [3.83, { hips: [0, 1.96, -0.2], turn: [0, -14, 0], waist: [0, -13, 0], chest: [0, -15, 0], head: [0, 10, 0], hand: [-0.02, 3.16, -0.04], blade: [0, 0.88, -0.46] }],
    [3.94, { hips: [0, 1.66, 0.04], turn: [0, 6, 0], waist: [0, 8, 0], chest: [0, 8, 0], head: [0, 16, 0], hand: [-0.02, 2.38, 1.06], blade: [0, 0.72, 0.69] }],
    [4.03, { ...PLANTED, hips: [0, 1.16, 0.26], turn: [0, 15, 0] }],
    [4.12, { ...PLANTED, hips: [0, 0.98, 0.32], turn: [0, 19, 0], hand: [-0.02, 0.92, 1.12], head: [0, 24, 0] }],
    [4.46, { ...PLANTED, hips: [0, 1.04, 0.28], turn: [0, 18, 0], hand: [-0.02, 0.96, 1.1], head: [0, 20, 0] }],
    [4.68, { hips: [-0.02, 1.46, 0.08], turn: [-4, 11, 0], waist: [-1, 10, 0], chest: [-1, 9, 0], head: [1, 13, -1], hand: [-0.22, 1.6, 0.58], blade: [-0.2, -0.5, 0.84], both: 0.6, off: [0.38, 1.7, 0.5], point: [0.1, -0.9, 0.35] }],
    [4.93, REST],
  ],
};

/** Le dernier coup du prologue : il monte lentement, plus haut que tous les autres, et s'arrête là-haut. */
const Couperet = {
  name: 'Couperet', seconds: 2.65, hits: [1.75],
  poses: [
    from,
    [0.4, { hips: [0.04, 1.66, 0.02], turn: [10, 4, -2], waist: [4, 4, -1], chest: [4, 2, -1], head: [-2, 12, 1], hand: [-0.1, 1.9, 0.78], blade: [0.1, 0.1, 0.99], both: 0.7, off: [0.3, 1.9, 0.6] }],
    [0.95, { hips: [0, 1.9, -0.12], turn: [2, -8, 0], waist: [0, -8, 0], chest: [0, -10, 0], head: [0, 12, 0], hand: [-0.03, 3.12, 0.12], blade: [0.02, 0.97, -0.24], both: 1 }],
    [1.3, { hips: [0, 1.96, -0.18], turn: [0, -11, 0], waist: [0, -11, 0], chest: [0, -13, 0], head: [0, 16, 0], hand: [-0.02, 3.2, 0], blade: [0, 0.8, -0.6] }],
    [1.54, { hips: [0, 1.97, -0.19], turn: [0, -12, 0], waist: [0, -11, 0], chest: [0, -13, 0], head: [0, 17, 0], hand: [-0.02, 3.2, -0.02], blade: [0, 0.77, -0.64] }],
    [1.65, { hips: [0, 1.7, 0.06], turn: [0, 4, 0], waist: [0, 6, 0], chest: [0, 6, 0], head: [0, 16, 0], hand: [-0.02, 2.44, 1.02], blade: [0, 0.72, 0.69] }],
    [1.75, { hips: [0, 1.32, 0.26], turn: [0, 16, 0], waist: [0, 15, 0], chest: [0, 13, 0], head: [0, 20, 0], hand: [-0.03, 1.22, 1.16], aim: [0, 0.94, 1.72] }],
    [1.85, { hips: [0, 1.12, 0.3], turn: [0, 20, 0], waist: [0, 17, 0], chest: [0, 14, 0], head: [0, 22, 0], hand: [-0.03, 0.86, 1.14], blade: [0, -0.28, 0.96] }],
    [2.1, { hips: [0, 1.16, 0.28], turn: [0, 19, 0], waist: [0, 16, 0], chest: [0, 13, 0], head: [0, 18, 0], hand: [-0.03, 0.94, 1.06], blade: [-0.02, -0.31, 0.95], both: 1 }],
    [2.38, { hips: [-0.03, 1.5, 0.1], turn: [-5, 8, 0], waist: [-1, 8, 0], chest: [-2, 7, 1], head: [1, 12, -2], hand: [-0.3, 1.52, 0.6], blade: [-0.4, -0.48, 0.78], both: 0.1, off: [0.4, 1.66, 0.45] }],
    [2.65, REST],
  ],
};

// --- Ce qu'il subit. La mise en scène ajoute le recul, et tourne son buste dans le sens de la lame. ---

/** Un coup qu'il encaisse debout : la tête et la poitrine cèdent, la lame traîne derrière. */
const Touche = {
  name: 'Touche', seconds: 0.7, lead: 0,
  poses: [
    from,
    [0.09, { hips: [0.03, 1.64, -0.1], turn: [-4, -7, 2], waist: [0, -9, 0], chest: [4, -13, -2], head: [6, -8, 4], hand: [-0.6, 1.72, 0.16], blade: [-0.78, -0.36, 0.5], off: [0.56, 1.78, 0.3] }],
    [0.24, { hips: [0.03, 1.58, -0.08], turn: [-4, 2, 2], waist: [0, 5, 1], chest: [2, 8, -1], head: [5, 20, 3], hand: [-0.62, 1.6, 0.2], blade: [-0.8, -0.42, 0.4], off: [0.5, 1.64, 0.38] }],
    [0.7, REST],
  ],
};
/** Un coup qui le plie : le souffle coupé, la main libre se referme sur la poitrine. */
const Choc = {
  name: 'Choc', seconds: 0.95, lead: 0,
  poses: [
    from,
    [0.1, { hips: [0.05, 1.56, -0.2], turn: [-2, -14, 4], waist: [2, -14, 0], chest: [6, -17, -3], head: [10, -18, 6], hand: [-0.78, 1.96, 0.1], blade: [-0.88, 0.02, 0.46], free: [0.55, -0.05, 0.4] }],
    [0.27, { hips: [0.04, 1.38, -0.12], turn: [-2, 12, 3], waist: [0, 15, 1], chest: [2, 16, -2], head: [4, 34, 5], hand: [-0.66, 1.32, 0.26], blade: [-0.78, -0.34, 0.52], free: [0.12, -0.2, 0.4], point: [-0.8, 0.2, 0.3] }],
    [0.48, { hips: [0.03, 1.42, -0.08], turn: [-3, 11, 2], waist: [0, 13, 1], chest: [0, 14, -1], head: [3, 28, 3], hand: [-0.62, 1.4, 0.28], blade: [-0.76, -0.4, 0.52], free: [0.14, -0.2, 0.38], point: [-0.7, 0.1, 0.3] }],
    [0.95, REST],
  ],
};
/** Sa lame parée repart plus vite qu'elle n'est venue, et l'emporte : il reste ouvert, bras au loin, le temps d'être puni. */
const Repousse = {
  name: 'Repousse', seconds: 1.7, lead: 0,
  poses: [
    [0, { ...REST, hips: [0, 1.44, 0.1], turn: [-10, 6, 1], waist: [-4, 4, 1], chest: [-4, 2, 1], head: [2, 12, 0], hand: [-0.35, 1.7, 0.7], blade: [-0.4, 0.2, 0.9] }],
    [0.13, { hips: [-0.06, 1.62, -0.16], turn: [-34, -12, 5], waist: [-12, -12, 3], chest: [-10, -15, 3], head: [16, -8, -4], hand: [-0.9, 2.5, -0.1], blade: [-0.78, 0.58, -0.24], free: [0.74, -0.08, 0.04], point: [0.6, 0.1, 0.2] }],
    [0.34, { hips: [-0.1, 1.52, -0.26], turn: [-42, -9, 7], waist: [-15, -10, 4], chest: [-13, -13, 4], head: [20, 2, -6], hand: [-0.98, 2.3, -0.34], blade: [-0.86, 0.24, -0.45], free: [0.75, -0.14, 0.0] }],
    [0.9, { hips: [-0.08, 1.48, -0.22], turn: [-38, -4, 6], waist: [-13, -4, 3], chest: [-11, -6, 3], head: [18, 12, -5], hand: [-0.95, 2.02, -0.28], blade: [-0.88, -0.02, -0.47], free: [0.66, -0.3, 0.12], point: [0.2, -0.4, 0.5] }],
    [1.7, REST],
  ],
};
/** Il s'effondre, et n'a plus que son épée pour se tenir : plantée devant lui, les deux mains dessus, la tête basse. */
const DOWN = { hips: [0, 0.96, -0.08], turn: [0, 6, 0], waist: [0, 14, 0], chest: [0, 20, 1], head: [0, 40, 2], hand: [-0.03, 1.72, 0.92], blade: [0.03, -0.985, 0.14], both: 1, off: [0.2, 1.9, 0.8], elbow: [0, 0, 0], elbow2: [0, 0, 0] };
const Brise = {
  name: 'Brise', seconds: 1.9, open: true, lead: 0.6,
  poses: [
    [0, { ...REST, hips: [0, 1.6, 0] }],
    [0.12, { hips: [0.04, 1.62, -0.2], turn: [6, -14, -3], waist: [4, -14, 0], chest: [8, -18, 2], head: [6, -24, 3], hand: [-0.7, 2.3, 0.24], blade: [-0.6, 0.7, 0.3], free: [0.66, 0.02, 0.24], point: [0.5, 0.3, 0.3] }],
    [0.38, { hips: [0.05, 1.5, -0.16], turn: [4, -6, -3], waist: [2, -5, -1], chest: [2, -4, 0], head: [2, 4, 3], hand: [-0.2, 2.46, 0.76], blade: [-0.2, -0.45, 0.87], both: 0.4, off: [0.3, 2.3, 0.6] }],
    [0.56, { ...DOWN, hips: [0.02, 1.3, -0.12], turn: [0, 2, 0], waist: [0, 6, 0], chest: [0, 8, 0], head: [0, 20, 2], hand: [-0.03, 1.9, 0.86], blade: [0.02, -0.96, 0.27] }],
    [0.72, { ...DOWN, hips: [0, 0.9, -0.08], waist: [0, 17, 0], chest: [0, 23, 1], head: [0, 34, 2], hand: [-0.03, 1.7, 0.92] }],
    [0.95, { ...DOWN, hips: [0, 0.99, -0.08], waist: [0, 13, 0], chest: [0, 18, 1], head: [0, 46, 3] }],
    [1.9, DOWN],
  ],
};
/** À genoux, il cherche son souffle, accroché à sa lame. */
const Abattu = {
  name: 'Abattu', seconds: 2.8, poses: [[0, DOWN]], lead: 0,
  over(t, p) {
    const a = (t / 2.8) * Math.PI * 2;
    p.hips = v3.add(p.hips, [0, 0.014 * (1 - Math.cos(a)), 0]);
    p.waist = v3.add(p.waist, [0, -1.6 * (1 - Math.cos(a)), 0]);
    p.chest = v3.add(p.chest, [0, -2.6 * (1 - Math.cos(a)), 0.8 * Math.sin(a)]);
    p.head = v3.add(p.head, [0, -2 * (1 - Math.cos(a - 0.5)) + 2 * (1 - Math.cos(0.5)), 0]);
    return p;
  },
};
/** Il se hisse le long de son épée, l'arrache, et reprend sa garde. */
const Releve = {
  name: 'Releve', seconds: 1, lead: 0.5,
  poses: [
    [0, DOWN],
    [0.2, { ...DOWN, hips: [0, 0.94, 0.04], waist: [0, 22, 0], chest: [0, 24, 0], head: [0, 26, 0], hand: [-0.03, 1.68, 0.92] }],
    [0.42, { ...DOWN, hips: [0, 1.5, 0.02], turn: [-2, 4, 0], waist: [0, 6, 0], chest: [0, 6, 0], head: [0, 12, 0], hand: [-0.1, 2.2, 0.82], blade: [-0.12, -0.45, 0.88], both: 0.5, off: [0.4, 2, 0.6] }],
    [0.6, { hips: [0, 1.72, -0.08], turn: [-10, -5, 0], waist: [-4, -3, 0], chest: [-4, -4, 1], head: [2, 4, -2], hand: [-0.6, 2.24, 0.5], blade: [-0.6, 0.36, 0.71], both: 0, off: [0.46, 1.86, 0.4] }],
    [1, REST],
  ],
};
/** Il se redresse sous le coup, cherche encore à tenir, puis s'affaisse sur lui-même, comme une cire qui fond. La lame se couche devant lui. */
const Chute = {
  name: 'Chute', seconds: 2.7, open: true, lead: 0.6,
  poses: [
    [0, { ...REST, hips: [0, 1.62, 0] }],
    [0.14, { hips: [0.02, 1.66, -0.22], turn: [4, -16, -3], waist: [4, -16, 0], chest: [8, -20, 2], head: [6, -30, 2], hand: [-0.76, 2.0, 0.2], blade: [-0.8, 0.3, 0.5], free: [0.62, 0.05, 0.3], point: [0.5, 0.4, 0.3] }],
    [0.6, { hips: [0.02, 1.72, -0.2], turn: [2, -14, -2], waist: [2, -13, 0], chest: [4, -16, 1], head: [4, -26, 1], hand: [-0.72, 1.86, 0.24], blade: [-0.72, -0.2, 0.66], free: [0.6, 0.08, 0.34], point: [0.4, 0.5, 0.4] }],
    [1.05, { hips: [0, 1.36, -0.08], turn: [0, 0, 0], waist: [0, 4, 0], chest: [0, 6, 0], head: [2, 12, 2], hand: [-0.52, 1.3, 0.5], blade: [-0.5, -0.36, 0.78], free: [0.42, -0.5, 0.36], point: [0.1, -0.7, 0.4] }],
    [1.4, { hips: [0, 0.74, -0.04], turn: [0, 8, 0], waist: [0, 18, 0], chest: [0, 20, 0], head: [2, 38, 4], hand: [-0.52, 0.52, 0.76], blade: [-0.4, -0.13, 0.9], free: [0.34, -0.6, 0.3], point: [0, -0.5, 0.8] }],
    [1.62, { hips: [0, 0.62, -0.04], turn: [0, 13, 0], waist: [0, 25, 0], chest: [0, 26, 1], head: [3, 60, 6], hand: [-0.52, 0.32, 0.84], blade: [-0.38, -0.05, 0.92], free: [0.3, -0.58, 0.28] }],
    [2.0, { hips: [0, 0.6, -0.04], turn: [0, 12, 0], waist: [0, 24, 1], chest: [0, 25, 2], head: [3, 58, 8], hand: [-0.52, 0.3, 0.84], blade: [-0.38, -0.05, 0.92] }],
    [2.7, { hips: [0, 0.55, -0.04], turn: [0, 14, 0], waist: [0, 27, 1], chest: [0, 28, 2], head: [4, 66, 9], hand: [-0.52, 0.27, 0.86], blade: [-0.38, -0.045, 0.92], free: [0.3, -0.56, 0.3], point: [0, -0.4, 0.9] }],
  ],
};
/** Il se referme sur sa douleur, puis se déploie d'un coup, bras ouverts, le masque au ciel : c'est là qu'il se fend, à 0,9 s. */
const Colere = {
  name: 'Colere', seconds: 3,
  poses: [
    from,
    [0.42, { hips: [0.02, 1.42, 0.04], turn: [6, 10, -1], waist: [3, 15, 0], chest: [4, 18, 0], head: [2, 44, 2], hand: [-0.42, 1.36, 0.56], blade: [-0.62, -0.42, 0.66], free: [0.06, 0.22, 0.5], point: [-0.5, 0.8, -0.1] }],
    [0.74, { hips: [0.02, 1.32, 0.06], turn: [8, 12, -1], waist: [4, 18, 0], chest: [5, 21, 0], head: [2, 50, 2], hand: [-0.38, 1.24, 0.6], blade: [-0.62, -0.36, 0.7], free: [0.05, 0.24, 0.48] }],
    [0.95, { hips: [0, 1.82, -0.12], turn: [0, -12, 0], waist: [0, -13, 0], chest: [0, -18, 0], head: [0, -26, 0], hand: [-1.0, 2.34, 0.1], blade: [-0.8, 0.56, 0.2], free: [0.78, 0.0, 0.16], point: [0.7, 0.4, 0.2] }],
    [1.15, { hips: [0, 1.92, -0.16], turn: [0, -14, 0], waist: [0, -15, 0], chest: [0, -20, 0], head: [0, -32, 0], hand: [-1.02, 2.62, 0.02], blade: [-0.68, 0.73, 0.02], free: [0.8, 0.16, 0.12], point: [0.6, 0.6, 0.1] }],
    [2.0, { hips: [0, 1.9, -0.15], turn: [0, -13, 0], waist: [0, -14, 0], chest: [0, -18, 0], head: [0, -28, 0], hand: [-1.02, 2.56, 0.04], blade: [-0.7, 0.71, 0.05], free: [0.8, 0.12, 0.14] }],
    [2.5, { hips: [-0.02, 1.62, 0.06], turn: [-6, 6, 0], waist: [-2, 8, 0], chest: [-2, 9, 0], head: [2, 16, -2], hand: [-0.72, 1.9, 0.42], blade: [-0.74, -0.06, 0.66], free: [0.6, -0.36, 0.24], point: [0.1, -0.7, 0.4] }],
    [3, REST],
  ],
};

export const BLOWS = [Garde, Taillade, Enchainement, Fauche, Saignee, Onde, Fureur, Couperet];
export const REACTIONS = [Touche, Choc, Repousse, Brise, Abattu, Releve, Chute, Colere];
