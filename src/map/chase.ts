import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { smoothDamp, smoothstep, type Spring, wrap } from './smooth';
import type { Walker } from './walker';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const spring = (value = 0): Spring => ({ value, speed: 0 });

/** Ce que la caméra peut traverser. */
export interface Space {
  /** Elle peut reculer jusque-là. */
  open(x: number, z: number): boolean;
  /** Elle peut se décaler jusque-là. */
  free(x: number, z: number): boolean;
  ceiling(x: number, z: number): number;
  ground(x: number, z: number): number;
}
/** Le regard du joueur : voir `createView`. */
interface Look { readonly yaw: number; readonly pitch: number; readonly zoom: number; trail(step: number): void }

/**
 * La caméra dans le dos, la même partout : elle suit le corps avec un peu de souplesse, et l'œil suit la souris sans retard.
 * Elle regarde par-dessus l'épaule droite, et se rapproche quand un mur est là.
 */
export class Chase {
  readonly eye = new Vector3();
  readonly aim = new Vector3();
  fov = 0.95;
  private readonly x = spring();
  private readonly y = spring();
  private readonly z = spring();
  private readonly dist = spring(6);
  private readonly wide = spring();
  private readonly side = spring(1);
  private readonly yaw = spring();

  constructor(private readonly space: Space) {}

  /** Se place tout de suite derrière lui. */
  snap({ x, y, z }: Vector3): void {
    this.x.value = x; this.y.value = y; this.z.value = z;
  }

  /** `far` : son recul, en unités. `close` : de 0 à 1, elle se resserre sous un choc. `low` : de combien elle descend, quand il s'agenouille. */
  update(dt: number, { pos, face }: Walker, moved: number, moving: boolean, look: Look, far: number, close = 0, low = 0): void {
    const { yaw, pitch } = look, { space } = this;
    if (moving) look.trail(smoothDamp(this.yaw, clamp(wrap(face.value - Math.PI - yaw), -1.2, 1.2) * 0.75, 0.5, dt) * dt); else smoothDamp(this.yaw, 0, 0.25, dt);
    smoothDamp(this.x, pos.x, 0.09, dt); smoothDamp(this.z, pos.z, 0.09, dt); smoothDamp(this.y, pos.y, 0.2, dt); smoothDamp(this.wide, smoothstep(4.4, 8.2, moved), 0.4, dt);
    const cy = Math.cos(pitch), ex = Math.sin(yaw) * cy, ez = Math.cos(yaw) * cy, ey = Math.sin(pitch);
    const tx = this.x.value, ty = this.y.value + 2.25 - low, tz = this.z.value, reach = this.clear(tx, tz, ex, ez, far + 0.4 * this.wide.value);
    // Un mur approche : elle avance vite. La place revient : elle recule lentement.
    smoothDamp(this.dist, reach, reach < this.dist.value ? 0.07 : 0.55, dt);
    const dist = this.dist.value * (1 - close * 0.12), px = tx + ex * dist, pz = tz + ez * dist, ox = Math.cos(yaw) * 0.55, oz = -Math.sin(yaw) * 0.55;
    // Un mur sur sa droite : elle se recentre, au lieu d'entrer dedans.
    let side = 1; while (side > -0.7 && !space.free(px + ox * side, pz + oz * side)) side -= 0.4;
    smoothDamp(this.side, side, side < this.side.value ? 0.06 : 0.4, dt);
    const sx = ox * this.side.value, sz = oz * this.side.value;
    this.eye.set(tx + ex * dist + sx, Math.max(space.ground(tx, tz + ez * dist) + 0.35, ty + ey * dist + 0.25), tz + ez * dist + sz);
    this.eye.y = Math.min(this.eye.y, space.ceiling(this.eye.x, this.eye.z));
    this.aim.set(tx + sx - ex * 3, ty + 0.55 - ey * 3, tz + sz - ez * 3);
    this.fov = 0.95 + 0.11 * this.wide.value;
  }

  /** Recul possible derrière lui, au centimètre près : par paliers, la caméra tremblerait le long des murs. */
  private clear(x: number, z: number, dx: number, dz: number, far: number): number {
    const { space } = this;
    let ok = 1.2;
    for (let k = 1.5; k <= far; k += 0.35) {
      if (!space.open(x + dx * k, z + dz * k)) {
        let lo = ok, hi = k;
        for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (space.open(x + dx * m, z + dz * m)) lo = m; else hi = m; }
        return Math.max(1.3, lo - 0.3);
      }
      ok = k;
    }
    return far;
  }
}
