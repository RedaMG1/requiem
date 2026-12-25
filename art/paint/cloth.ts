import { createRng } from '../../src/core/rng';
import { ATLAS, clothRegion, sharedRegion, type Dressed, type Region } from '../../src/scene/atlas';
import { blur, clamp, fractal, noise, ridge, step, type Noise } from './noise';
import { createPicture, type Picture } from './picture';

type Ctx = CanvasRenderingContext2D;

/** Un fil, une teinture ou une pièce : sa couleur, son épaisseur et sa façon de briller, entre 0 et 1. */
interface Paint {
  color: string;
  lift?: number;
  metal?: number;
  rough?: number;
}

/** Deux feuilles peintes par les mêmes gestes : la couleur, et le relief avec sa matière. */
class Sheet {
  constructor(readonly color: Ctx, readonly matter: Ctx) {}

  private static matter({ lift = 0, metal = 0, rough = 0.85 }: Paint): string {
    return `rgb(${Math.round(lift * 255)} ${Math.round(metal * 255)} ${Math.round(rough * 255)})`;
  }
  /** Trace la même forme sur les deux feuilles. Sans `width`, elle est remplie. */
  draw(shape: (ctx: Ctx) => void, paint: Paint, width = 0): void {
    for (const [ctx, style] of [[this.color, paint.color], [this.matter, Sheet.matter(paint)]] as const) {
      ctx.beginPath();
      shape(ctx);
      if (width > 0) {
        Object.assign(ctx, { strokeStyle: style, lineWidth: width, lineJoin: 'round' });
        ctx.stroke();
      } else {
        ctx.fillStyle = style;
        ctx.fill();
      }
    }
  }
  box(x: number, y: number, width: number, height: number, paint: Paint): void {
    this.draw(ctx => ctx.rect(x, y, width, height), paint);
  }
  within(action: (ctx: Ctx) => void, work: () => void): void {
    for (const ctx of [this.color, this.matter]) {
      ctx.save();
      action(ctx);
    }
    work();
    for (const ctx of [this.color, this.matter]) ctx.restore();
  }
}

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

interface Look {
  /** Étoffe, puis ses creux et ses galons. */
  base: string;
  dark: string;
  /** Fil de métal, neuf puis terni. */
  thread: Paint;
  worn: Paint;
  /** Motif tissé dans l'étoffe : même teinte, mais il accroche la lumière. */
  brocade: Paint;
  hem: number;
  /** Largeur du galon de devant, en points. */
  edge: number;
  emblem(sheet: Sheet, size: number, look: Look): void;
}

