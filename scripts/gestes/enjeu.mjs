// Photographie les gestes dans le vrai jeu, à des instants choisis, sans jouer les images entre deux.
// Usage : node scripts/gestes/enjeu.mjs <dossier> '<{"nom": {...}}>' [port]
//   combat   : {"page": "index.html?actor=boss&open=chain", "times": [ms de combat], "press": [["parry", ms]], "command": "attack"}
//   prologue : {"page": "map.html?scene=night", "times": [...]}. Les instants se comptent en temps du jeu depuis le début de la scène ; `act` : appuis pour avancer.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { createServer } from 'vite';

const [out, views, port = '5531'] = process.argv.slice(2);
const [W, H] = [Number(process.env.WIDTH ?? 640), Number(process.env.HEIGHT ?? 360)];
mkdirSync(out, { recursive: true });
const server = await createServer({ mode: 'test', cacheDir: `/tmp/vite-gestes-${port}`, server: { port: Number(port), hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  for (const [name, view] of Object.entries(JSON.parse(views))) {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    page.on('pageerror', error => console.error('erreur :', error.message));
    await page.goto(`http://localhost:${server.config.server.port}/${view.page}`);
    let shots;
    if (view.page.startsWith('map')) {
      await page.waitForFunction(() => document.body.dataset.ready === 'prologue', null, { timeout: 280_000 });
      await page.evaluate(() => { globalThis.engine.stopRenderLoop(); document.querySelector('#go')?.click(); });
      await page.waitForTimeout(300);
      shots = await page.evaluate(async ({ times, press = [], act = [], step = 16 }) => {
        const { prologue, engine } = globalThis;
        engine.stopRenderLoop();
        const { scene, stage } = prologue;
        const render = scene.render.bind(scene);
        scene.render = () => {};
        const canvas = engine.getRenderingCanvas();
        const all = [];
        let real = performance.now() + 100, told = 0;
        const presses = press.map(([kind, at]) => ({ kind, at })), nudges = act.map(at => ({ at }));
        const start = stage.clock.now;
        for (const time of times) {
          while (told < time) {
            real += step;
            for (const p of presses) if (!p.done && told >= p.at) { p.done = true; stage.duel.press(p.kind, stage.clock.now); }
            for (const p of nudges) if (!p.done && told >= p.at) { p.done = true; stage.nudge(); }
            prologue.frame(real);
            // Le temps de l'histoire : un ralenti ne le fausse pas.
            told = stage.clock.now - start;
            for (let i = 0; i < 6; i++) await Promise.resolve();
          }
          render();
          const copy = document.createElement('canvas');
          [copy.width, copy.height] = [canvas.width, canvas.height];
          copy.getContext('2d').drawImage(canvas, 0, 0);
          all.push([`${time} ${stage.duel.idle ? '' : 'duel'}`, copy.toDataURL('image/jpeg', 0.9)]);
        }
        return all;
      }, view);
    } else {
      await page.waitForSelector('main[data-status=ready]', { timeout: 280_000 });
      shots = await page.evaluate(async ({ times, press = [], command }) => {
        const { requiem } = globalThis;
        const { rig } = requiem;
        rig.engine.stopRenderLoop();
        const render = rig.render.bind(rig);
        rig.render = () => {};
        requiem.start();
        const canvas = rig.engine.getRenderingCanvas();
        const all = [];
        let real = performance.now() + 50;
        const presses = press.map(([kind, at]) => ({ kind, at }));
        const combat = () => requiem.session().combat;
        let ordered = false;
        for (const time of times) {
          for (let guard = 0; combat().now < time && guard < 20000; guard++) {
            real += 16;
            for (const p of presses) if (!p.done && combat().now >= p.at) { p.done = true; combat().press(p.kind, combat().now); }
            if (command && !ordered && combat().state.status === 'hero') ordered = combat().command({ type: command });
            requiem.frame(real);
          }
          render();
          const copy = document.createElement('canvas');
          [copy.width, copy.height] = [canvas.width, canvas.height];
          copy.getContext('2d').drawImage(canvas, 0, 0);
          all.push([`${Math.round(combat().now)} ${rig.actors.boss.clip}`, copy.toDataURL('image/jpeg', 0.9)]);
        }
        return all;
      }, view);
    }
    const columns = Math.min(4, shots.length);
    const tiles = await Promise.all(shots.map(async ([label, url], i) => ({
      input: await sharp(Buffer.from(url.split(',')[1], 'base64')).resize(W, H).composite([{ input: Buffer.from(`<svg width="${W}" height="24"><text x="8" y="17" font-size="15" font-family="sans-serif" fill="#fff" stroke="#000" stroke-width="0.4">${label}</text></svg>`), left: 0, top: 0 }]).jpeg().toBuffer(),
      left: (i % columns) * W, top: Math.floor(i / columns) * H,
    })));
    const file = join(out, `${name}.jpg`);
    await sharp({ create: { width: W * columns, height: H * Math.ceil(shots.length / columns), channels: 3, background: '#000' } }).composite(tiles).jpeg({ quality: 84 }).toFile(file);
    console.log(file);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
