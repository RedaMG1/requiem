import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';
import { createRng } from '../core/rng';
import type { ActorId } from '../core/types';

type Ctx = CanvasRenderingContext2D;

/** Chaque personnage a son quart de l'image : robe, pèlerine et manches. */
const TILE = 1024;
const TILES: readonly ActorId[] = ['duelist', 'colossus', 'mage', 'boss'];
const ROBE = { y: 4, height: 612 };
const MANTLE = { y: 626, height: 264 };
const SLEEVE = { y: 900, height: 120 };

export type ClothPart = 'robe' | 'mantle' | 'sleeve';
const PARTS: Record<ClothPart, { y: number; height: number }> = { robe: ROBE, mantle: MANTLE, sleeve: SLEEVE };

/** Coordonnées de texture d'un point du tissu : `u` fait le tour, `v` descend du col à l'ourlet. */
export function clothUv(actor: ActorId, part: ClothPart, u: number, v: number): [number, number] {
  const index = TILES.indexOf(actor);
  const { y, height } = PARTS[part];
  const x = (index % 2) * TILE + 2 + u * (TILE - 4);
  const top = Math.floor(index / 2) * TILE + y + v * height;
  return [x / (2 * TILE), 1 - top / (2 * TILE)];
}

interface Look {
  base: string;
  dark: string;
  /** Fil de la broderie, puis fil usé. */
  thread: string;
  worn: string;
  hem: number;
  emblem(ctx: Ctx, size: number): void;
}

const path = (ctx: Ctx, draw: () => void, style: string, width = 0) => {
  ctx.beginPath();
  draw();
  if (width > 0) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.stroke();
  } else {
    ctx.fillStyle = style;
    ctx.fill();
  }
};

/** Flamme de cierge, pointe en haut, de hauteur `s`. */
const flame = (ctx: Ctx, x: number, y: number, s: number) => {
  ctx.moveTo(x, y - s * 0.6);
  ctx.bezierCurveTo(x + s * 0.1, y - s * 0.25, x + s * 0.3, y - s * 0.05, x + s * 0.22, y + s * 0.2);
  ctx.bezierCurveTo(x + s * 0.16, y + s * 0.42, x - s * 0.16, y + s * 0.42, x - s * 0.22, y + s * 0.2);
  ctx.bezierCurveTo(x - s * 0.3, y - s * 0.05, x - s * 0.06, y - s * 0.2, x, y - s * 0.6);
};
const drop = (ctx: Ctx, x: number, y: number, s: number) => {
  ctx.moveTo(x, y - s * 0.5);
  ctx.bezierCurveTo(x + s * 0.06, y - s * 0.1, x + s * 0.2, y + s * 0.1, x + s * 0.2, y + s * 0.28);
  ctx.arc(x, y + s * 0.28, s * 0.2, 0, Math.PI);
  ctx.bezierCurveTo(x - s * 0.2, y + s * 0.1, x - s * 0.06, y - s * 0.1, x, y - s * 0.5);
};

