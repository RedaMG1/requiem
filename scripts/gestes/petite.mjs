// Les gestes de la petite : neuf ans, un bâton, et un grand frère à battre. Tout le corps y va, l'équilibre suit comme il peut.
// Unités du jeu : elle mesure 1,9, ses épaules sont à 1,5 et son bassin à 0,96 quand elle se tient droite.
// Le bâton du frère est à 1,4 devant elle au moment du choc.
import { v3 } from './outils.mjs';

/** Bien campée, comme elle croit qu'un chevalier se tient. */
const REST = {
  hips: [0, 0.9, 0.02], turn: [-16, 2, 0], waist: [6, 3, 0], chest: [8, 4, 0], head: [0, 2, 0],
  hand: [-0.12, 1.08, 0.34], blade: [0.12, 0.86, 0.49], both: 1, free: [0.24, -0.18, 0.3], point: [0, 0.3, 1], elbow: [0, 0, 0], elbow2: [0, 0, 0],
  footL: { at: [0.14, 0.14], yaw: 12 }, footR: { at: [-0.15, -0.16], yaw: -36 },
};
const from = [0, REST];

/** Elle ne tient pas en place : elle se balance d'un pied sur l'autre en attendant. */
const Attente = {
  name: 'Attente', seconds: 1.6, grip: 0.1, poses: [from],
  over(t, p) {
    const a = (t / 1.6) * Math.PI * 2;
    p.hips = v3.add(p.hips, [0.03 * Math.sin(a), 0.014 * (1 - Math.cos(a * 2)), 0]);
    p.turn = v3.add(p.turn, [2.4 * Math.sin(a), 0, 1.6 * Math.sin(a)]);
    p.chest = v3.add(p.chest, [0, 0.8 * (1 - Math.cos(a * 2)), -2 * Math.sin(a)]);
    p.head = v3.add(p.head, [0, 0, 2.6 * Math.sin(a)]);
    return p;
  },
};

/** À deux mains, tout en haut, sur la pointe des pieds. Elle saute dessus, et le bâton l'emporte. */
const CoupHaut = {
  name: 'CoupHaut', seconds: 1.55, hits: [0.62], sides: [0], grip: 0.1,
  poses: [
    from,
    [0.16, { hips: [0, 0.8, 0.02], turn: [-10, 8, 0], waist: [2, 8, 0], chest: [2, 6, 0], head: [0, -4, 0], hand: [-0.08, 1.12, 0.4], blade: [0.04, 0.8, 0.6], footL: { at: [0.13, 0.1], yaw: 10, lift: 0.05 }, footR: { at: [-0.14, -0.16], yaw: -24 } }],
    [0.32, { hips: [0, 0.95, 0.02], turn: [-4, -6, 0], waist: [0, -7, 0], chest: [0, -8, 0], head: [0, 2, 0], hand: [-0.04, 1.84, 0.1], blade: [-0.02, 0.62, -0.78], footL: { at: [0.13, 0.18], yaw: 8, heel: 34 }, footR: { at: [-0.13, -0.06], yaw: -14, heel: 40 } }],
    [0.45, { hips: [0, 0.98, 0.04], turn: [-2, -7, 0], waist: [0, -8, 0], chest: [0, -10, 0], head: [0, 6, 0], hand: [-0.03, 1.94, 0.04], blade: [0, 0.4, -0.92], footL: { at: [0.13, 0.18], yaw: 8, heel: 40, lift: 0.05 }, footR: { at: [-0.13, -0.02], yaw: -12, heel: 46, lift: 0.07 } }],
    [0.55, { hips: [0, 0.98, 0.1], turn: [0, 10, 0], waist: [0, 8, 0], chest: [0, 8, 0], head: [0, 8, 0], hand: [-0.03, 1.64, 0.78], blade: [0, 0.72, 0.69], footL: { at: [0.14, 0.26], yaw: 8, heel: 16, lift: 0.04 }, footR: { at: [-0.13, 0.06], yaw: -12, heel: 40, lift: 0.05 } }],
    [0.62, { hips: [0, 0.8, 0.18], turn: [0, 24, 0], waist: [0, 16, 0], chest: [0, 13, 0], head: [0, 8, 0], hand: [-0.03, 1.12, 1.08], blade: [0, 0.12, 0.99], footL: { at: [0.14, 0.3], yaw: 8 }, footR: { at: [-0.14, 0.08], yaw: -14, heel: 30 } }],
    [0.7, { hips: [0, 0.7, 0.22], turn: [0, 32, 0], waist: [0, 20, 0], chest: [0, 16, 0], head: [0, 16, 0], hand: [-0.03, 0.66, 1.0], blade: [0, -0.48, 0.88], both: 1 }],
    [0.84, { hips: [0.03, 0.76, 0.28], turn: [4, 34, -4], waist: [2, 18, -2], chest: [2, 14, -2], head: [0, 10, 3], hand: [-0.1, 0.7, 0.96], blade: [-0.1, -0.42, 0.9], both: 0.3, free: [0.42, 0.04, 0.14], point: [0.8, 0.4, 0], footL: { at: [0.14, 0.3], yaw: 8 }, footR: { at: [-0.13, 0.34], yaw: -8, heel: 14, lift: 0.1 } }],
    [1.0, { hips: [0.02, 0.8, 0.28], turn: [2, 18, 3], waist: [2, 8, 2], chest: [2, 6, 2], head: [0, 6, -4], hand: [-0.28, 0.86, 0.66], blade: [-0.36, -0.2, 0.91], both: 0, free: [0.46, 0.1, 0.04], footL: { at: [0.14, 0.3], yaw: 8, heel: 16 }, footR: { at: [-0.14, 0.42], yaw: -8 } }],
    [1.25, { hips: [0, 0.88, 0.1], turn: [-10, 4, 0], waist: [4, 3, 0], chest: [4, 4, 0], head: [0, 0, 2], hand: [-0.18, 1.02, 0.42], blade: [-0.06, 0.6, 0.8], both: 0.6, free: [0.28, -0.12, 0.26], point: [0, 0.3, 1], footL: { at: [0.14, 0.16], yaw: 12, lift: 0.04 }, footR: { at: [-0.14, 0.2], yaw: -20, lift: 0.05 } }],
    [1.55, REST],
  ],
};

