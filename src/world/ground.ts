/** Où l'on peut marcher, voir, et faire passer la caméra. Que des formes simples : une zone de plus, c'est quelques lignes. */

export interface Rect { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number }
export interface Disc { readonly x: number; readonly z: number; readonly r: number }
/** Un couloir d'un point à l'autre, qui peut s'élargir. */
export interface Lane { readonly ax: number; readonly az: number; readonly ar: number; readonly bx: number; readonly bz: number; readonly br: number }
export type Area = Rect | Disc | Lane;
export type Block = (Rect | Disc) & {
  /** On voit, et la caméra passe, par-dessus. */
  readonly low?: boolean;
  /** N'arrête que tant que la grille est fermée. */
  readonly gate?: boolean;
};

export interface Ground {
  /** Où l'on marche. */
  readonly areas: readonly Area[];
  /** Ce qu'on contourne. */
  readonly blocks: readonly Block[];
  /** Où la caméra peut passer librement : au-dessus de l'eau, en pleine campagne. */
  readonly air: readonly Rect[];
}

export const rect = (x0: number, x1: number, z0: number, z1: number): Rect => ({ x0, x1, z0, z1 });
export const within = ({ x0, x1, z0, z1 }: Rect, x: number, z: number, r = 0) => x > x0 + r && x < x1 - r && z > z0 + r && z < z1 - r;

/** Distance au bord d'une aire, vue de l'intérieur. Négative dehors. */
function inside(a: Area, x: number, z: number): number {
  if ('x0' in a) return Math.min(x - a.x0, a.x1 - x, z - a.z0, a.z1 - z);
  if ('r' in a) return a.r - Math.hypot(x - a.x, z - a.z);
  const dx = a.bx - a.ax, dz = a.bz - a.az, t = Math.min(1, Math.max(0, ((x - a.ax) * dx + (z - a.az) * dz) / (dx * dx + dz * dz)));
  return a.ar + (a.br - a.ar) * t - Math.hypot(x - a.ax - dx * t, z - a.az - dz * t);
}
/** Distance à un obstacle, vue de l'extérieur, coins arrondis. */
function outside(b: Rect | Disc, x: number, z: number): number {
  if ('r' in b) return Math.hypot(x - b.x, z - b.z) - b.r;
  const dx = Math.max(b.x0 - x, x - b.x1), dz = Math.max(b.z0 - z, z - b.z1);
  return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
}

export interface Body { x: number; z: number; vx: number; vz: number }

/** Le sol de quelques zones réunies : celle où l'on est, et ses voisines. */
export class Field {
  #areas: readonly Area[] = [];
  #blocks: readonly Block[] = [];
  #air: readonly Rect[] = [];

  constructor(grounds: readonly Ground[] = []) {
    this.focus(grounds);
  }

  /** Ne regarde plus que ces zones : le coût ne dépend pas de la taille du monde. */
  focus(grounds: readonly Ground[]): void {
    this.#areas = grounds.flatMap(g => g.areas);
    this.#blocks = grounds.flatMap(g => g.blocks);
    this.#air = grounds.flatMap(g => g.air);
  }

  #reach(x: number, z: number): number {
    let best = -Infinity;
    for (const a of this.#areas) best = Math.max(best, inside(a, x, z));
    return best;
  }

  /** Distance qu'il reste avant le bord le plus proche. Négative : on est dans un mur. */
  room(x: number, z: number, gateOpen: boolean): number {
    let best = this.#reach(x, z);
    for (const b of this.#blocks) if (!b.gate || !gateOpen) best = Math.min(best, outside(b, x, z));
    return best;
  }

  walkable(x: number, z: number, r: number, gateOpen: boolean): boolean {
    return this.room(x, z, gateOpen) > r;
  }

  /** La caméra peut se tenir là : ni dans une maison, ni dans un mur. */
  open(x: number, z: number): boolean {
    if (this.#reach(x, z) <= -0.7 && !this.#air.some(a => within(a, x, z))) return false;
    for (const b of this.#blocks) if (!b.low && !b.gate && outside(b, x, z) < -0.05) return false;
    return true;
  }

  /** Vrai si rien ne coupe la ligne entre deux points. On voit par-dessus ce qui est bas. */
  sightline(x0: number, z0: number, x1: number, z1: number, gateOpen: boolean): boolean {
    const steps = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.4);
    for (let i = 1; i < steps; i++) {
      const x = x0 + ((x1 - x0) * i) / steps, z = z0 + ((z1 - z0) * i) / steps;
      if (this.#reach(x, z) <= 0.05) return false;
      for (const b of this.#blocks) if (!b.low && (!b.gate || !gateOpen) && outside(b, x, z) < 0.05) return false;
    }
    return true;
  }

  /** Écarte le corps des murs, et ne lui retire que la vitesse qui poussait dedans : il glisse le long, sans jamais coller. */
  slide(body: Body, radius: number, gateOpen: boolean): void {
    const h = 0.02;
    for (let i = 0; i < 4; i++) {
      const missing = radius - this.room(body.x, body.z, gateOpen);
      if (missing <= 0) return;
      let nx = this.room(body.x + h, body.z, gateOpen) - this.room(body.x - h, body.z, gateOpen);
      let nz = this.room(body.x, body.z + h, gateOpen) - this.room(body.x, body.z - h, gateOpen);
      const length = Math.hypot(nx, nz);
      if (length < 1e-6) return;
      nx /= length; nz /= length;
      body.x += nx * missing; body.z += nz * missing;
      const into = body.vx * nx + body.vz * nz;
      if (into >= 0) continue;
      body.vx -= nx * into; body.vz -= nz * into;
      // Pile en face d'un tronc, rien ne le pousse d'un côté plutôt que de l'autre : on choisit pour lui.
      const round = this.#blocks.some(b => 'r' in b && b.r > 0.4 && outside(b, body.x, body.z) < radius + 0.1);
      if (round && Math.hypot(body.vx, body.vz) < -into * 0.3) {
        body.vx -= nz * into * 0.5; body.vz += nx * into * 0.5;
        body.x += nz * missing; body.z -= nx * missing;
      }
    }
  }
}
