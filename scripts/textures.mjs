// Peint les matières du jeu dans public/textures, à partir de art/paint.
// Usage : node scripts/textures.mjs [costumes|house|town]
// Sans précision, tout est repeint.
import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { createServer } from 'vite';

const OUT = 'public/textures';
const parts = process.argv[2] ? [process.argv[2]] : ['costumes', 'house', 'town'];
const server = await createServer({ server: { port: Number(process.env.PORT ?? 5188) }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage();
  page.on('pageerror', error => console.error(error.message));
  // Une page vide suffit : le jeu, lui, ne doit pas démarrer.
  await page.route('**/peinture', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto(`http://localhost:${process.env.PORT ?? 5188}/peinture`);
  const images = await page.evaluate(async parts => { const { paintAll } = await import('/art/paint/main.ts'); return Object.assign({}, ...parts.map(part => paintAll(part))); }, parts);
  mkdirSync(OUT, { recursive: true });
  const png = name => Buffer.from(images[name].split(',')[1], 'base64');
  /** Une pente mal compressée se voit tout de suite en lumière rasante : les reliefs gardent plus de qualité. */
  const quality = name => (/^(house|town)-/.test(name) ? { color: 70, normal: 74, surface: 62 } : { color: 86, normal: 90, surface: 90 })[name.split('-').at(-1)];
  const save = (name, input = sharp(png(name))) => input.webp({ quality: quality(name), smartSubsample: true, effort: 6 }).toFile(join(OUT, `${name}.webp`));
  for (const name of Object.keys(images)) if (!name.startsWith('weave')) await save(name);

  if (parts.includes('costumes')) await paintWeave();
  for (const name of [...Object.keys(images).filter(n => !n.startsWith('weave')), ...(parts.includes('costumes') ? ['weave'] : [])]) console.log(`${(statSync(join(OUT, `${name}.webp`)).size / 1024).toFixed(0).padStart(6)} Ko  ${name}`);

  // La trame tient en une image, dans l'ordre que Babylon attend pour un détail :
  // rouge = clarté, vert = pente verticale, bleu = rugosité, transparence = pente horizontale.
  async function paintWeave() {
    const [shade, slope] = await Promise.all(['weave-color', 'weave-normal'].map(name => sharp(png(name)).removeAlpha().raw().toBuffer({ resolveWithObject: true })));
    const { width, height } = shade.info;
    const detail = Buffer.alloc(width * height * 4);
    for (let i = 0; i < width * height; i++) detail.set([shade.data[i * 3], slope.data[i * 3 + 1], 128, slope.data[i * 3]], i * 4);
    await sharp(detail, { raw: { width, height, channels: 4 } }).webp({ lossless: true, exact: true }).toFile(join(OUT, 'weave.webp'));
  }
} finally {
  await browser.close();
  await server.close();
}