/** Elle prend son élan comme pour lancer une pierre dans l'eau, et le tour l'emporte. */
const CoupTravers = {
  name: 'CoupTravers', seconds: 1.5, hits: [0.6], sides: [1], grip: 0.1,
  poses: [
    from,
    [0.2, { hips: [-0.04, 0.88, -0.04], turn: [-44, -2, 5], waist: [-14, 0, 2], chest: [-14, -2, 2], head: [2, 4, -3], hand: [-0.42, 1.34, -0.08], blade: [-0.5, 0.52, -0.69], both: 0.9, footL: { at: [0.12, 0.2], yaw: 0, heel: 24 }, footR: { at: [-0.16, -0.18], yaw: -50 } }],
    [0.42, { hips: [-0.06, 0.92, -0.08], turn: [-58, -4, 7], waist: [-20, -1, 3], chest: [-18, -3, 3], head: [4, 5, -5], hand: [-0.5, 1.5, -0.3], blade: [-0.22, 0.5, -0.84], both: 1, footL: { at: [0.1, 0.24], yaw: -4, heel: 34, lift: 0.07 }, footR: { at: [-0.16, -0.18], yaw: -54 } }],
    [0.53, { hips: [0.0, 0.86, 0.06], turn: [-18, 8, 0], waist: [-8, 6, 0], chest: [-8, 5, 0], hand: [-0.42, 1.24, 0.38], blade: [-0.84, 0.18, 0.51], footL: { at: [0.13, 0.32], yaw: 10 } }],
    [0.6, { hips: [0.03, 0.83, 0.14], turn: [16, 14, -3], waist: [8, 10, -1], chest: [9, 8, -1], head: [0, 6, 0], hand: [-0.04, 1.14, 0.78], blade: [-0.03, 0.06, 1], both: 1 }],
    [0.67, { hips: [0.07, 0.84, 0.15], turn: [50, 13, -8], waist: [18, 8, -4], chest: [18, 6, -4], head: [4, 8, 4], hand: [0.46, 1.12, 0.52], blade: [0.93, 0.0, 0.36], both: 0.6, free: [0.3, -0.12, 0.28], footR: { at: [-0.12, -0.1], yaw: -20, heel: 50, lift: 0.03 } }],
    [0.8, { hips: [0.1, 0.88, 0.12], turn: [86, 8, -12], waist: [24, 4, -5], chest: [22, 2, -5], head: [26, 8, 8], hand: [0.5, 1.22, -0.06], blade: [0.52, 0.24, -0.82], both: 0, free: [0.42, 0.08, 0.02], point: [0.4, 0.5, -0.5], footL: { at: [0.13, 0.32], yaw: 34 }, footR: { at: [0.02, 0.16], yaw: 26, heel: 26, lift: 0.16 } }],
    [0.96, { hips: [0.08, 0.86, 0.16], turn: [70, 6, 8], waist: [14, 4, 5], chest: [12, 3, 5], head: [14, 6, -8], hand: [0.42, 1.18, 0.02], blade: [0.66, 0.1, -0.74], free: [0.46, 0.14, -0.04], footL: { at: [0.13, 0.32], yaw: 40, heel: 10 }, footR: { at: [-0.12, 0.3], yaw: 20, lift: 0.02 } }],
    [1.2, { hips: [0.02, 0.88, 0.08], turn: [14, 4, 0], waist: [6, 4, 0], chest: [6, 4, 0], head: [0, 2, 3], hand: [0.1, 1.06, 0.4], blade: [0.3, 0.5, 0.81], both: 0.5, free: [0.28, -0.1, 0.26], point: [0, 0.3, 1], footL: { at: [0.14, 0.2], yaw: 20, lift: 0.05 }, footR: { at: [-0.14, 0.12], yaw: -8, lift: 0.04 } }],
    [1.5, REST],
  ],
};

