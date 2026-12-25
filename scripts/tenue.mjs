// Photographie les bras, les mains et ce qu'elles tiennent, comme en jeu : la marche en ville avec la lanterne, et les gestes de combat.
// À regarder à chaque fois qu'un personnage, un geste ou un objet tenu change. Il faut toujours la vue de dos : c'est celle du joueur.
// Usage : node scripts/tenue.mjs <dossier> '<{"nom": {"who": "town", "speeds": [0, 4], "phases": [0, 0.5], "views": [0, 180], "shot": "left"}}>'
//         who : town, brother, duelist, boss ; shot : full, top, left, right ; en combat, `clip` et `times`
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const [out, views, port = '5540'] = process.argv.slice(2);
const server = await createServer({ configFile: false, cacheDir: `/tmp/vite-tenue-${port}`, server: { port: Number(port), hmr: false, watch: null }, logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', error => console.error('erreur :', error.message));
  page.on('console', message => message.type() === 'error' && console.error('console :', message.text().slice(0, 300)));
  await page.goto(`http://localhost:${server.config.server.port}/src/dev/tenue.html`);
  await page.waitForFunction(() => globalThis.tenue, null, { timeout: 180_000 });
  mkdirSync(out, { recursive: true });
  for (const [name, view] of Object.entries(JSON.parse(views))) {
    const url = await page.evaluate(v => globalThis.tenue.sheet(v), view);
    writeFileSync(join(out, `${name}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
    console.log(join(out, `${name}.jpg`));
  }
} finally {
  await browser.close();
  await server.close();
}
