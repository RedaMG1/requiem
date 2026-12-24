#!/usr/bin/env node
// node scripts/perf/compare.mjs before.json after.json   -> table, budgets, exit code 1 when a budget fails.
import { readFileSync } from 'node:fs';
const [before, after] = process.argv.slice(2, 4).map(f => JSON.parse(readFileSync(f, 'utf8')));
const views = r => [r.laptop, r.phone].filter(Boolean);
const m = (r, moment, key, q = 'median') => r.laptop.moments[moment]?.[key]?.[q] ?? null;
const created = kind => r => Math.max(...views(r).map(v => v.hitches[`${kind}DuringFight`]));
const steps = r => r.laptop.adaptiveQuality ?? [];
const js = m(before, 'wholeFight', 'jsMs');
const jsTail = m(before, 'wholeFight', 'jsMs', 'p95');
const rows = [
  // label, read, limit
  ['draws per frame, worst', r => Math.max(...views(r).map(v => v.moments.wholeFight.draws.max)), 90],
  ['triangles per frame, median', r => m(r, 'wholeFight', 'triangles'), 150_000],
  ['materials in use, worst moment', r => Math.max(...Object.values(r.laptop.frameAnatomy).map(a => a.materialsInUse)), 45],
  ['GL calls per frame, worst moment', r => Math.max(...Object.values(r.laptop.frameAnatomy).map(a => a.glCalls)), 1000],
  ['post-process megapixels at 1280x720', r => Math.max(...Object.values(r.laptop.frameAnatomy).map(a => a.postProcessMegapixels)), 4.4],
  ['garbage per frame, KB', r => Math.round(m(r, 'wholeFight', 'garbageBytes') / 1024), 150],
  ['game JS per frame, ms median (same machine, back to back)', r => m(r, 'wholeFight', 'jsMs'), Number((js * 1.1).toFixed(2))],
  ['game JS per frame, ms p95', r => m(r, 'wholeFight', 'jsMs', 'p95'), Number((jsTail * 1.15).toFixed(2))],
  ['shaders created during the fight', created('programs'), 0],
  ['textures created during the fight', created('textures'), 0],
  ['script files fetched after loading', r => Math.max(...views(r).map(v => v.hitches.scriptFilesFetchedAfterReady.length)), 0],
  ['shaders compiled by one quality change', r => Math.max(0, ...steps(r).map(s => s.programs)), 0],
  ['React commits per second, busiest moment', r => Math.max(...Object.entries(r.laptop.moments).filter(([, v]) => v).map(([, v]) => v.commitsPerSecond)), 6],
  ['objects left after restarts', r => { const { afterFight1: a, afterLastFight: b } = r.laptop.leaksAfterRestarts; return Object.keys(a).reduce((n, k) => n + Math.max(0, b[k] - a[k]), 0); }, 0],
  ['page errors', r => views(r).reduce((n, v) => n + v.problems.length, 0), 0],
];
let failed = 0;
console.log(`${'metric'.padEnd(60)}${'before'.padStart(10)}${'after'.padStart(10)}${'limit'.padStart(10)}`);
for (const [label, read, limit] of rows) {
  const a = read(before); const b = read(after); const ok = b !== null && b <= limit;
  if (!ok) failed++;
  console.log(`${label.padEnd(60)}${String(a).padStart(10)}${String(b).padStart(10)}${String(limit).padStart(10)}  ${ok ? 'pass' : 'FAIL'}`);
}
for (const v of ['heroMenu', 'bossCombo', 'wave', 'enrage', 'lateFight']) if (!after.laptop.moments[v]) console.log(`warning: moment "${v}" never happened in the new fight`);
console.log(failed ? `${failed} budget(s) failed` : 'every budget passed');
process.exitCode = failed ? 1 : 0;