/** Elle recule d'un pas, vise d'un œil, et se jette. La pointe arrive avant les pieds. */
const CoupPointe = {
  name: 'CoupPointe', seconds: 1.5, hits: [0.6], sides: [0], grip: 0.1,
  poses: [
    from,
    [0.22, { hips: [-0.02, 0.8, -0.1], turn: [-46, 8, 3], waist: [-12, 8, 0], chest: [-12, 6, 0], head: [2, 0, 8], hand: [-0.28, 1.04, -0.06], blade: [0.14, 0.08, 0.99], both: 0.6, free: [0.2, -0.12, 0.4], point: [0, 0.1, 1], footL: { at: [0.13, 0.2], yaw: 6 }, footR: { at: [-0.16, -0.3], yaw: -48 } }],
    [0.42, { hips: [-0.02, 0.76, -0.14], turn: [-52, 10, 3], waist: [-14, 10, 0], chest: [-13, 7, 0], head: [2, 0, 10], hand: [-0.3, 1.0, -0.14], blade: [0.15, 0.1, 0.98], both: 0.3, free: [0.18, -0.1, 0.42], footL: { at: [0.13, 0.2], yaw: 6 }, footR: { at: [-0.16, -0.3], yaw: -48, heel: 8 } }],
    [0.52, { hips: [0, 0.84, 0.08], turn: [-20, 20, 1], waist: [-6, 10, 0], chest: [-5, 8, 0], head: [0, 2, 4], hand: [-0.2, 1.1, 0.68], blade: [0.08, 0.08, 0.99], both: 0, free: [0.34, -0.12, 0.24], footL: { at: [0.13, 0.42], yaw: 6, lift: 0.1, pitch: -12 }, footR: { at: [-0.15, -0.28], yaw: -34, heel: 44 } }],
    [0.6, { hips: [0.01, 0.82, 0.24], turn: [12, 30, -1], waist: [7, 13, 0], chest: [8, 10, 0], head: [0, 4, 0], hand: [-0.04, 1.12, 1.14], blade: [0.02, 0.06, 1], free: [0.42, 0.06, -0.14], point: [0.6, 0.3, -0.7], footL: { at: [0.13, 0.46], yaw: 6 }, footR: { at: [-0.15, -0.24], yaw: -24, heel: 56, lift: 0.02 } }],
    [0.7, { hips: [0.02, 0.84, 0.34], turn: [16, 36, -3], waist: [8, 14, -1], chest: [9, 11, -1], head: [0, 6, 2], hand: [-0.02, 1.06, 1.24], blade: [0.03, -0.06, 1], free: [0.44, 0.16, -0.16], footR: { at: [-0.12, -0.24], yaw: -10, heel: 60, lift: 0.22 } }],
    [0.88, { hips: [0.05, 0.88, 0.36], turn: [10, 30, -9], waist: [6, 10, -4], chest: [6, 6, -4], head: [0, 4, 10], hand: [-0.2, 1.2, 1.12], blade: [-0.2, 0.2, 0.96], free: [0.46, 0.2, -0.06], point: [0.8, 0.5, -0.2], footL: { at: [0.13, 0.46], yaw: 6, heel: 14 }, footR: { at: [-0.16, -0.1], yaw: -10, heel: 40, lift: 0.3 } }],
    [1.05, { hips: [0.01, 0.84, 0.3], turn: [0, 10, 4], waist: [2, 4, 2], chest: [2, 4, 2], head: [0, 2, -5], hand: [-0.28, 1.08, 0.72], blade: [-0.3, 0.32, 0.9], free: [0.42, 0.1, 0.06], footR: { at: [-0.15, 0.3], yaw: -14, lift: 0.02 } }],
    [1.26, { hips: [0, 0.88, 0.14], turn: [-10, 3, 0], waist: [4, 3, 0], chest: [5, 4, 0], head: [0, 0, 2], hand: [-0.18, 1.04, 0.44], blade: [-0.04, 0.64, 0.77], both: 0.6, free: [0.28, -0.12, 0.26], point: [0, 0.3, 1], footL: { at: [0.14, 0.24], yaw: 10, lift: 0.05 }, footR: { at: [-0.15, 0.06], yaw: -26, lift: 0.05 } }],
    [1.5, REST],
  ],
};