const LOOKS: Record<ActorId, Look> = {
  duelist: {
    base: '#611b22', dark: '#350d13', thread: '#c9935a', worn: '#7d5236', hem: 0.13,
    // Une lame dressée dans une flamme.
    emblem(ctx, s) {
      path(ctx, () => flame(ctx, 0, 0, s), this.thread, s * 0.035);
      path(ctx, () => { ctx.moveTo(0, -s * 0.42); ctx.lineTo(s * 0.035, s * 0.16); ctx.lineTo(-s * 0.035, s * 0.16); }, this.thread);
      path(ctx, () => { ctx.moveTo(-s * 0.13, s * 0.17); ctx.lineTo(s * 0.13, s * 0.17); ctx.moveTo(0, s * 0.17); ctx.lineTo(0, s * 0.31); }, this.thread, s * 0.035);
    },
  },
  colossus: {
    base: '#5b4d40', dark: '#33291f', thread: '#c2ae8b', worn: '#7b6b55', hem: 0.14,
    // Une cloche fêlée.
    emblem(ctx, s) {
      path(ctx, () => {
        ctx.moveTo(-s * 0.34, s * 0.28);
        ctx.bezierCurveTo(-s * 0.2, s * 0.12, -s * 0.24, -s * 0.36, 0, -s * 0.38);
        ctx.bezierCurveTo(s * 0.24, -s * 0.36, s * 0.2, s * 0.12, s * 0.34, s * 0.28);
        ctx.closePath();
      }, this.thread, s * 0.045);
      path(ctx, () => { ctx.arc(0, s * 0.36, s * 0.06, 0, 7); }, this.thread);
      path(ctx, () => { ctx.moveTo(s * 0.02, -s * 0.36); ctx.lineTo(-s * 0.05, -s * 0.1); ctx.lineTo(s * 0.05, s * 0.02); ctx.lineTo(-s * 0.02, s * 0.27); }, this.thread, s * 0.028);
    },
  },
  mage: {
    base: '#6c6872', dark: '#2f2b36', thread: '#d8d2e2', worn: '#807a8c', hem: 0.11,
    // Un œil clos et trois larmes.
    emblem(ctx, s) {
      path(ctx, () => { ctx.moveTo(-s * 0.4, -s * 0.12); ctx.quadraticCurveTo(0, s * 0.2, s * 0.4, -s * 0.12); }, this.thread, s * 0.045);
      for (const x of [-0.26, -0.13, 0, 0.13, 0.26]) {
        const y = s * (0.045 - 1.0 * x * x);
        path(ctx, () => { ctx.moveTo(x * s, y); ctx.lineTo(x * s * 1.16, y + s * 0.11); }, this.thread, s * 0.024);
      }
      for (const [x, y, k] of [[0, 0.34, 0.24], [-0.17, 0.27, 0.16], [0.17, 0.27, 0.16]] as const) path(ctx, () => drop(ctx, x * s, y * s, k * s), this.thread);
    },
  },
  boss: {
    base: '#403134', dark: '#1d1416', thread: '#b39763', worn: '#6b5638', hem: 0.12,
    // Une couronne de cierges.
    emblem(ctx, s) {
      path(ctx, () => { ctx.arc(0, s * 0.1, s * 0.27, 0, 7); }, this.thread, s * 0.035);
      for (let i = -4; i <= 4; i++) {
        const a = i * 0.36;
        ctx.save();
        ctx.translate(Math.sin(a) * s * 0.27, s * 0.1 - Math.cos(a) * s * 0.27);
        ctx.rotate(a);
        path(ctx, () => { ctx.moveTo(0, 0); ctx.lineTo(0, -s * 0.1); }, this.thread, s * 0.03);
        path(ctx, () => flame(ctx, 0, -s * 0.18, s * 0.12), this.thread);
        ctx.restore();
      }
    },
  },
};

/** Motif ton sur ton : des cierges dans des mandorles, en quinconce. */
function damask(ctx: Ctx, look: Look, top: number, height: number, cell: number): void {
  const columns = TILE / cell;
  ctx.globalAlpha = 0.2;
  for (let row = 0; row * cell * 0.75 < height + cell; row++) {
    for (let col = 0; col <= columns; col++) {
      const x = (col + (row % 2) / 2) * cell;
      const y = top + row * cell * 0.75;
      path(ctx, () => {
        ctx.moveTo(x, y - cell * 0.42);
        ctx.quadraticCurveTo(x + cell * 0.44, y, x, y + cell * 0.42);
        ctx.quadraticCurveTo(x - cell * 0.44, y, x, y - cell * 0.42);
      }, look.worn, cell * 0.035);
      path(ctx, () => flame(ctx, x, y, cell * 0.4), look.worn);
    }
  }
  ctx.globalAlpha = 1;
}

/** Galon brodé : deux filets, et une frise de flammes et de larmes. */
function braid(ctx: Ctx, look: Look, y: number, height: number, cell: number): void {
  ctx.fillStyle = look.dark;
  ctx.fillRect(0, y, TILE, height);
  for (const [at, width] of [[0.08, 5], [0.2, 2], [0.86, 5]] as const) {
    ctx.fillStyle = look.thread;
    ctx.fillRect(0, y + height * at, TILE, width);
  }
  const count = Math.round(TILE / cell);
  for (let i = 0; i <= count; i++) {
    const x = (i * TILE) / count;
    path(ctx, () => flame(ctx, x, y + height * 0.54, height * 0.46), look.thread);
    path(ctx, () => drop(ctx, x + TILE / count / 2, y + height * 0.5, height * 0.3), look.worn);
    path(ctx, () => { ctx.arc(x + TILE / count / 2, y + height * 0.52, height * 0.24, Math.PI * 1.1, Math.PI * 1.9); }, look.worn, 2);
  }
}

