/** Le plan du lieu, en mètres. C'est lui que suivent à la fois la carte de dev, les collisions et le décor. */
export interface Zone { x0: number; x1: number; z0: number; z1: number; name?: string }
const zone = (x0: number, x1: number, z0: number, z1: number, name?: string): Zone => ({ x0, x1, z0, z1, name });

export const ZONES: Zone[] = [
  zone(-2.3, 2.3, 11, 47, 'La jetée'),
  zone(-12, 12, 1, 14, 'Le quai'),
  zone(-6.4, -1.6, -13, 3, 'La ruelle'),
  zone(-6.4, 2.4, -16.4, -11.6),
  zone(-2.4, 2.4, -32, -12),
  zone(-24, -11, -46.4, -41.6),
  zone(-46, -22, -56, -32, 'Le cloître'),
  zone(11, 24, -46.4, -41.6),
  zone(22, 46, -58, -30, 'Le cimetière'),
  zone(-5, 5, -67, -55),
  zone(-6, 6, -87, -65, 'Le grand escalier'),
  zone(-16, 16, -98, -85, 'La cathédrale'),
];
export const PLACE = { x: 0, z: -44, r: 14, name: 'La place' };
/** Ce qu'on contourne : jardin du cloître, arbre de la place. */
export const GARDEN = zone(-39.5, -28.5, -49.5, -38.5);
export const TREE = { x: 0, z: -44, r: 1.9 };
export const GATE_Z = -61;
export const STAIRS = { z0: -65, z1: -86, top: 9 };
export const ALTARS = [{ x: -43.6, z: -44 }, { x: 41.5, z: -35 }];
export const FOES: { path: [number, number][] }[] = [
  { path: [[0, -20], [0, -30]] },
  { path: [[-42.5, -35.5], [-25.5, -35.5], [-25.5, -52.5], [-42.5, -52.5]] },
  { path: [[27, -50], [40, -53], [41, -42], [29, -38]] },
];

/** Fonds de salle où un veilleur poursuit. Au-delà, il renonce et retourne à sa ronde. */
export const HOMES: Zone[] = [zone(-6.4, 2.4, -32, -8), zone(-46, -20, -56, -32), zone(20, 46, -58, -30)];

const inside = ({ x0, x1, z0, z1 }: Zone, x: number, z: number, r: number) => x > x0 + r && x < x1 - r && z > z0 + r && z < z1 - r;

export function walkable(x: number, z: number, r: number, gateOpen: boolean): boolean {
  if (x > GARDEN.x0 - r && x < GARDEN.x1 + r && z > GARDEN.z0 - r && z < GARDEN.z1 + r) return false;
  if (Math.hypot(x - TREE.x, z - TREE.z) < TREE.r + r) return false;
  if (!gateOpen && Math.abs(x) < 6 && Math.abs(z - GATE_Z) < 0.4 + r) return false;
  return Math.hypot(x - PLACE.x, z - PLACE.z) < PLACE.r - r || ZONES.some(area => inside(area, x, z, r));
}

/** Vrai si rien ne coupe la ligne entre deux points. On voit par-dessus le muret du jardin. */
export function sightline(x0: number, z0: number, x1: number, z1: number, gateOpen: boolean): boolean {
  const steps = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.4);
  for (let i = 1; i < steps; i++) {
    const x = x0 + ((x1 - x0) * i) / steps, z = z0 + ((z1 - z0) * i) / steps;
    if (!walkable(x, z, 0.05, gateOpen) && !inside(GARDEN, x, z, 0)) return false;
  }
  return true;
}

export function groundAt(_x: number, z: number): number {
  if (z > STAIRS.z0) return 0;
  return Math.min(1, (STAIRS.z0 - z) / (STAIRS.z0 - STAIRS.z1)) * STAIRS.top;
}

/** Distance qu'il reste avant le bord le plus proche. Négative : on est dans un mur. */
export function room(x: number, z: number, gateOpen: boolean): number {
  let best = PLACE.r - Math.hypot(x - PLACE.x, z - PLACE.z);
  for (const { x0, x1, z0, z1 } of ZONES) best = Math.max(best, Math.min(x - x0, x1 - x, z - z0, z1 - z));
  best = Math.min(best, Math.hypot(x - TREE.x, z - TREE.z) - TREE.r, outside(GARDEN, x, z));
  for (const { x: ax, z: az } of ALTARS) best = Math.min(best, Math.hypot(x - ax, z - az) - 0.9);
  if (!gateOpen) best = Math.min(best, outside(GATE, x, z));
  return best;
}
const GATE = zone(-6, 6, GATE_Z - 0.4, GATE_Z + 0.4);
/** Distance à un bloc vu de l'extérieur, coins arrondis compris. */
function outside({ x0, x1, z0, z1 }: Zone, x: number, z: number): number {
  const dx = Math.max(x0 - x, x - x1), dz = Math.max(z0 - z, z - z1);
  return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
}

export interface Body { x: number; z: number; vx: number; vz: number }

/** Écarte le corps des murs, et ne lui retire que la vitesse qui poussait dedans : il glisse le long, sans jamais coller. */
export function slide(body: Body, radius: number, gateOpen: boolean): void {
  const h = 0.02;
  for (let i = 0; i < 4; i++) {
    const missing = radius - room(body.x, body.z, gateOpen);
    if (missing <= 0) return;
    let nx = room(body.x + h, body.z, gateOpen) - room(body.x - h, body.z, gateOpen);
    let nz = room(body.x, body.z + h, gateOpen) - room(body.x, body.z - h, gateOpen);
    const length = Math.hypot(nx, nz);
    if (length < 1e-6) return;
    nx /= length; nz /= length;
    body.x += nx * missing; body.z += nz * missing;
    const into = body.vx * nx + body.vz * nz;
    if (into >= 0) continue;
    body.vx -= nx * into; body.vz -= nz * into;
    // Pile en face de l'arbre, rien ne la pousse d'un côté plutôt que de l'autre : on choisit pour elle.
    const round = Math.hypot(body.x - TREE.x, body.z - TREE.z) < TREE.r + radius + 0.1;
    if (round && Math.hypot(body.vx, body.vz) < -into * 0.3) {
      body.vx -= nz * into * 0.5; body.vz += nx * into * 0.5;
      body.x += nz * missing; body.z -= nx * missing;
    }
  }
}
