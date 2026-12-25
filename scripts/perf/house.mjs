#!/usr/bin/env node
// Mesure la maison du prologue : dessins, triangles, programmes, temps de `setMood`, mémoire jetée par `update`.
//   node scripts/perf/house.mjs
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { SHOTS, TEAR } from '../house-shots.list.mjs';

const port = Number(process.env.PORT ?? 5523), server = await createServer({ server: { port, strictPort: true, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.on('pageerror', e => console.error('ERREUR', e.message));
  await page.goto(`http://localhost:${port}/src/dev/house.html?shoot`);
  await page.waitForSelector('body[data-ready=yes]', { timeout: 280_000 });
  const result = await page.evaluate(({ shots, tear }) => {
    const { house, scene, engine, set, render } = window.trial, gl = engine._gl, tally = { draws: 0, tris: 0, shaders: 0 };
    for (const [name, count, copies] of [['drawElements', 1], ['drawArrays', 2], ['drawElementsInstanced', 1, 4], ['drawArraysInstanced', 2, 3]]) { const old = gl[name].bind(gl); gl[name] = (...a) => { tally.draws++; tally.tris += (a[count] / 3) * (copies ? a[copies] : 1); old(...a); }; }
    const compile = gl.compileShader.bind(gl); gl.compileShader = s => { tally.shaders++; compile(s); };
    const shot = s => set({ ...s, people: [] });
    // La première image compte aussi les silhouettes d'essai et la chaîne d'image : on les dessine une fois avant.
    const list = [...Object.entries(shots), ...tear.steps.map(t => [`tear ${t}`, { ...tear.shot, tear: t }])], places = {};
    const only = house.shadows.getShadowMap().renderList, kept = [...only];
    for (const [name, s] of list) {
      shot(s); render();
      const withShadows = tally.draws; tally.draws = tally.tris = 0; render();
      const all = tally.draws; only.length = 0; tally.draws = tally.tris = 0; render();
      const bare = { draws: tally.draws, tris: Math.round(tally.tris) }; only.push(...kept); void withShadows;
      // Sans décor du tout : le coût de la chaîne d'image, à retirer.
      for (const m of house.meshes) { m.savedMask = m.layerMask; m.layerMask = 0; }
      only.length = 0; tally.draws = tally.tris = 0; render(); const base = { draws: tally.draws, tris: tally.tris }; only.push(...kept);
      for (const m of house.meshes) m.layerMask = m.savedMask;
      places[name] = { dessins: bare.draws - base.draws, triangles: Math.round(bare.tris - base.tris), ombres: all - bare.draws };
      tally.draws = tally.tris = 0;
    }
    const moods = [], order = ['day', 'evening', 'night', 'dawn', 'night', 'day', 'dawn', 'evening', 'day'];
    for (let k = 0; k < 4; k++) for (const m of order) { const t = performance.now(); house.setMood(m); moods.push(performance.now() - t); render(); }
    const tears = []; house.setMood('night'); for (let i = 0; i <= 100; i++) { const t = performance.now(); house.tearRoof(i / 100); house.update(16, i * 16); tears.push(performance.now() - t); }
    house.setMood('evening'); house.setCandle(1); for (let i = 0; i < 2000; i++) house.update(16, i * 16);
    gc(); const h0 = performance.memory.usedJSHeapSize; for (let i = 0; i < 3000; i++) house.update(16, i * 16); const garbage = (performance.memory.usedJSHeapSize - h0) / 3000;
    const max = a => +Math.max(...a).toFixed(2), mid = a => +[...a].sort((x, y) => x - y)[a.length >> 1].toFixed(2);
    return { places, programmes: tally.shaders, setMood: { mediane: mid(moods), pire: max(moods) }, tearRoof: { mediane: mid(tears), pire: max(tears) }, octetsParUpdate: Math.round(garbage), matieres: new Set(house.meshes.map(m => m.material)).size, lumieres: scene.lights.length };
  }, { shots: SHOTS, tear: TEAR });
  console.table(result.places);
  delete result.places;
  console.log(result);
} finally {
  await browser.close();
  await server.close();
}
