import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Edge } from '../scene/trails';

/** Une unité du jeu vaut un peu moins qu'un mètre : le frère, 1,80 m, mesure 2,6 unités. */
export const METER = 1.45;

// --- La maison ---

export type Mood = 'day' | 'evening' | 'night' | 'dawn';
/** Vu du dessus : la cour est au nord (-z), derrière la maison. */
export type Side = 'north' | 'south' | 'east' | 'west' | 'roof';

/** Une place dans le décor. `facing` : angle autour de la verticale ; 0 regarde vers +z. */
export interface Mark {
  position: Vector3;
  facing: number;
}

export type MarkId =
  // Jour, dans la cour
  | 'lessonBrother' | 'lessonSister' | 'door'
  // Soir, à table : assis
  | 'tableBrother' | 'tableSister' | 'tableMother' | 'window' | 'bed'
  // Nuit : debout, dans la pièce ouverte vers la cour
  | 'nightBrother' | 'nightSister' | 'nightMother' | 'nightWatcher'
  // Aube
  | 'dawnBrother' | 'dawnMother' | 'grave' | 'stick' | 'road';

export interface House {
  readonly marks: Readonly<Record<MarkId, Mark>>;
  /** Hauteur de l'assise d'une chaise. */
  readonly seat: number;
  /** Change la lumière, le ciel et l'état du décor. Toujours appelé derrière un écran noir. */
  setMood(mood: Mood): void;
  /** Volets : 0 ouverts, 1 fermés. */
  setShutters(closed: number): void;
  /** Bougie de la table : 0 éteinte, 1 pleine flamme. */
  setCandle(flame: number): void;
  /** Une lanterne éclaire là. `null` : éteinte. Le point est relu à chaque image. */
  setLantern(at: Vector3 | null): void;
  /** Le toit : 0 en place, 1 arraché et parti. Les valeurs entre les deux se jouent image par image. */
  tearRoof(progress: number): void;
  /** À l'aube, une tombe avec la bougie posée dessus. */
  setGrave(on: boolean): void;
  /** Cache des pans du décor qui gêneraient la caméra. Ce qui n'est pas cité est visible. */
  setCut(hidden: readonly Side[]): void;
  /** Ces maillages projettent une ombre. */
  cast(meshes: readonly AbstractMesh[]): void;
  update(dtMs: number, nowMs: number): void;
}

// --- Les humains ---

export type HumanId = 'brother' | 'sister' | 'mother';
export type Expression = 'calm' | 'smile' | 'fear' | 'grief' | 'anger';
/** Ce qu'il tient dans la main droite. */
export type Held = 'sword' | 'broken' | 'stick' | null;

export interface Human {
  readonly root: TransformNode;
  readonly head: TransformNode;
  /** Un point entre les deux yeux, accroché à la tête : pour les gros plans, et pour se regarder. */
  readonly eyes: TransformNode;
  readonly chest: TransformNode;
  readonly rightHand: TransformNode;
  readonly leftHand: TransformNode;
  readonly meshes: readonly AbstractMesh[];
  readonly clip: string;
  play(clip: string, options?: { loop?: boolean; fadeMs?: number; speed?: number }): void;
  /** Fige un geste à un instant précis : c'est l'histoire qui le fait avancer. */
  hold(clip: string, seconds: number, fadeMs?: number): void;
  duration(clip: string): number;
  /** Passe doucement à cette expression. */
  feel(expression: Expression, ms?: number): void;
  /** La bouche bouge tant qu'il parle. */
  talk(on: boolean): void;
  /** Ferme les yeux doucement et les garde fermés. Le clignement s'arrête pendant ce temps. */
  sleep(on: boolean): void;
  /** Suit un point des yeux et de la tête. `null` : regarde devant soi. */
  look(at: Vector3 | null): void;
  give(item: Held): void;
  /** Referme sa main gauche sur l'anneau de la lanterne, ou la relâche. */
  carry(on: boolean): void;
  /** Le tranchant de ce qu'il tient. */
  readonly edge: Edge;
  setEnabled(on: boolean): void;
  update(dtMs: number, nowMs: number): void;
}
