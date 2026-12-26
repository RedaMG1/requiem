import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Edge } from '../scene/trails';
import type { FireId } from './house/blaze';
import type { ChurchCandles } from './house/church';

/** Une unité du jeu vaut un peu moins qu'un mètre : le frère, 1,80 m, mesure 2,6 unités. */
export const METER = 1.45;

// --- La maison ---

/** Les moments du prologue : le matin, la nuit qui tombe, la maison le soir, le feu, l'aube, et la vieille cathédrale. */
export type Mood = 'morning' | 'dusk' | 'evening' | 'fire' | 'dawn' | 'church';
/** Vu du dessus : la cour est au nord (-z), derrière la maison. */
export type Side = 'north' | 'south' | 'east' | 'west' | 'roof';

/** Une place dans le décor. `facing` : angle autour de la verticale ; 0 regarde vers +z. */
export interface Mark {
  position: Vector3;
  facing: number;
}

export type MarkId =
  // Dehors, derrière la maison
  | 'door' | 'duelBrother' | 'duelStranger' | 'gate' | 'peg'
  // À table : assis
  | 'tableBrother' | 'tableSister' | 'tableMother' | 'window' | 'bed'
  // Dans la pièce
  | 'hearth' | 'chest' | 'boots' | 'inner'
  // Dans le village
  | 'fence' | 'neighbour' | 'well' | 'porch'
  // Sous la vieille cathédrale
  | 'altar' | 'steps' | 'grate' | 'cellMother' | 'cellSister';

/** Les bougies qu'on allume, qu'on souffle et qu'on déplace, une par une. */
export interface ChurchLights {
  readonly ids: ChurchCandles;
  light(index: number): void;
  snuff(index: number): void;
  /** Le pied là. Elle reste droite. */
  move(index: number, foot: Vector3): void;
  /** Comme avant qu'on entre : celle de l'autel brûle, les autres viennent de s'éteindre. */
  reset(): void;
}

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
  /** Là où est la bougie allumée : le bout de sa mèche. `null` : sur la table. */
  setWick(at: Vector3 | null): void;
  /** Le couvert du matin est sur la table, ou elle est débarrassée. */
  setTable(laid: boolean): void;
  /** La lumière de la petite flamme qu'on porte. `null` : aucune. Le point est relu à chaque image. */
  setLantern(at: Vector3 | null): void;
  /** Une grande lumière de feu, à cet endroit. `null` : celle de l'heure. */
  setGlow(at: { readonly x: number; readonly y: number; readonly z: number; readonly power: number } | null): void;
  /** Force d'un des feux de la nuit, de 0 à 1. */
  setFire(id: FireId, power: number): void;
  /** Le toit : 0 en place, 1 effondré. Les valeurs entre les deux se jouent image par image. */
  tearRoof(progress: number): void;
  /** La porte de la maison : 0 fermée, 1 grande ouverte. */
  setDoor(open: number): void;
  /** Celle de la chambre de leur mère. */
  setChamber(open: number): void;
  /** Le coffre est là, ou il n'en reste que la trace. */
  setChest(there: boolean): void;
  /** Le pan de clôture du voisin : 0 par terre, 1 debout. */
  setFence(up: number): void;
  /** La grille de la cave : 0 fermée, sa barre posée ; 1 la barre levée ; 2 grande ouverte. */
  setGate(open: number): void;
  /** Les bougies de la vieille cathédrale : voir `church.ts`. */
  readonly candles: ChurchLights;
  /** Où est le joueur : les ombres et ce qui flotte viennent avec lui. */
  follow(at: Vector3): void;
  /** Cache des pans du décor qui gêneraient la caméra. Ce qui n'est pas cité est visible. */
  setCut(hidden: readonly Side[]): void;
  /** Ces maillages projettent une ombre. */
  cast(meshes: readonly AbstractMesh[]): void;
  update(dtMs: number, nowMs: number): void;
}

// --- Les humains ---

export const HUMANS = ['brother', 'sister', 'mother', 'stranger'] as const;
export type HumanId = (typeof HUMANS)[number];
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