const LOOKS: Record<Dressed, Look> = {
  colossus: {
    base: '#614b38', dark: '#271e17', hem: 0.12, edge: 26,
    thread: { color: '#d3b27e', lift: 0.75, metal: 0.4, rough: 0.46 }, worn: { color: '#75614a', lift: 0.55, metal: 0.3, rough: 0.62 },
    brocade: { color: '#69523e', lift: 0.26, rough: 0.78 },
    // Une cloche fêlée.
    emblem(sheet, s, { thread }) {
      sheet.draw(ctx => {
        ctx.moveTo(-s * 0.34, s * 0.28);
        ctx.bezierCurveTo(-s * 0.2, s * 0.12, -s * 0.24, -s * 0.36, 0, -s * 0.38);
        ctx.bezierCurveTo(s * 0.24, -s * 0.36, s * 0.2, s * 0.12, s * 0.34, s * 0.28);
        ctx.closePath();
      }, thread, s * 0.045);
      sheet.draw(ctx => ctx.arc(0, s * 0.36, s * 0.06, 0, 7), thread);
      sheet.draw(ctx => { ctx.moveTo(s * 0.02, -s * 0.36); ctx.lineTo(-s * 0.05, -s * 0.1); ctx.lineTo(s * 0.05, s * 0.02); ctx.lineTo(-s * 0.02, s * 0.27); }, thread, s * 0.028);
    },
  },
  mage: {
    base: '#67616f', dark: '#201d26', hem: 0.1, edge: 24,
    thread: { color: '#d2cadb', lift: 0.75, metal: 0.4, rough: 0.42 }, worn: { color: '#6e6877', lift: 0.55, metal: 0.3, rough: 0.58 },
    brocade: { color: '#716a7a', lift: 0.27, rough: 0.68 },
    // Un œil clos et trois larmes.
    emblem(sheet, s, { thread }) {
      sheet.draw(ctx => { ctx.moveTo(-s * 0.4, -s * 0.12); ctx.quadraticCurveTo(0, s * 0.2, s * 0.4, -s * 0.12); }, thread, s * 0.045);
      for (const x of [-0.26, -0.13, 0, 0.13, 0.26]) {
        const y = s * (0.045 - x * x);
        sheet.draw(ctx => { ctx.moveTo(x * s, y); ctx.lineTo(x * s * 1.16, y + s * 0.11); }, thread, s * 0.024);
      }
      for (const [x, y, k] of [[0, 0.34, 0.24], [-0.17, 0.27, 0.16], [0.17, 0.27, 0.16]] as const) sheet.draw(ctx => drop(ctx, x * s, y * s, k * s), thread);
    },
  },
  boss: {
    base: '#432f33', dark: '#160e10', hem: 0.11, edge: 74,
    thread: { color: '#c79f60', lift: 0.75, metal: 0.42, rough: 0.42 }, worn: { color: '#5e4a2f', lift: 0.55, metal: 0.35, rough: 0.6 },
    brocade: { color: '#4d363b', lift: 0.27, rough: 0.68 },
    // Une couronne de cierges.
    emblem(sheet, s, { thread }) {
      sheet.draw(ctx => ctx.arc(0, s * 0.1, s * 0.27, 0, 7), thread, s * 0.035);
      for (let i = -4; i <= 4; i++) {
        const a = i * 0.36;
        sheet.within(ctx => { ctx.translate(Math.sin(a) * s * 0.27, s * 0.1 - Math.cos(a) * s * 0.27); ctx.rotate(a); }, () => {
          sheet.draw(ctx => { ctx.moveTo(0, 0); ctx.lineTo(0, -s * 0.1); }, thread, s * 0.03);
          sheet.draw(ctx => flame(ctx, 0, -s * 0.18, s * 0.12), thread);
        });
      }
    },
  },
};

/** Brocart : des cierges entre deux palmes, en quinconce, tissés dans l'étoffe. */
function brocade(sheet: Sheet, look: Look, { x: left, y: top, width, height }: Region, cell: number): void {
  for (let row = 0; row * cell * 0.75 < height + cell; row++) {
    for (let col = 0; col <= width / cell; col++) {
      const x = left + (col + (row % 2) / 2) * cell;
      const y = top + row * cell * 0.75;
      sheet.draw(ctx => flame(ctx, x, y, cell * 0.4), look.brocade);
      for (const side of [-1, 1]) {
        sheet.draw(ctx => { ctx.moveTo(x, y + cell * 0.3); ctx.quadraticCurveTo(x + side * cell * 0.34, y + cell * 0.12, x + side * cell * 0.2, y - cell * 0.22); }, look.brocade, cell * 0.03);
        sheet.draw(ctx => drop(ctx, x + side * cell * 0.25, y + cell * 0.3, cell * 0.13), look.brocade);
      }
    }
  }
}

/** Galon brodé, cousu sur l'étoffe : deux cordons, et une frise de flammes et de larmes. */
function braid(sheet: Sheet, look: Look, { x: left, y: top, width }: Region, from: number, height: number, cell: number): void {
  const y = top + from;
  sheet.box(left, y, width, height, { color: look.dark, lift: 0.42, rough: 0.88 });
  for (const [at, thickness] of [[0.05, 6], [0.19, 3], [0.88, 7]] as const) sheet.box(left, y + height * at, width, thickness, { ...look.thread, lift: 1 });
  const count = Math.round(width / cell);
  for (let i = 0; i <= count; i++) {
    const x = left + (i * width) / count;
    const between = x + width / count / 2;
    sheet.draw(ctx => flame(ctx, x, y + height * 0.55, height * 0.44), look.thread);
    sheet.draw(ctx => drop(ctx, between, y + height * 0.52, height * 0.28), look.worn);
    sheet.draw(ctx => ctx.arc(between, y + height * 0.54, height * 0.23, Math.PI * 1.1, Math.PI * 1.9), look.worn, 2.5);
  }
}

const inside = (sheet: Sheet, { x, y, width, height }: Region, work: () => void) =>
  sheet.within(ctx => { ctx.beginPath(); ctx.rect(x, y - 4, width, height + 8); ctx.clip(); }, work);

/** Où passe la ceinture du Colosse, en part de la hauteur de la robe. */
export const BELT = { from: 0.4, to: 0.462 };

