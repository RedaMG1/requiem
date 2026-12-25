#!/usr/bin/env node
// Traverse toutes les zones à pied, du portillon aux portes de la cathédrale, et mesure chacune. Puis des allers-retours, pour la mémoire.
//   npx vite build -c vite.map.config.ts --mode test ; servir dist-map ; node scripts/perf/zones.mjs http://localhost:5301 [allers-retours] [pc|phone] [seul]
import { chromium } from '@playwright/test';
import { CHROME, watchGpu } from './gpu.mjs';
const [base = 'http://localhost:5301', trips = '50', device = 'pc', alone = ''] = process.argv.slice(2), phone = device === 'phone';
/** Limites au pire moment, ombres, reflets et personnages compris. */
const LIMITS = { dessins: 110, triangles: 200_000, 'calcul médian': 5.9, 'pire image': 12, 'jeté Ko': 150, programmes: 0, 'mémoire graphique': phone ? 110 : 180, 'mémoire gagnée Mo': 3, 'mémoire graphique gagnée': 0.5 };
const browser = await chromium.launch(CHROME);
const context = await browser.newContext(phone ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } });
const page = await context.newPage();
page.setDefaultTimeout(600_000);
page.on('pageerror', e => console.log('ERREUR', e.message));
await page.addInitScript(watchGpu);
// « seul » : sans l'atelier. Les modèles gardent le leur, sans options : c'est à ça qu'on les distingue.
if (alone) await page.addInitScript(() => { const Real = window.Worker; window.Worker = class extends Real { constructor(address, options) { if (options) throw new Error('interdit'); super(address); } }; });
await page.goto(`${base}/map.html?carte&tasse`);
await page.waitForFunction(() => { window.map?.engine.stopRenderLoop(); return document.body.dataset.ready === 'yes'; }, null, { polling: 200 });
const result = await page.evaluate(async trips => {
  const m = window.map, gl = m.engine._gl, tally = { draws: 0, tris: 0, shaders: 0 };
  m.engine.stopRenderLoop(); m.begin(); m.peace(); // sans combat : ils sont mesurés dans encounters.mjs
  // On compte les ordres donnés à la carte graphique, sans les exécuter : ici, il n'y en a pas de vraie.
  for (const [name, count, copies] of [['drawElements', 1], ['drawArrays', 2], ['drawElementsInstanced', 1, 4], ['drawArraysInstanced', 2, 3]]) gl[name] = (...a) => { tally.draws++; tally.tris += a[count] / 3 * (copies ? a[copies] : 1); };
  for (const name of ['clear', 'blitFramebuffer', 'clearBufferfv', 'clearBufferfi', 'generateMipmap', 'invalidateFramebuffer']) gl[name] = () => {};
  const compile = gl.compileShader.bind(gl); gl.compileShader = s => { tally.shaders++; compile(s); };
  // Un ordre qui ne fait que choisir un programme ou une image ne coûte rien : s'il dure, c'est qu'on attend la fausse carte graphique.
  // On compte ces attentes à part. Les envois de données, eux, restent dans le calcul.
  let waited = 0;
  const G = WebGL2RenderingContext.prototype;
  for (const name of Object.getOwnPropertyNames(G)) {
    if (!/^(bind|uniform|useProgram|activeTexture|enable|disable|depth|blend|cull|viewport|color|vertexAttrib|polygon|stencil|scissor|texParameter)/.test(name) || Object.hasOwn(gl, name) || typeof Object.getOwnPropertyDescriptor(G, name).value !== 'function') continue;
    const real = G[name]; gl[name] = (...a) => { const t = performance.now(), r = real.apply(gl, a), d = performance.now() - t; if (d > 0.4) waited += d; return r; };
  }
  const valley = (from, to) => { const out = [], s = Math.sign(to - from); for (let z = from; s * (to - z) > 0; z += s * 6) out.push([m.wayX(z), z]); return out; };
  const city = [[0, 44], [0, 16], [-4, 6], [-4, -13.5], [0, -15], [0, -30], [-6, -40], [-14, -44], [-24, -44], [-26, -52], [-41, -53], [-42.4, -46], [-42, -35.5], [-26, -35.5], [-24.5, -44], [-12, -44], [0, -35.5], [12, -44], [24, -44], [34, -44], [40, -37], [34, -44], [24, -44], [12, -44], [4, -56], [0, -64], [0, -86], [0, -92]];
  const way = [...valley(306, 270), [-21, 267], ...valley(262, 226), [-3, 226], [8, 230], [19, 229], [27, 224], [19, 229], [8, 230], [-3, 226], ...valley(216, 48), ...city];
  const rest = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }), pause = () => new Promise(r => setTimeout(r, 0)), heap = () => { gc(); gc(); return performance.memory.usedJSHeapSize / 1048576; };
  const zones = {}, stuck = [], slow = []; let step = 0, k = 0, n = 0, count = 0;
  m.keys.add('u'); m.keys.add('run');
  const frame = (record, into = slow) => {
    const [x, z] = way[step]; if (Math.hypot(m.pos.x - x, m.pos.z - z) < 1.5) { step++; k = 0; } else if (k++ > 700) { stuck.push([x, z, +m.pos.x.toFixed(1), +m.pos.z.toFixed(1)]); step++; k = 0; }
    const yaw = Math.atan2(m.pos.x - x, m.pos.z - z); m.view.spin(Math.atan2(Math.sin(m.view.yaw - yaw), Math.cos(m.view.yaw - yaw)) * 0.12, 0);
    tally.draws = tally.tris = 0; waited = 0; const was = m.world.here, t = performance.now(); m.engine.beginFrame(); m.update(1 / 60); const mid = performance.now(); m.scene.render(); m.engine.endFrame(); const ms = performance.now() - t - waited; count++;
    if (!record) return; const p = zones[m.world.here] ??= { js: [], draws: 0, tris: 0, spent: 0, gpu: 0, tours: 0 }; p.js.push(ms); p.draws = Math.max(p.draws, tally.draws); if (tally.tris > p.tris) { p.tris = Math.round(tally.tris); const sum = l => Math.round(l.reduce((q, y) => q + (y.getTotalIndices() / 3) * (y.hasThinInstances ? y.thinInstanceCount : 1), 0) / 1000), a = m.scene.getActiveMeshes(); p.where = `x ${Math.round(m.pos.x)}, z ${Math.round(m.pos.z)} (vue ${sum(a.data.slice(0, a.length))}, ombres ${sum(m.scene.getLightByName('moon').getShadowGenerator(m.camera).getShadowMap().renderList)}, reflet ${m.scene.customRenderTargets.length ? sum(m.world.lake.reflected) : 0})`; } p.spent = Math.max(p.spent, m.world.streamer.spent);
    into.push({ ms, update: mid - t, spent: m.world.streamer.spent, waited, here: was === m.world.here ? was : `${was} → ${m.world.here}`, z: Math.round(m.pos.z) }); if (into.length > 400) { into.sort((a, b) => b.ms - a.ms); into.length = 8; }
    if (count % 90 === 0) p.gpu = Math.max(p.gpu, gpu.now().total);
  };
  const reset = () => { step = 0; k = 0; m.pos.x = way[0][0]; m.pos.z = way[0][1]; };
  // Premier passage : rien n'a encore été vu. Aucun programme ne doit se préparer en marchant.
  const fresh = []; while (step < way.length) { frame(true, fresh); n++; await pause(); }
  const wasStuck = [...stuck]; for (const id of Object.keys(zones)) delete zones[id];
  reset(); m.keys.clear(); for (let i = 0; i < 400; i++) { m.engine.beginFrame(); m.update(1 / 60); m.engine.endFrame(); await pause(); } reset(); m.keys.add('u'); m.keys.add('run');
  const first = performance.now(); let frames = 0;
  // On souffle entre deux images, comme un écran : sinon la fausse carte graphique prend du retard, et ses attentes passent pour du calcul.
  while (step < way.length) { frame(true); frames++; await pause(); }
  const minutes = frames / 3600;
  // Ce que chaque image jette, en marchant dans la vallée.
  reset(); for (let i = 0; i < 500; i++) { frame(false); if (i % 4 === 0) await pause(); }
  gc(); const g0 = performance.memory.usedJSHeapSize; for (let i = 0; i < 120; i++) frame(false); const garbage = Math.max(0, (performance.memory.usedJSHeapSize - g0) / 120 / 1024);
  // Allers-retours entre des zones qui n'ont rien en commun : tout doit partir et revenir.
  const jump = async (x, z) => { m.pos.x = x; m.pos.z = z; for (let i = 0; i < 40; i++) { m.engine.beginFrame(); m.update(1 / 60); m.scene.render(); m.engine.endFrame(); await pause(); } const until = performance.now() + 6500; m.world.streamer.update(performance.now() + 7000, 100); while (performance.now() < until && [...m.world.zones.keys()].some(id => !m.world.streamer.wanted(m.world.here).includes(id))) { m.world.streamer.update(performance.now() + 7000, 4); await pause(); } };
  m.keys.clear(); const ends = [[16, 300], [0, -44]], samples = []; let before = null;
  for (let i = 0; i < trips + 3; i++) { for (const [x, z] of ends) await jump(x, z); if (i === 2) before = { js: heap(), gpu: gpu.now(), meshes: m.scene.meshes.length, geometries: m.scene.geometries.length }; if (i >= 2 && (i - 2) % Math.ceil(trips / 6) === 0) samples.push(+heap().toFixed(1)); }
  const after = { js: heap(), gpu: gpu.now(), meshes: m.scene.meshes.length, geometries: m.scene.geometries.length };
  const sorted = a => [...a].sort((x, y) => x - y);
  for (const l of [slow, fresh]) l.sort((a, b) => b.ms - a.ms); return { slow: slow.slice(0, 8), fresh: fresh.slice(0, 5), alone: m.world.forge.alone, stuck: wasStuck, minutes, shaders: tally.shaders, garbage, before, after, samples, gate: m.state.gate, zones: Object.fromEntries(Object.entries(zones).map(([id, p]) => { const js = sorted(p.js); return [id, { draws: p.draws, tris: p.tris, where: p.where, median: js[js.length >> 1], p99: js[Math.floor(js.length * 0.99)], worst: js.at(-1), second: js.at(-2), spent: p.spent, gpu: p.gpu, frames: js.length }]; })) };
}, Number(trips));
await browser.close();
const f = (v, d = 1) => (+v).toFixed(d).replace('.', ',');
console.log(`Atelier sur un autre fil : ${result.alone ? 'non' : 'oui'}. Grille ouverte : ${result.gate ? 'oui' : 'NON'}. Tour complet en courant : ${f(result.minutes)} min.`);
if (result.stuck.length) console.log('BLOQUÉ EN CHEMIN', JSON.stringify(result.stuck));
console.log('\n| Zone | Dessins | Triangles | Calcul médian | 99 % des images | Pire image | dont chargement | Mémoire graphique |\n| --- | --- | --- | --- | --- | --- | --- | --- |');
const worst = { dessins: 0, triangles: 0, 'calcul médian': 0, 'pire image': 0, 'mémoire graphique': 0 };
for (const [id, z] of Object.entries(result.zones)) {
  console.log(`| ${id} | ${z.draws} | ${Math.round(z.tris / 1000)} 000 | ${f(z.median)} ms | ${f(z.p99)} ms | ${f(z.worst)} ms | ${f(z.spent)} ms | ${Math.round(z.gpu)} Mo |`);
  worst.dessins = Math.max(worst.dessins, z.draws); worst.triangles = Math.max(worst.triangles, z.tris); worst['calcul médian'] = Math.max(worst['calcul médian'], z.median); worst['pire image'] = Math.max(worst['pire image'], z.worst); worst['mémoire graphique'] = Math.max(worst['mémoire graphique'], z.gpu);
}
Object.assign(worst, { 'jeté Ko': result.garbage, programmes: result.shaders, 'mémoire gagnée Mo': result.after.js - result.before.js, 'mémoire graphique gagnée': result.after.gpu.total - result.before.gpu.total });
console.log('\nPlus de triangles :', Object.entries(result.zones).map(([id, z]) => `${id} à ${z.where}`).join(' ; '));
const long = list => list.map(s => `${f(s.ms)} ms (${f(s.update)} de jeu, ${f(s.spent)} de chargement, ${f(s.waited)} d’attente en plus) ${s.here} z=${s.z}`).join(' ; ');
console.log('Images les plus longues, premier passage :', long(result.fresh));
console.log('Images les plus longues, ensuite :', long(result.slow));
console.log(`\n${trips} allers-retours vallée ↔ place : mémoire ${result.samples.join(' → ')} Mo ; carte graphique ${result.before.gpu.total} → ${result.after.gpu.total} Mo ; maillages ${result.before.meshes} → ${result.after.meshes} ; tampons ${result.before.gpu.tampons} → ${result.after.gpu.tampons}\n`);
let failed = result.stuck.length > 0 || !result.gate;
for (const [name, limit] of Object.entries(LIMITS)) { const v = worst[name], ok = v <= limit; failed ||= !ok; console.log(name.padEnd(26), f(v, 2).padStart(12), String(limit).padStart(9), ok ? ' ok' : ' TROP'); }
process.exit(failed ? 1 : 0);
