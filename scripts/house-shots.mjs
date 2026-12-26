#!/usr/bin/env node
// Photographie la maison du prologue à chaque moment, et la mesure.
//   node scripts/house-shots.mjs [dossier] [noms séparés par des virgules]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { createServer } from 'vite';
import { SHOTS } from './house-shots.list.mjs';

const [out = '/tmp/maison', only = ''] = process.argv.slice(2), port = Number(process.env.PORT ?? 5522), size = { width: Number(process.env.WIDTH ?? 1120), height: Number(process.env.HEIGHT ?? 630) };
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port, strictPort: true, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: size });
  page.on('pageerror', e => console.error('ERREUR', e.message));
  page.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) console.error(m.type(), m.text().slice(0, 1200)); });
  await page.goto(`http://localhost:${port}/src/dev/house.html?shoot`);
  await page.waitForSelector('body[data-ready=yes]', { timeout: 280_000 });
  console.log(`chargement ${Math.round(await page.evaluate(() => window.trial.loadMs))} ms`);
  const shoot = shot => page.evaluate(async shot => {
    const { set, render, engine } = window.trial;
    set(shot);
    render();
    render();
    return engine.getRenderingCanvas().toDataURL('image/png');
  }, shot);
  const png = data => Buffer.from(data.split(',')[1], 'base64');
  const wanted = only.split(',').filter(Boolean);
  for (const [name, shot] of Object.entries(SHOTS)) {
    if (wanted.length && !wanted.some(w => name.startsWith(w))) continue;
    await sharp(png(await shoot(shot))).jpeg({ quality: 88 }).toFile(join(out, `${name}.jpg`));
    console.log(name);
  }
} finally {
  await browser.close();
  await server.close();
}
