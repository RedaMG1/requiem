// Photographie la page d'essai des humains. C'est l'outil pour juger.
// Usage : node scripts/humains/look.mjs <dossier> '<vues en JSON : {"nom": {"who": "sister", "shot": "face"}}>' [largeur hauteur]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const [out, views, width = '900', height = '900'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const server = await createServer({ configFile: false, cacheDir: '/tmp/vite-humains', server: { port: 5510 }, logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } });
  page.on('pageerror', error => console.error('erreur :', error.message));
  page.on('console', message => message.type() === 'error' && console.error('console :', message.text().slice(0, 300)));
  await page.goto(`http://localhost:${server.config.server.port}/src/dev/humans.html?bare`);
  await page.waitForFunction(() => globalThis.humans, null, { timeout: 120_000 });
  for (const [name, view] of Object.entries(JSON.parse(views))) {
    const cost = await page.evaluate(v => globalThis.humans.show(v), view);
    await page.screenshot({ path: join(out, `${name}.png`) });
    console.log(name, cost);
  }
} finally {
  await browser.close();
  await server.close();
}