function dress(sheet: Sheet, id: Dressed): void {
  const look = LOOKS[id];
  const [robe, mantle, sleeve, lining] = (['robe', 'mantle', 'sleeve', 'lining'] as const).map(part => clothRegion(id, part)) as [Region, Region, Region, Region];
  sheet.box(robe.x, robe.y - 4, robe.width, 1024, { color: look.base, lift: 0.2, rough: 0.9 });
  sheet.box(lining.x, lining.y - 6, lining.width, lining.height + 10, { color: look.dark, lift: 0.2, rough: 0.95 });

  inside(sheet, robe, () => {
    brocade(sheet, look, robe, 128);
    const hem = robe.height * look.hem;
    braid(sheet, look, robe, robe.height - hem, hem, 73);
  });
  inside(sheet, mantle, () => {
    brocade(sheet, look, mantle, 102.4);
    braid(sheet, look, mantle, mantle.height * 0.83, mantle.height * 0.17, 60);
  });
  inside(sheet, sleeve, () => {
    if (id !== 'colossus') brocade(sheet, look, sleeve, 85.33);
    braid(sheet, look, sleeve, sleeve.height * 0.74, sleeve.height * 0.26, 73);
  });

  // Ouverture du devant, sur la couture de la zone : un galon de chaque côté.
  for (const region of [robe, mantle]) {
    const { x, y, width, height } = region;
    inside(sheet, region, () => {
      for (const left of [x, x + width - look.edge]) {
        sheet.box(left, y - 4, look.edge, height + 8, { color: look.dark, lift: 0.42, rough: 0.88 });
        sheet.box(left === x ? x + look.edge - 7 : left + 2, y - 4, 5, height + 8, { ...look.thread, lift: 1 });
        if (id !== 'boss') continue;
        // Étole du Veilleur : une prière de flammes et de larmes, de haut en bas.
        for (let k = 0; k * 58 < height; k++) {
          const cx = left === x ? x + 36 : left + 38;
          sheet.draw(ctx => (k % 2 ? drop(ctx, cx, y + 34 + k * 58, 36) : flame(ctx, cx, y + 34 + k * 58, 44)), look.thread);
        }
      }
    });
  }

  if (id === 'colossus') {
    // Large ceinture de cuir, ses rivets et sa boucle.
    const top = robe.y + robe.height * BELT.from, tall = robe.height * (BELT.to - BELT.from);
    sheet.box(robe.x, top, robe.width, tall, { color: '#2a1a10', lift: 0.95, rough: 0.55 });
    for (const y of [top + 3, top + tall - 5]) sheet.box(robe.x, y, robe.width, 2, { color: '#120a06', lift: 0.7, rough: 0.6 });
    for (let i = 0; i < 32; i++) sheet.draw(ctx => ctx.arc(robe.x + (i + 0.5) * 32, top + tall / 2, 4.5, 0, 7), { color: '#8a6f4a', lift: 1, metal: 0.9, rough: 0.4 });
    const iron: Paint = { color: '#8d8478', lift: 1, metal: 0.95, rough: 0.38 };
    for (const side of [0, 1]) sheet.draw(ctx => ctx.rect(robe.x + side * robe.width - 30, top - 5, 60, tall + 10), iron, 8);
  }

  // Emblème au dos de la pèlerine : c'est ce qu'on voit de son équipe.
  sheet.within(ctx => { ctx.translate(mantle.x + mantle.width / 2, mantle.y + mantle.height * 0.46); ctx.scale(0.86, 1); }, () => look.emblem(sheet, 146, look));

  if (id !== 'boss') return;
  // Cire coulée sur les épaules et la pèlerine.
  const rng = createRng(100);
  inside(sheet, mantle, () => {
    for (let i = 0; i < 54; i++) {
      const x = mantle.x + rng.next() * mantle.width;
      const length = 10 + rng.next() ** 2 * 110;
      const width = 4 + rng.next() * 8;
      const wax: Paint = { color: '#a98f68', lift: 1, rough: 0.36 };
      sheet.draw(ctx => { ctx.moveTo(x, mantle.y - 6); ctx.lineTo(x + (rng.next() - 0.5) * 3, mantle.y + length); }, wax, width);
      sheet.draw(ctx => ctx.arc(x, mantle.y + length, width * 0.72, 0, 7), wax);
    }
  });
}

