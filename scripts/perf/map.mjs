#!/usr/bin/env node
// Mesure l'essai de map : dessins, triangles, calcul et mémoire sur le parcours complet, puis une longue partie.
//   npx vite build -c vite.map.config.ts --mode test ; servir dist-map ; node scripts/perf/map.mjs http://localhost:5301 [minutes]
import { chromium } from '@playwright/test';
const [base = 'http://localhost:5301', minutes = '30'] = process.argv.slice(2);
const LIMITS = { draws: 110, triangles: 200_000, jsMedian: 6, jsP95: 9, garbageKB: 150, growthMB: 3, objects: 0, shaders: 0 };
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => console.log('ERREUR', e.message));
await page.goto(`${base}/map.html?carte`); await page.waitForSelector('body[data-ready=yes]', { timeout: 150_000 });
await page.click('#go'); // entrer comme un joueur : le son compte aussi
const result = await page.evaluate(async minutes => {
  const m = window.map, gl = m.engine._gl, tally = { draws: 0, tris: 0, shaders: 0 };
  m.engine.stopRenderLoop(); m.begin(); m.peace(); // sans combat : ils sont mesurés dans encounters.mjs
  // On compte les ordres donnés à la carte graphique, sans les exécuter : ici, il n'y en a pas de vraie.
  for (const [name, count, copies] of [['drawElements', 1], ['drawArrays', 2], ['drawElementsInstanced', 1, 4], ['drawArraysInstanced', 2, 3]]) gl[name] = (...a) => { tally.draws++; tally.tris += a[count] / 3 * (copies ? a[copies] : 1); };
  for (const name of ['clear', 'blitFramebuffer', 'clearBufferfv', 'clearBufferfi', 'generateMipmap', 'invalidateFramebuffer']) gl[name] = () => {};
  const compile = gl.compileShader.bind(gl); gl.compileShader = s => { tally.shaders++; compile(s); };
  // Tous les lieux, un tour complet : l'ouest par le port et les halles, l'est par le canal, puis la montée.
  const way = [[0, 16], [-4, 6], [-4, -13.5], [0, -15], [0, -30], [-6, -40], [0, -35.5], [0, -15], [-4, -13.5], [-4, 4], [-20, 8], [-33, 7], [-37, 24], [-33, 7], [-33, -8], [-33, -20.2], [-40, -20.2], [-40, -24.4], [-33, -25], [-33, -34.5], [-41.5, -36.8], [-48, -36.8], [-54.8, -37.8], [-66, -44], [-54.8, -50.2], [-54.8, -37.8], [-48, -36.8], [-41.5, -36], [-41.5, -52.5], [-26, -52], [-24.5, -44], [-12, -44], [0, -35.5], [12, -44], [24, -44], [34, -44], [40, -37], [39, -29], [38, -24.2], [21.5, -24.2], [21.5, -7.8], [36, -7.8], [39, -20], [39, -32], [36, -44], [47, -44], [53, -44], [60, -43.6], [67, -46], [60, -43.6], [53, -44], [47, -44], [34, -44], [24, -44], [12, -44], [4, -56], [0, -64], [0, -86]];
  const js = [], draws = [], tris = [], places = {}; let step = 0, k = 0;
  const frame = record => {
    const [x, z] = way[step % way.length]; if (Math.hypot(m.pos.x - x, m.pos.z - z) < 1.4 || k++ > 900) { step++; k = 0; if (step % way.length === 0) { m.pos.x = 0; m.pos.z = 44; } }
    const yaw = Math.atan2(m.pos.x - x, m.pos.z - z); m.view.spin(Math.atan2(Math.sin(m.view.yaw - yaw), Math.cos(m.view.yaw - yaw)) * 0.12, 0);
    tally.draws = tally.tris = 0; const t = performance.now(); m.engine.beginFrame(); m.update(1 / 60); m.scene.render(); m.engine.endFrame(); const ms = performance.now() - t;
    if (!record) return; js.push(ms); draws.push(tally.draws); tris.push(tally.tris); const name = document.getElementById('place').textContent; const p = places[name] ??= { draws: 0, tris: 0 }; p.draws = Math.max(p.draws, tally.draws); p.tris = Math.max(p.tris, Math.round(tally.tris));
  };
  m.keys.add('u'); m.keys.add('run');
  const rest = () => new Promise(r => setTimeout(r, 0)), heap = () => { gc(); gc(); return performance.memory.usedJSHeapSize; };
  const first = way.length; while (step < first) { for (let i = 0; i < 60; i++) frame(false); await rest(); }
  const warm = tally.shaders; js.length = 0;
  while (step < first * 2) { for (let i = 0; i < 60; i++) frame(true); await rest(); }
  gc(); const g0 = performance.memory.usedJSHeapSize; for (let i = 0; i < 120; i++) frame(false); const garbage = (performance.memory.usedJSHeapSize - g0) / 120 / 1024;
  const census = () => ({ maillages: m.scene.meshes.length, matières: m.scene.materials.length, textures: m.scene.textures.length, nœuds: m.scene.transformNodes.length, page: document.querySelectorAll('*').length });
  const before = census(), h0 = heap(), samples = [], total = minutes * 3600, early = [], late = [];
  for (let i = 0; i < total; i++) { const t = performance.now(); frame(false); const ms = performance.now() - t; if (i < 3000) early.push(ms); if (i > total - 3000) late.push(ms); if (i % 300 === 0) await rest(); if (i % Math.floor(total / 6) === 0) samples.push(+(heap() / 1048576).toFixed(1)); }
  const h1 = heap(), after = census(), mid = a => [...a].sort((x, y) => x - y)[a.length >> 1];
  js.sort((a, b) => a - b);
  return { draws: Math.max(...draws), triangles: Math.round(Math.max(...tris)), jsMedian: mid(js), jsP95: js[Math.floor(js.length * 0.95)], garbageKB: Math.max(0, garbage), growthMB: (h1 - h0) / 1048576, objects: Object.keys(before).reduce((s, key) => s + Math.max(0, after[key] - before[key]), 0), shaders: tally.shaders - warm, places, samples, early: mid(early), late: mid(late), laps: Math.floor(step / first) };
}, Number(minutes));
let failed = false;
for (const [name, limit] of Object.entries(LIMITS)) { const v = result[name], ok = v <= limit; failed ||= !ok; console.log(name.padEnd(12), String(+v.toFixed(2)).padStart(10), String(limit).padStart(10), ok ? ' ok' : ' TROP'); }
console.log('par lieu', JSON.stringify(result.places)); console.log(`longue partie de ${minutes} min (${result.laps} tours) : mémoire`, result.samples.join(' → '), 'Mo ; une image', result.early.toFixed(2), 'ms au début,', result.late.toFixed(2), 'ms à la fin');
await browser.close(); process.exit(failed ? 1 : 0);
