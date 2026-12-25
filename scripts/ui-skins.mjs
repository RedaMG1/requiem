#!/usr/bin/env node
// Les matières des menus : le mur, les planches et la poutre de la ville, éclairés une fois pour toutes par une lanterne en haut à gauche.
// À relancer si `public/textures/town-*` change : node scripts/ui-skins.mjs
import { mkdirSync, statSync } from 'node:fs';
import sharp from 'sharp';

const OUT = 'src/ui/skins';
/** D'où vient la lumière : la gauche, le haut, et vers nous. */
const LIGHT = [-0.42, 0.6, 0.68];
/** `box` : gauche, haut, largeur, hauteur dans l'image de la ville. `size` : largeur rendue. `tone` : on assombrit et on réchauffe. */
const SKINS = [
  { name: 'wall', from: 'town-wall', box: [0, 0, 1024, 1024], size: 720, relief: 1.7, tone: [0.92, 0.8, 0.66], quality: 58 },
  { name: 'oak', from: 'town-trim', box: [0, 128, 1024, 256], size: 768, relief: 1.6, tone: [0.4, 0.33, 0.27], quality: 60 },
  { name: 'beam', from: 'town-trim', box: [0, 5, 1024, 118], size: 768, relief: 1.8, tone: [0.46, 0.37, 0.3], quality: 62 },
];

/** Certaines images de relief sont deux fois plus petites que leur couleur : on ramène tout à la même taille. */
const raw = async (file, [left, top, width, height]) => sharp(await sharp(file).removeAlpha().resize(1024, 1024).png().toBuffer()).extract({ left, top, width, height }).raw().toBuffer();
mkdirSync(OUT, { recursive: true });
for (const { name, from, box, size, relief, tone, quality } of SKINS) {
  const [color, normal] = await Promise.all(['color', 'normal'].map(kind => raw(`public/textures/${from}-${kind}.webp`, box)));
  const lit = Buffer.alloc(color.length);
  for (let i = 0; i < color.length; i += 3) {
    const [x, y, z] = [0, 1, 2].map(k => normal[i + k] / 127.5 - 1);
    const long = Math.hypot(x * relief, y * relief, z) || 1;
    const light = 0.22 + 1.15 * Math.max(0, (x * relief * LIGHT[0] + y * relief * LIGHT[1] + z * LIGHT[2]) / long);
    for (let k = 0; k < 3; k++) lit[i + k] = Math.min(255, 255 * ((color[i + k] / 255) ** 2.2 * light * tone[k]) ** (1 / 2.2));
  }
  const [, , width, height] = box;
  await sharp(lit, { raw: { width, height, channels: 3 } }).resize(size, Math.round((size * height) / width)).webp({ quality }).toFile(`${OUT}/${name}.webp`);
  console.log(name, `${Math.round(statSync(`${OUT}/${name}.webp`).size / 1024)} Ko`);
}
