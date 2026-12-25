// Dessine des planches de gestes : une bande par vue, un instant par case. C'est l'outil pour juger.
// Usage : node scripts/gestes/planche.mjs <dossier> '<{"nom": {"who": "boss", "clip": "Taillade", "times": [0, 0.3]}}>'
//         node scripts/gestes/planche.mjs cost      mesure le calcul par image de chaque corps
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const [out, views, port = '5530'] = process.argv.slice(2);
const server = await createServer({ configFile: false, cacheDir: `/tmp/vite-gestes-${port}`, server: { port: Number(port), hmr: false, watch: null }, logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', error => console.error('erreur :', error.message));
  page.on('console', message => message.type() === 'error' && console.error('console :', message.text().slice(0, 300)));
  await page.goto(`http://localhost:${server.config.server.port}/src/dev/gestes.html`);
  await page.waitForFunction(() => globalThis.gestes, null, { timeout: 180_000 });
  if (out === 'cost') {
    for (const [who, clips] of Object.entries(JSON.parse(views))) {
      const runs = [];
      for (let i = 0; i < 12; i++) runs.push(await page.evaluate(([w, c]) => globalThis.gestes.cost(w, c), [who, clips]));
      console.log(who, `${Math.min(...runs).toFixed(1)} µs par image au mieux, ${runs.sort((a, b) => a - b)[6].toFixed(1)} en médiane`);
    }
  } else {
    mkdirSync(out, { recursive: true });
    for (const [name, view] of Object.entries(JSON.parse(views))) {
      const url = await page.evaluate(v => globalThis.gestes.sheet(v), view);
      writeFileSync(join(out, `${name}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
      console.log(join(out, `${name}.jpg`));
    }
  }
} finally {
  await browser.close();
  await server.close();
}
