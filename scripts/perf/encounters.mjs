#!/usr/bin/env node
// Mesure les combats nés sur la carte : dessins, triangles, calcul, puis la mémoire après beaucoup d'allers et retours.
//   npx vite build -c vite.map.config.ts --mode test ; servir dist-map ; node scripts/perf/encounters.mjs http://localhost:5301 [allers-retours]
import { chromium } from '@playwright/test';
const [base = 'http://localhost:5301', times = '60'] = process.argv.slice(2);
const LIMITS = { draws: 130, triangles: 220_000, jsMedian: 6, jsP95: 9, swapMs: 60, garbageKB: 200, growthMB: 3, objects: 0, shaders: 0 };
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => console.log('ERREUR', e.message));
await page.goto(`${base}/map.html?carte`); await page.waitForSelector('body[data-ready=yes]', { timeout: 150_000 });
await page.click('#go'); // entrer comme un joueur : le son compte aussi
const result = await page.evaluate(async times => {
  const m = window.map, R = window.requiem, gl = m.engine._gl, tally = { draws: 0, tris: 0, shaders: 0 };
  m.engine.stopRenderLoop(); m.begin(); m.peace();
  for (const [name, count, copies] of [['drawElements', 1], ['drawArrays', 2], ['drawElementsInstanced', 1, 4], ['drawArraysInstanced', 2, 3]]) gl[name] = (...a) => { tally.draws++; tally.tris += a[count] / 3 * (copies ? a[copies] : 1); };
  for (const name of ['clear', 'blitFramebuffer', 'clearBufferfv', 'clearBufferfi', 'generateMipmap', 'invalidateFramebuffer']) gl[name] = () => {};
  const names = [], compile = gl.compileShader.bind(gl); gl.compileShader = s => { tally.shaders++; names.push(`${m.mode} ${document.querySelector('.boss h2')?.textContent ?? ''} : ${gl.getShaderSource(s).match(/SHADER_NAME (\S+)/)?.[1]} ${(gl.getShaderSource(s).match(/#define [A-Z0-9_]+/g) ?? []).length} ${/VERTEXCOLOR\b/.test(gl.getShaderSource(s)) ? 'couleurs' : ''}`); compile(s); };
  let V = performance.now(); const real = performance.now.bind(performance); performance.now = () => V;
  const LAST = m.foes.length, PLACES = [...m.foes.map((_, i) => `veilleur ${i + 1}`), 'nef'];
  const js = [], places = {}, rest = () => new Promise(r => setTimeout(r, 0)), heap = () => { gc(); gc(); return performance.memory.usedJSHeapSize; };
  const frame = place => {
    V += 1000 / 60; tally.draws = tally.tris = 0; const t = real(); m.engine.beginFrame(); m.frame(V); m.engine.endFrame(); const ms = real() - t;
    if (place) { js.push(ms); const p = places[place] ??= { draws: 0, tris: 0 }; p.draws = Math.max(p.draws, tally.draws); p.tris = Math.max(p.tris, Math.round(tally.tris)); }
    return ms;
  };
  /** Un combat joué quelques secondes, puis quitté. `i` à LAST : le Veilleur. */
  const round = async (i, seconds, record) => {
    if (i < LAST) { const f = m.foes[i]; m.pos.x = f.x; m.pos.z = f.z + 2.5; if (i % 2) m.caught(f); else m.strike(f); } else { m.pos.set(0, 9, -94); m.pushDoors(); }
    let n = 0; while (m.mode !== 'fight' && n++ < 2000) { frame(); if (n % 3 === 0) await rest(); }
    const swap = frame(record && PLACES[i]);
    for (let k = 0; k < seconds * 60; k++) { const c = R.session().combat; if (c.state.status === 'hero' && k % 40 === 0) c.command(c.can({ type: 'ultimate' }) ? { type: 'ultimate' } : c.can({ type: 'skill' }) ? { type: 'skill' } : { type: 'attack' }); for (const h of Object.values(c.state.heroes)) h.hp = h.maxHp; frame(record && PLACES[i]); if (k % 60 === 0) await rest(); }
    m.fight.game.quit(); n = 0; while (m.mode !== 'map' && n++ < 4000) { frame(); await rest(); } for (let k = 0; k < 30; k++) frame(); await rest(); return swap;
  };
  for (let i = 0; i <= LAST; i++) await round(i, i > 2 && i < LAST ? 4 : 12, false); // échauffement : tout a été vu une fois
  const cold = tally.shaders; tally.shaders = 0; let swap = 0;
  for (let i = 0; i <= LAST; i++) swap = Math.max(swap, await round(i, 14, true));
  m.pos.x = m.foes[0].x; m.pos.z = m.foes[0].z + 2.5; m.strike(m.foes[0]); while (m.mode !== 'fight') { frame(); await rest(); } for (let i = 0; i < 60; i++) frame(); gc(); const g0 = performance.memory.usedJSHeapSize; for (let i = 0; i < 120; i++) frame(); const garbage = (performance.memory.usedJSHeapSize - g0) / 120 / 1024; m.fight.game.quit(); while (m.mode !== 'map') { frame(); await rest(); }
  const inside = m.fight.game.rig.scene, census = () => ({ maillages: m.scene.meshes.length + inside.meshes.length, matières: m.scene.materials.length + inside.materials.length, textures: m.scene.textures.length + inside.textures.length, page: document.querySelectorAll('*').length });
  const before = census(), h0 = heap(), samples = [];
  for (let k = 0; k < times; k++) { await round(k % (LAST + 1), 1.5, false); if (k % Math.ceil(times / 6) === 0) samples.push((heap() / 1048576).toFixed(1)); }
  const h1 = heap(), after = census(), sorted = js.sort((a, b) => a - b);
  return { draws: Math.max(...Object.values(places).map(p => p.draws)), triangles: Math.max(...Object.values(places).map(p => p.tris)), jsMedian: sorted[sorted.length >> 1], jsP95: sorted[Math.floor(sorted.length * 0.95)], swapMs: swap, garbageKB: Math.max(0, garbage), growthMB: (h1 - h0) / 1048576, objects: Object.keys(before).reduce((s, key) => s + Math.abs(after[key] - before[key]), 0), shaders: tally.shaders, names: names.slice(cold), first: names.slice(0, cold), cold, places, samples, before, after };
}, Number(times));
let failed = false;
for (const [name, limit] of Object.entries(LIMITS)) { const v = result[name], ok = v <= limit; failed ||= !ok; console.log(name.padEnd(12), String(+v.toFixed(2)).padStart(10), String(limit).padStart(10), ok ? ' ok' : ' TROP'); }
if (result.names.length) console.log('programmes préparés trop tard :', result.names.join(', '));
console.log('par lieu', JSON.stringify(result.places), '; programmes préparés au premier passage', result.cold, result.first.join(' | ')); console.log(`${times} allers-retours : mémoire`, result.samples.join(' → '), 'Mo', JSON.stringify([result.before, result.after]));
await browser.close(); process.exit(failed ? 1 : 0);