function shared(sheet: Sheet): void {
  const mail = sharedRegion('mail'), hood = sharedRegion('hood'), felt = sharedRegion('felt');
  // Cotte de mailles : chaque anneau passe sur ceux du rang du dessous.
  sheet.box(mail.x, mail.y - 4, mail.width, mail.height + 8, { color: '#090807', lift: 0, rough: 0.9 });
  const step = 16, rows = Math.ceil(mail.height / 9);
  inside(sheet, mail, () => {
    for (let row = rows; row >= 0; row--) {
      for (let col = -1; col <= mail.width / step; col++) {
        const x = mail.x + (col + (row % 2) / 2) * step + step / 2, y = mail.y + row * 9;
        sheet.draw(ctx => ctx.ellipse(x, y, 7.4, 6.6, 0, 0, 7), { color: '#4b4640', lift: 0.35, metal: 0.95, rough: 0.5 }, 3.6);
        sheet.draw(ctx => ctx.ellipse(x, y, 7.4, 6.6, 0, 0.35, Math.PI - 0.35), { color: '#8b847a', lift: 0.85, metal: 0.95, rough: 0.36 }, 3);
      }
    }
  });
  const boss = LOOKS.boss;
  sheet.box(hood.x, hood.y - 4, hood.width, hood.height + 8, { color: boss.base, lift: 0.2, rough: 0.9 });
  inside(sheet, hood, () => {
    brocade(sheet, boss, hood, 113.8);
    // Le bord qui encadre le visage : un galon de chaque côté de la zone.
    for (const x of [hood.x, hood.x + hood.width - 44]) {
      sheet.box(x, hood.y - 4, 44, hood.height + 8, { color: boss.dark, lift: 0.45, rough: 0.88 });
      for (const at of [3, 34]) sheet.box(x + at, hood.y - 4, 6, hood.height + 8, { ...boss.thread, lift: 1 });
      for (let y = 14; y < hood.height; y += 30) sheet.draw(ctx => drop(ctx, x + 22, hood.y + y, 22), boss.thread);
    }
  });
  sheet.box(felt.x, felt.y - 4, felt.width, felt.height + 8, { color: '#443b43', lift: 0.2, rough: 0.96 });
}

const dyed = (css: string): [number, number, number] => [1, 3, 5].map(i => parseInt(css.slice(i, i + 2), 16) / 255) as [number, number, number];

interface Wear {
  region: Region;
  /** Plis de l'étoffe, en points de hauteur. `u` et `v` vont de 0 à 1 dans la zone. */
  folds(u: number, v: number): number;
  /** Saleté du bas, de 0 à 1. */
  dirt: number;
  /** Grain des broderies : 0 pour le métal des mailles, qui n'a pas de fil. */
  stitch: number;
}

function wears(): Wear[] {
  const list: Wear[] = [];
  (['colossus', 'mage', 'boss'] as const).forEach((id, i) => {
    const seed = 40 + i * 10;
    const heavy = { colossus: 0.8, mage: 1.05, boss: 1.15 }[id];
    const warp = noise(seed, 9, 4), long = fractal(seed + 1, 20, 2, 2), fine = fractal(seed + 2, 34, 5, 2), crumple = fractal(seed + 3, 9, 7, 2), across = fractal(seed + 4, 4, 9, 2);
    const hang: Noise = (u, v) => long(u + (warp(u, v) - 0.5) * 0.05, v * 0.6);
    list.push(
      {
        // La robe : de longs plis qui s'ouvrent vers le bas, et un froissé à la taille.
        region: clothRegion(id, 'robe'), dirt: 1, stitch: 1,
        folds: (u, v) => heavy * (hang(u, v) * 46 * step(0.12, 0.85, v) + fine(u, v) * 13 + ridge(crumple(u, v), 2) * 12 * (1 - step(0.45, 0.8, v))),
      },
      {
        region: clothRegion(id, 'mantle'), dirt: 0.15, stitch: 1,
        folds: (u, v) => heavy * (hang(u, v * 0.5) * 30 * step(0, 0.7, v) + fine(u, v * 0.45) * 9 + ridge(crumple(u, v * 0.4), 2) * 6),
      },
      {
        // Les manches : des plis en travers, là où le coude se ferme.
        region: clothRegion(id, 'sleeve'), dirt: 0.1, stitch: 1,
        folds: (u, v) => heavy * (ridge(across(u, v * 0.6), 1.6) * 11 + fine(u, v * 0.3) * 4),
      },
      { region: clothRegion(id, 'lining'), dirt: 0.2, stitch: 0, folds: () => 0 },
    );
  });
  const pull = fractal(91, 12, 3, 2), small = fractal(92, 26, 8, 2), felt = fractal(93, 60, 22, 3), worn = fractal(94, 8, 4, 3);
  list.push(
    { region: sharedRegion('mail'), dirt: 0.2, stitch: 0, folds: () => 0 },
    { region: sharedRegion('hood'), dirt: 0.1, stitch: 1, folds: (u, v) => pull(u, v) * 46 + small(u, v) * 12 },
    { region: sharedRegion('felt'), dirt: 0, stitch: 0, folds: (u, v) => felt(u, v) * 6 + worn(u, v) * 24 },
  );
  return list;
}