function paintTile(ctx: Ctx, id: ActorId): void {
  const look = LOOKS[id];
  const rng = createRng(TILES.indexOf(id) * 31 + 7);
  ctx.fillStyle = look.base;
  ctx.fillRect(0, 0, TILE, TILE);

  for (const { y, height } of [ROBE, MANTLE, SLEEVE]) {
    const shade = ctx.createLinearGradient(0, y, 0, y + height);
    shade.addColorStop(0, look.dark);
    shade.addColorStop(0.35, look.base);
    shade.addColorStop(1, look.dark);
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = shade;
    ctx.fillRect(0, y - 4, TILE, height + 8);
    ctx.globalAlpha = 1;
  }
  damask(ctx, look, ROBE.y, ROBE.height, 128);
  damask(ctx, look, MANTLE.y, MANTLE.height, 102.4);
  damask(ctx, look, SLEEVE.y, SLEEVE.height, 85.33);

  // Usure : traînées verticales, plus nombreuses vers le bas.
  for (let i = 0; i < 260; i++) {
    const x = rng.next() * TILE;
    const y = ROBE.y + Math.sqrt(rng.next()) * ROBE.height;
    ctx.globalAlpha = 0.05 + rng.next() * 0.1;
    ctx.fillStyle = rng.next() < 0.6 ? look.dark : look.worn;
    ctx.fillRect(x, y, 1 + rng.next() * 5, 20 + rng.next() * 110);
  }
  ctx.globalAlpha = 1;

  const hem = ROBE.height * look.hem;
  braid(ctx, look, ROBE.y + ROBE.height - hem, hem, 73);
  braid(ctx, look, MANTLE.y + MANTLE.height - MANTLE.height * 0.17, MANTLE.height * 0.17, 60);
  braid(ctx, look, SLEEVE.y + SLEEVE.height - SLEEVE.height * 0.26, SLEEVE.height * 0.26, 73);

  // Ouverture du devant, sur la couture (x = 0) : un galon de chaque côté.
  const edge = id === 'boss' ? 74 : 26;
  for (const { y, height } of [ROBE, MANTLE]) {
    for (const x of [0, TILE - edge]) {
      ctx.fillStyle = look.dark;
      ctx.fillRect(x, y - 4, edge, height + 8);
      ctx.fillStyle = look.thread;
      ctx.fillRect(x === 0 ? edge - 6 : x + 2, y - 4, 4, height + 8);
      if (id !== 'boss') continue;
      // Étole du Veilleur : une prière de flammes et de larmes, de haut en bas.
      for (let k = 0; k * 58 < height; k++) {
        const cx = x === 0 ? 38 : TILE - 38;
        path(ctx, () => (k % 2 ? drop(ctx, cx, y + 34 + k * 58, 36) : flame(ctx, cx, y + 34 + k * 58, 44)), look.thread);
      }
    }
  }

  // Emblème au dos de la pèlerine : c'est ce qu'on voit de son équipe.
  ctx.save();
  ctx.translate(TILE / 2, MANTLE.y + MANTLE.height * 0.47);
  ctx.scale(0.86, 1);
  look.emblem(ctx, 150);
  ctx.restore();

  if (id === 'boss') {
    // Cire coulée sur les épaules et la pèlerine.
    for (let i = 0; i < 46; i++) {
      const x = rng.next() * TILE;
      const length = 14 + rng.next() * 90;
      ctx.globalAlpha = 0.75;
      path(ctx, () => { ctx.moveTo(x, MANTLE.y - 4); ctx.lineTo(x, MANTLE.y + length); }, '#a08a68', 4 + rng.next() * 7);
      ctx.lineCap = 'round';
    }
    ctx.globalAlpha = 1;
  }
}

/** Dessine les tissus des quatre personnages en une seule image. */
export function paintCloth(scene: Scene, scale: number): Texture {
  const size = 2 * TILE * scale;
  const texture = new DynamicTexture('cloth', { width: size, height: size }, scene, true);
  const ctx = texture.getContext() as unknown as Ctx;
  ctx.scale(scale, scale);
  TILES.forEach((id, i) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect((i % 2) * TILE, Math.floor(i / 2) * TILE, TILE, TILE);
    ctx.clip();
    ctx.translate((i % 2) * TILE, Math.floor(i / 2) * TILE);
    paintTile(ctx, id);
    ctx.restore();
  });
  texture.update(true);
  texture.anisotropicFilteringLevel = 4;
  return texture;
}

/** Relief du tissage, en carte de normales qui se répète. */
export function weaveTexture(scene: Scene): Texture {
  const size = 128;
  const threads = 16;
  const height = (x: number, y: number) => {
    const u = ((x + size) % size) / size * threads, v = ((y + size) % size) / size * threads;
    const over = (Math.floor(u) + Math.floor(v)) % 2 === 0;
    const bump = over ? Math.sin((u % 1) * Math.PI) : Math.sin((v % 1) * Math.PI);
    return bump * 0.8 + 0.25 * Math.sin((u / threads) * Math.PI * 2 * 3 + Math.sin((v / threads) * Math.PI * 2 * 2));
  };
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (height(x - 1, y) - height(x + 1, y)) * 0.55;
      const dy = (height(x, y - 1) - height(x, y + 1)) * 0.55;
      const length = Math.hypot(dx, dy, 1);
      data.set([(dx / length + 1) * 127.5, (dy / length + 1) * 127.5, (1 / length + 1) * 127.5, 255], (y * size + x) * 4);
    }
  }
  const texture = RawTexture.CreateRGBATexture(data, size, size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE;
  texture.gammaSpace = false;
  texture.anisotropicFilteringLevel = 4;
  return texture;
}