/** Accroupie, le bâton au ras de l'herbe : elle fauche, tourne avec, et finit une main par terre. */
const CoupBas = {
  name: 'CoupBas', seconds: 1.85, hits: [0.9], sides: [1], grip: 0.1,
  poses: [
    from,
    [0.28, { hips: [-0.04, 0.66, -0.04], turn: [-42, 14, 3], waist: [-12, 14, 0], chest: [-12, 12, 0], head: [2, 0, -4], hand: [-0.44, 0.78, -0.02], blade: [-0.66, 0.1, -0.74], both: 0, free: [0.3, -0.18, 0.3], footL: { at: [0.18, 0.24], yaw: 14 }, footR: { at: [-0.2, -0.22], yaw: -44 } }],
    [0.68, { hips: [-0.06, 0.59, -0.06], turn: [-60, 18, 4], waist: [-18, 18, 0], chest: [-16, 14, 0], head: [4, -6, -7], hand: [-0.46, 0.62, -0.2], blade: [-0.42, 0.06, -0.9], free: [0.26, -0.14, 0.34], footL: { at: [0.18, 0.24], yaw: 10, heel: 10 }, footR: { at: [-0.2, -0.22], yaw: -50 } }],
    [0.82, { hips: [-0.01, 0.59, 0.04], turn: [-20, 24, 0], waist: [-8, 18, 0], chest: [-8, 14, 0], head: [0, -6, 0], hand: [-0.56, 0.5, 0.34], blade: [-0.9, -0.14, 0.42], free: [0.36, -0.2, 0.18], footL: { at: [0.18, 0.24], yaw: 14 } }],
    [0.9, { hips: [0.03, 0.59, 0.08], turn: [16, 26, -3], waist: [8, 18, 0], chest: [9, 15, 0], head: [0, -4, 0], hand: [-0.06, 0.46, 0.74], blade: [-0.02, -0.14, 0.99], free: [0.38, -0.2, 0.02], footR: { at: [-0.2, -0.2], yaw: -34, heel: 34 } }],
    [0.98, { hips: [0.07, 0.59, 0.06], turn: [52, 22, -8], waist: [18, 15, -3], chest: [18, 12, -3], head: [8, 0, 4], hand: [0.52, 0.5, 0.42], blade: [0.95, -0.04, 0.3], free: [0.36, -0.3, -0.06], point: [0.3, -0.8, -0.3] }],
    [1.12, { hips: [0.08, 0.54, 0.0], turn: [82, 14, -14], waist: [22, 12, -6], chest: [20, 9, -6], head: [30, 0, 8], hand: [0.52, 0.66, -0.16], blade: [0.5, 0.3, -0.81], free: [0.3, -0.58, -0.02], point: [0.1, -1, 0], footL: { at: [0.18, 0.24], yaw: 34, heel: 20 }, footR: { at: [-0.18, -0.16], yaw: 6, heel: 44 } }],
    [1.32, { hips: [0.05, 0.58, 0.0], turn: [62, 14, -6], waist: [16, 12, -2], chest: [14, 9, -2], head: [14, 0, 5], hand: [0.44, 0.72, 0.04], blade: [0.62, 0.36, -0.7], free: [0.3, -0.52, 0.04], footL: { at: [0.18, 0.24], yaw: 30, heel: 10 }, footR: { at: [-0.18, -0.16], yaw: 0, heel: 34 } }],
    [1.58, { hips: [0.01, 0.8, 0.04], turn: [6, 8, 0], waist: [6, 6, 0], chest: [6, 6, 0], head: [0, 0, 2], hand: [0.04, 0.98, 0.4], blade: [0.24, 0.6, 0.76], both: 0.5, free: [0.26, -0.16, 0.28], point: [0, 0.3, 1], footL: { at: [0.16, 0.18], yaw: 18, lift: 0.03 }, footR: { at: [-0.16, -0.16], yaw: -24, heel: 8 } }],
    [1.85, REST],
  ],
};

export const SISTER = [Attente, CoupHaut, CoupTravers, CoupPointe, CoupBas];