/** Peint les costumes, puis les vieillit : plis, usure des arêtes, poussière du sol. */
export function paintCloth(): Picture {
  const [color, matter] = [0, 1].map(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = ATLAS;
    return canvas.getContext('2d', { willReadFrequently: true })!;
  }) as [Ctx, Ctx];
  const sheet = new Sheet(color, matter);
  for (const id of ['colossus', 'mage', 'boss'] as const) {
    const { x, y } = clothRegion(id, 'robe');
    sheet.within(ctx => { ctx.beginPath(); ctx.rect(x, y - 4, 1024, 1024); ctx.clip(); }, () => dress(sheet, id));
  }
  shared(sheet);

  const picture = createPicture(ATLAS, ATLAS);
  const dyes = color.getImageData(0, 0, ATLAS, ATLAS).data, matters = matter.getImageData(0, 0, ATLAS, ATLAS).data;
  const blotch = fractal(7, 12, 12, 4), speck = fractal(8, 160, 160, 2), dust = fractal(9, 30, 30, 4);
  const mud = dyed('#5b5046');
  const list = wears();
  for (const { region, folds, stitch } of list) {
    for (let y = region.y - 4; y < region.y + region.height + 4; y++) {
      for (let x = region.x; x < region.x + region.width; x++) {
        const i = y * ATLAS + x;
        const u = (x - region.x) / region.width, v = clamp((y - region.y) / region.height);
        const metal = matters[i * 4 + 1]! / 255;
        // Broderie au point de satin : des fils serrés, en biais.
        const thread = stitch * Math.min(1, metal * 2) * (Math.sin((x * 0.8 + y * 1.15) * 1.05) * 0.5 + 0.5);
        picture.lift[i] = (matters[i * 4]! / 255) * 5.5 + folds(u, v) + thread * 1.1;
        picture.metal[i] = metal;
        picture.rough[i] = matters[i * 4 + 2]! / 255 + (speck(x / ATLAS, y / ATLAS) - 0.5) * 0.16 + thread * 0.08;
        picture.red[i] = dyes[i * 4]! / 255;
        picture.green[i] = dyes[i * 4 + 1]! / 255;
        picture.blue[i] = dyes[i * 4 + 2]! / 255;
      }
    }
  }
  const wide = blur(picture.lift, ATLAS, ATLAS, 13), near = blur(picture.lift, ATLAS, ATLAS, 4);
  for (const { region, dirt } of list) {
    for (let y = region.y - 4; y < region.y + region.height + 4; y++) {
      for (let x = region.x; x < region.x + region.width; x++) {
        const i = y * ATLAS + x;
        const v = clamp((y - region.y) / region.height);
        const hollow = clamp(-(picture.lift[i]! - wide[i]!) / 10), crest = clamp((picture.lift[i]! - near[i]!) / 4);
        const fade = 0.8 + 0.4 * blotch(x / ATLAS, y / ATLAS);
        // Les creux gardent la nuit, les arêtes blanchissent à force de frotter.
        const light = fade * (1 - hollow * 0.6) * (1 + crest * 0.3) * (0.94 + 0.12 * speck(x / ATLAS, y / ATLAS));
        const soil = dirt * step(0.5, 1, v * 0.9 + dust(x / ATLAS, y / ATLAS) * 0.34) * 0.42;
        [picture.red, picture.green, picture.blue].forEach((layer, k) => {
          layer[i] = layer[i]! * light * (1 - soil) + mud[k]! * soil * fade * 0.8;
        });
        picture.open[i] = 1 - hollow * 0.75;
        picture.rough[i] = clamp(picture.rough[i]! + soil * 0.3 + hollow * 0.1, 0.2, 1);
        picture.metal[i] = picture.metal[i]! * (1 - soil);
      }
    }
  }
  return picture;
}
