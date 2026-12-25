#!/usr/bin/env node
// Mesure le prologue, scène par scène, tel qu'on le joue : dessins, triangles, calcul, mémoire, programmes graphiques. Puis le rejoue plusieurs fois, pour voir ce qui s'accumule.
//   npx vite build -c vite.map.config.ts --mode test ; servir dist-map ; node scripts/perf/prologue.mjs http://localhost:5301 [tours]
import { chromium } from '@playwright/test';
const [base = 'http://localhost:5301', laps = '3'] = process.argv.slice(2);
const LIMITS = { draws: 110, triangles: 200_000, jsMedian: 6, jsP95: 9, garbageKB: 150, shaders: 0, growthMB: 3, objects: 0 };
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => console.log('ERREUR', e.message));
await page.goto(`${base}/map.html?scene=day`);
await page.waitForSelector('body[data-ready=prologue]', { timeout: 300_000 });
await page.evaluate(() => {
  const P = window.prologue, gl = window.engine._gl, tally = (window.tally = { draws: 0, tris: 0, shaders: 0 });
  window.engine.stopRenderLoop();
  // On compte les ordres donnés à la carte graphique, sans les exécuter : ici, il n'y en a pas de vraie.
  for (const [name, count, copies] of [['drawElements', 1], ['drawArrays', 2], ['drawElementsInstanced', 1, 4], ['drawArraysInstanced', 2, 3]]) gl[name] = (...a) => { tally.draws++; tally.tris += (a[count] / 3) * (copies ? a[copies] : 1); };
  for (const name of ['clear', 'blitFramebuffer', 'clearBufferfv', 'clearBufferfi', 'generateMipmap', 'invalidateFramebuffer']) gl[name] = () => {};
  const compile = gl.compileShader.bind(gl);
  gl.compileShader = s => { tally.shaders++; compile(s); };
  window.at = performance.now();
  const rest = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
  /** Joue une scène entière à 60 images par seconde, en répondant à tout. `night` : la réponse de la nuit. */
  window.run = async (scene, night, record) => {
    const js = [], S = P.stage;
    let draws = 0, tris = 0, heapSum = 0, heapN = 0, worst = 0;
    S.answers.night = night;
    let over = false;
    void P.play(scene, scene).then(() => { over = true; });
    const shaders = tally.shaders;
    while (!over) {
      for (let i = 0; i < 30 && !over; i++) {
        const buttons = document.querySelectorAll('.choices:not([hidden]) button');
        if (buttons.length) ([...buttons].find(b => b.textContent.includes(night === 'mother' ? 'mère' : 'sœur')) ?? buttons[2]).click();
        if (/Frapper|Ramasser|Tenir/.test(document.querySelector('.prompt:not([hidden]) span')?.textContent ?? '')) S.nudge();
        tally.draws = tally.tris = 0;
        const h = performance.memory.usedJSHeapSize, t = performance.now();
        window.engine.beginFrame(); P.frame((window.at += 16.7)); window.engine.endFrame();
        const ms = performance.now() - t, grown = performance.memory.usedJSHeapSize - h;
        if (grown >= 0) { heapSum += grown; heapN++; }
        js.push(ms); worst = Math.max(worst, ms); draws = Math.max(draws, tally.draws); tris = Math.max(tris, tally.tris);
        await rest();
      }
    }
    js.sort((a, b) => a - b);
    return record && { images: js.length, draws, triangles: Math.round(tris), jsMedian: js[js.length >> 1], jsP95: js[Math.floor(js.length * 0.95)], worst, garbageKB: heapSum / heapN / 1024, shaders: tally.shaders - shaders };
  };
  window.census = () => { gc(); gc(); const s = P.scene; return { mémoire: performance.memory.usedJSHeapSize / 1048576, maillages: s.meshes.length, matières: s.materials.length, textures: s.textures.length, nœuds: s.transformNodes.length, page: document.querySelectorAll('*').length }; };
});
let failed = false;
const worst = Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0]));
const one = async (scene, night, record = true) => page.evaluate(([s, n, r]) => window.run(s, n, r), [scene, night, record]);
console.log('scène'.padEnd(16), ['dessins', 'triangles', 'calcul ms', '95 % ms', 'pire ms', 'jeté Ko', 'programmes'].map(s => s.padStart(11)).join(''));
const runs = [['day', 'sister'], ['evening', 'sister'], ['night', 'sister'], ['choice', 'mother'], ['choice', 'sister'], ['dawn', 'mother'], ['dawn', 'sister']];
for (const [scene, night] of runs) {
  const r = await one(scene, night);
  console.log(`${scene} ${night}`.padEnd(16), [r.draws, r.triangles, r.jsMedian.toFixed(2), r.jsP95.toFixed(2), r.worst.toFixed(1), r.garbageKB.toFixed(0), r.shaders].map(v => String(v).padStart(11)).join(''));
  for (const k of ['draws', 'triangles', 'jsMedian', 'jsP95', 'garbageKB', 'shaders']) worst[k] = Math.max(worst[k], r[k]);
}
const before = await page.evaluate(() => window.census());
const memory = [before.mémoire];
for (let i = 0; i < Number(laps); i++) {
  for (const [scene, night] of runs.slice(0, 6)) await one(scene, night, false);
  memory.push((await page.evaluate(() => window.census())).mémoire);
}
const after = await page.evaluate(() => window.census());
worst.growthMB = after.mémoire - before.mémoire;
worst.objects = Object.keys(before).filter(k => k !== 'mémoire').reduce((sum, k) => sum + Math.max(0, after[k] - before[k]), 0);
console.log('');
for (const [name, limit] of Object.entries(LIMITS)) { const ok = worst[name] <= limit; failed ||= !ok; console.log(name.padEnd(12), String(+worst[name].toFixed(2)).padStart(10), String(limit).padStart(10), ok ? ' ok' : ' TROP'); }
console.log(`mémoire après chaque tour : ${memory.map(m => m.toFixed(1)).join(' → ')} Mo`);
await browser.close();
process.exit(failed ? 1 : 0);
