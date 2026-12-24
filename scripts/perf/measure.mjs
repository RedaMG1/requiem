#!/usr/bin/env node
// Performance measure for Requiem. Prints ONE JSON object on stdout, progress on stderr.
//
//   node scripts/perf/measure.mjs http://localhost:5199 [--runs=3] [--no-coverage] [--query=k=v&k=v] > result.json
//
// The served build must be made with `vite build --mode test` (needs window.requiem).
// --query adds URL parameters, for instance a quality level in a later version.
//
// How it works
//  - The game is stepped by hand: requiem.frame(t), 16.6875 ms per step. Math.random is seeded, so two runs match.
//  - GL draw/clear/blit calls are counted but NOT executed: no GPU here, so pixels are never timed.
//    Shaders, textures and buffers ARE created for real, so every hitch shows up.
//  - The same fight is played `runs` times. Timings are per-frame medians across runs, then median/p95 per moment.
//  - Moments are recognised by event type and generic fields (impactsMs, targets), never by a closed list of names.
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const base = (args.find(a => !a.startsWith('--')) ?? 'http://localhost:5199').replace(/\/$/, '');
const flag = (name, fallback) => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const RUNS = Number(flag('runs', 3));
const EXTRA = flag('query', '');
const COVERAGE = !args.includes('--no-coverage');
const HARD_LIMIT_MS = 215_000;
const startedAt = Date.now();
const say = text => process.stderr.write(`[${((Date.now() - startedAt) / 1000).toFixed(1)}s] ${text}\n`);

/** Runs inside the page before any game code. */
function instrument() {
  const P = (window.__perf = {
    skip: true, phase: 'load', frame: -1, gameMs: 0, moment: 'load', lastEvent: '', eventAt: 0,
    created: [], commits: 0, census: null, passes: null,
    n: { draws: 0, shadowDraws: 0, tris: 0, switches: 0, fboBinds: 0, uploadBytes: 0, uploads: 0, texturesRefilled: 0, stalls: 0 },
    totals: { programs: 0, textures: 0, buffers: 0, framebuffers: 0 },
    programs: [], longTasks: [],
  });
  let seed = 1791;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // React commits, through the hook that React itself calls in production builds.
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, renderers: new Map(), checkDCE() {}, inject: () => 1,
    onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {},
    onCommitFiberRoot() { P.commits++; },
  };
  try {
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) P.longTasks.push({ ms: Math.round(e.duration), phase: P.phase, moment: P.moment, after: P.lastEvent });
    }).observe({ type: 'longtask', buffered: true });
  } catch {}

  const born = (kind, detail) => {
    if (kind in P.totals) P.totals[kind]++;
    if (P.phase === 'load' && document.querySelector('main')?.dataset.status === 'ready') P.phase = 'firstFrames';
    P.created.push({ kind, detail, phase: P.phase, moment: P.moment, frame: P.frame, gameMs: Math.round(P.gameMs), after: P.lastEvent, afterMs: Math.round(P.gameMs - P.eventAt), wall: performance.now() });
  };
  const gl = WebGL2RenderingContext.prototype;
  const wrap = (name, make) => { const orig = gl[name]; if (orig) gl[name] = make(orig); };
  const T = gl.TRIANGLES;
  let program = null;
  let fbo = null;
  let vw = 0;
  let vh = 0;
  const draw = (ctx, mode, count, instances) => {
    const { n } = P;
    const tris = mode === T ? (count / 3) * instances : Math.max(0, count - 2) * instances;
    n.draws++;
    n.tris += tris;
    const name = program?.__name ?? '?';
    if (program?.__shadow) n.shadowDraws++;
    if (P.passes) {
      let last = P.passes.at(-1);
      if (!last || last.fbo !== fbo || last.w !== vw || last.h !== vh) {
        P.passes.push((last = { fbo, w: vw, h: vh, samples: ctx.getParameter(ctx.SAMPLES) || 1, draws: 0, tris: 0, shaders: {} }));
      }
      last.draws++;
      last.tris += tris;
      last.shaders[name] = (last.shaders[name] ?? 0) + 1;
    }
  };
  wrap('drawElements', o => function (m, c, t, f) { draw(this, m, c, 1); if (!P.skip) o.call(this, m, c, t, f); });
  wrap('drawArrays', o => function (m, f, c) { draw(this, m, c, 1); if (!P.skip) o.call(this, m, f, c); });
  wrap('drawElementsInstanced', o => function (m, c, t, f, i) { draw(this, m, c, i); if (!P.skip) o.call(this, m, c, t, f, i); });
  wrap('drawArraysInstanced', o => function (m, f, c, i) { draw(this, m, c, i); if (!P.skip) o.call(this, m, f, c, i); });
  wrap('clear', o => function (m) { if (!P.skip) o.call(this, m); });
  wrap('blitFramebuffer', o => function (...a) { if (!P.skip) o.apply(this, a); });
  wrap('viewport', o => function (x, y, w, h) { vw = w; vh = h; o.call(this, x, y, w, h); });
  wrap('bindFramebuffer', o => function (t, f) { P.n.fboBinds++; if (t !== this.READ_FRAMEBUFFER) fbo = f; o.call(this, t, f); });
  wrap('useProgram', o => function (p) { P.n.switches++; program = p; o.call(this, p); });
  for (const name of ['getProgramParameter', 'getShaderParameter', 'readPixels', 'finish', 'getError', 'checkFramebufferStatus', 'getBufferSubData']) {
    wrap(name, o => function (...a) { P.n.stalls++; return o.apply(this, a); });
  }
  const bytes = d => (typeof d === 'number' ? d : (d?.byteLength ?? 0));
  wrap('bufferData', o => function (...a) {
    P.n.uploads++; P.n.uploadBytes += bytes(a[1]);
    const buffer = this.getParameter(a[0] === this.ELEMENT_ARRAY_BUFFER ? this.ELEMENT_ARRAY_BUFFER_BINDING : a[0] === this.UNIFORM_BUFFER ? this.UNIFORM_BUFFER_BINDING : this.ARRAY_BUFFER_BINDING);
    if (buffer && !buffer.__known) { buffer.__known = true; born('buffers', `${bytes(a[1])} bytes`); }
    return o.apply(this, a);
  });
  wrap('bufferSubData', o => function (t, off, d, so, len) {
    P.n.uploads++; P.n.uploadBytes += len ? len * (d.BYTES_PER_ELEMENT ?? 1) : bytes(d);
    if (len !== undefined) o.call(this, t, off, d, so, len); else if (so !== undefined) o.call(this, t, off, d, so); else o.call(this, t, off, d);
  });
  wrap('texSubImage2D', o => function (...a) { const d = a.at(-1); P.n.uploads++; P.n.uploadBytes += d?.byteLength ?? a[4] * a[5] * 4; return o.apply(this, a); });
  for (const name of ['texStorage2D', 'texStorage3D', 'texImage2D', 'texImage3D', 'compressedTexImage2D']) {
    wrap(name, o => function (...a) {
      const storage = name.startsWith('texStorage');
      const source = a.at(-1);
      const [w, h] = storage || a.length !== 6 ? [a[3], a[4]] : [source.width, source.height];
      const target = a[0] === this.TEXTURE_2D ? this.TEXTURE_BINDING_2D : a[0] === this.TEXTURE_3D ? this.TEXTURE_BINDING_3D : a[0] === this.TEXTURE_2D_ARRAY ? this.TEXTURE_BINDING_2D_ARRAY : this.TEXTURE_BINDING_CUBE_MAP;
      const texture = this.getParameter(target);
      const size = `${w}x${h}`;
      // Filling an existing texture again at the same size (bone matrices) is an upload, not a new object.
      if (texture && texture.__size !== size) { texture.__size = size; born('textures', size); }
      else if (!storage) P.n.texturesRefilled++;
      if (!storage) { P.n.uploads++; P.n.uploadBytes += source?.byteLength ?? w * h * 4; }
      return o.apply(this, a);
    });
  }
  wrap('createFramebuffer', o => function () { born('framebuffers', ''); return o.call(this); });
  wrap('renderbufferStorageMultisample', o => function (t, s, f, w, h) { born('renderbuffers', `${w}x${h} x${s}`); o.call(this, t, s, f, w, h); });
  const sources = new WeakMap();
  wrap('shaderSource', o => function (s, text) { sources.set(s, text); o.call(this, s, text); });
  wrap('attachShader', o => function (p, s) { (p.__sources ??= []).push(sources.get(s) ?? ''); o.call(this, p, s); });
  wrap('linkProgram', o => function (p) {
    const text = (p.__sources ?? []).join('\n');
    const name = kind => {
      const found = new RegExp(`#define SHADER_NAME ${kind}:(.*)`).exec(text)?.[1]?.trim() ?? '?';
      // Shaders written inside the game have no name: their uniforms identify them.
      return found === '[object Object]' ? `inline(${[...new Set([...text.matchAll(/uniform \w+ (\w+)/g)].map(m => m[1]))].filter(u => !/^(world|view|viewProjection|projection)$/.test(u)).join(' ')})` : found;
    };
    const defines = new Set([...text.matchAll(/^#define (?!SHADER_NAME)(\w+[^\n]*)/gm)].map(m => m[1].trim()));
    p.__name = name('fragment');
    p.__shadow = /shadow/i.test(p.__name);
    // Closest program already built from the same shader: tells which option forced a new variant.
    let diff = null;
    for (const other of P.programs) {
      if (other.name !== p.__name) continue;
      const d = [...defines].filter(x => !other.defines.has(x)).map(x => `+${x}`).concat([...other.defines].filter(x => !defines.has(x)).map(x => `-${x}`));
      if (!diff || d.length < diff.length) diff = d;
    }
    P.programs.push({ name: p.__name, defines });
    born('programs', `${name('vertex')}/${p.__name}${diff ? ` variant ${diff.slice(0, 6).join(' ')}` : ' first of its kind'}`);
    o.call(this, p);
  });
  /** Counts every GL call until the returned function is called. */
  P.startCensus = () => {
    const counts = {};
    const saved = [];
    for (const key of Object.getOwnPropertyNames(gl)) {
      const d = Object.getOwnPropertyDescriptor(gl, key);
      if (typeof d.value !== 'function' || key === 'constructor') continue;
      saved.push([key, d]);
      counts[key] = 0;
      Object.defineProperty(gl, key, { ...d, value(...a) { counts[key]++; return d.value.apply(this, a); } });
    }
    P.passes = [];
    return () => {
      for (const [key, d] of saved) Object.defineProperty(gl, key, d);
      const passes = P.passes.map(({ fbo: f, ...rest }) => ({ ...rest, screen: f === null }));
      P.passes = null;
      return { counts, passes };
    };
  };
}

/** Plays inside the page: title frames, then `runs` fights. Returns raw numbers per frame. */
async function play({ runs, titleFrames, deadline, stopAt }) {
  const P = window.__perf;
  const { requiem } = window;
  const { rig } = requiem;
  const { engine, scene } = rig;
  const STEP = 16.6875; // Exactly representable, so every run steps through the same times.
  engine.stopRenderLoop();
  engine.getDeltaTime = () => STEP;
  const channel = new MessageChannel();
  const breathe = () => new Promise(done => { channel.port1.onmessage = done; channel.port2.postMessage(0); });
  const wait = ms => new Promise(done => setTimeout(done, ms));
  const heap = () => performance.memory?.usedJSHeapSize ?? 0;

  let updateMs = 0;
  let renderMs = 0;
  const { update, render } = rig;
  rig.update = (dt, now) => { const s = performance.now(); update(dt, now); updateMs += performance.now() - s; };
  rig.render = () => { const s = performance.now(); render(); renderMs += performance.now() - s; };

  let t = Math.ceil(performance.now()) + 5000;
  const samples = {};
  const step = async (rows, moment) => {
    const { n } = P;
    P.frame++;
    P.moment = moment;
    for (const key in n) n[key] = 0;
    updateMs = renderMs = 0;
    const commits = P.commits;
    const births = P.created.length;
    const census = rows && rows.wantCensus?.(moment) ? P.startCensus() : null;
    const h0 = heap();
    const s = performance.now();
    engine.beginFrame();
    requiem.frame((t += STEP));
    engine.endFrame();
    const mid = performance.now();
    await null; // React flushes its synchronous work in a microtask queued before this one.
    await null;
    const end = performance.now();
    const h1 = heap();
    if (census) {
      const active = scene.getActiveMeshes();
      const meshes = Array.from({ length: active.length }, (_, i) => active.data[i]);
      samples[moment] = {
        ...census(), activeMeshes: active.length, materialsInUse: new Set(meshes.map(m => m.material).filter(Boolean)).size,
        frame: P.frame, gameMs: Math.round(P.gameMs),
      };
    } else if (rows) {
      rows.push([moment, end - s, updateMs, renderMs, mid - s - updateMs - renderMs, end - mid, h1 - h0, n.draws, n.shadowDraws, n.tris, n.switches, n.fboBinds, n.uploadBytes, n.uploads, n.texturesRefilled, n.stalls, P.commits - commits, P.lastEvent, P.created.length - births]);
    }
    if (P.created.length > births) await wait(40); // Lets asynchronous shader compilation finish.
    else await breathe();
  };

  const canvas = { width: engine.getRenderWidth(), height: engine.getRenderHeight(), dpr: devicePixelRatio, hardwareScaling: engine.getHardwareScalingLevel() };
  // Everything Babylon does lazily on the very first frames is logged apart from the steady title.
  P.phase = 'firstFrames';
  for (let i = 0; i < 30; i++) await step(null, 'firstFrames');
  P.phase = 'title';
  const wanted = new Set();
  const list = () => Object.assign([], { wantCensus: m => !wanted.has(m) && (seen[m] = (seen[m] ?? 0) + 1) === 12 && wanted.add(m) });
  const seen = {};
  const titleRows = list();
  for (let i = 0; i < titleFrames; i++) await step(titleRows, 'title');

  const count = () => ({ meshes: scene.meshes.length, materials: scene.materials.length, textures: scene.textures.length, transformNodes: scene.transformNodes.length, particleSystems: scene.particleSystems.length, animatables: scene.animatables?.length ?? null, ...P.totals });
  const fights = [];
  const clockNow = () => performance.timeOrigin + performance.now();
  let lastRunMs = 0;
  for (let run = 0; run < runs; run++) {
    const runStart = clockNow();
    if (run > 0 && runStart + lastRunMs > deadline) break; // A longer game must still fit in the time limit.
    P.phase = `fight${run + 1}`;
    P.lastEvent = 'start';
    P.gameMs = P.eventAt = 0;
    P.frame = -1;
    const before = count();
    const s = performance.now();
    requiem.start();
    const startMs = performance.now() - s;
    const { combat } = requiem.session();
    let window_ = 'heroAction';
    let late = false;
    const events = {};
    combat.on(e => {
      const what = e.attack ?? e.command?.type ?? e.result?.outcome ?? e.kind ?? '';
      const key = what && typeof what === 'string' ? `${e.type}:${what}` : e.type;
      events[key] = (events[key] ?? 0) + 1;
      P.lastEvent = key;
      P.eventAt = P.gameMs = combat.now;
      if (e.type === 'turn') { late ||= window_ === 'enrage'; window_ = 'between'; }
      if (e.type === 'heroAction') window_ = 'heroAction';
      if (e.type === 'enrage') window_ = 'enrage';
      if (e.type === 'bossAttack') {
        const hits = e.impactsMs?.length ?? 1;
        window_ = /wave|onde/i.test(e.attack ?? '') ? 'wave' : hits >= 2 ? 'bossCombo' : 'bossOther';
      }
    });
    t = Math.ceil(performance.now()) + 5000; // First step is clamped by the game clock: every run starts the same way.
    const rows = list();
    const done = () => combat.state.status === 'victory' || combat.state.status === 'defeat';
    let guard = 0;
    while (!done() && guard++ < 40_000 && clockNow() < stopAt) {
      P.gameMs = combat.now;
      const now = combat.state.status === 'hero' ? 'heroMenu' : window_;
      await step(rows, late ? `late/${now}` : now);
    }
    for (let i = 0; i < 200; i++) await step(rows, 'end');
    fights.push({ rows: [...rows], startMs, events, outcome: done() ? combat.state.status : 'stopped by time limit', gameMs: Math.round(combat.now), before, after: count() });
    lastRunMs = clockNow() - runStart;
  }
  // What the automatic quality does on a slow machine: 30 s at 40 images per second, then 30 s at 60.
  // Every new texture or shader here is a freeze in the middle of a fight, on the machines that can least afford it.
  const adaptive = [];
  if (clockNow() < deadline + 10_000) {
    P.phase = 'adaptive'; // Not part of the fight figures.
    P.lastEvent = 'start';
    requiem.start();
    t = Math.ceil(performance.now()) + 5000;
    const speeds = [[25, 1200], [STEP, 1800]];
    for (const [ms, frames] of speeds) {
      for (let i = 0; i < frames; i++) {
        const level = engine.getHardwareScalingLevel();
        const births = P.created.length;
        const s = performance.now();
        engine.beginFrame();
        requiem.frame((t += ms));
        engine.endFrame();
        const jsMs = performance.now() - s;
        const now = engine.getHardwareScalingLevel();
        const born = P.created.slice(births);
        const kinds = k => born.filter(c => c.kind === k).length;
        if (now !== level || kinds('programs') + kinds('textures') + kinds('renderbuffers') > 0) {
          adaptive.push({ simulatedFps: Math.round(1000 / ms), second: Math.round((i * ms) / 100) / 10, scaling: now, programs: kinds('programs'), textures: kinds('textures'), renderbuffers: kinds('renderbuffers'), jsMs: Math.round(jsMs * 10) / 10, compiled: born.filter(c => c.kind === 'programs').map(c => c.detail) });
        }
        if (born.length > 0) await wait(20); else if (i % 4 === 0) await breathe();
      }
    }
  }
  return {
    title: [...titleRows], fights, samples, adaptive,
    created: P.created, longTasks: P.longTasks,
    resources: performance.getEntriesByType('resource').map(r => ({ name: r.name.split('/').pop(), start: r.startTime, bytes: r.encodedBodySize })),
    canvas,
    isolated: crossOriginIsolated,
    bones: scene.skeletons.reduce((sum, k) => sum + k.bones.length, 0),
  };
}

const COLUMNS = ['jsMs', 'updateMs', 'renderMs', 'logicMs', 'reactMs', 'garbageBytes', 'draws', 'shadowDraws', 'triangles', 'programSwitches', 'fboBinds', 'uploadBytes', 'uploads', 'texturesRefilled', 'glStalls', 'commits'];
const quantile = (list, q) => (list.length === 0 ? null : [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(q * list.length))]);
const round = (x, d = 2) => (x === null || x === undefined ? null : Number(x.toFixed(d)));

/** Same frame in every run: the median removes what the busy machine added. */
function mergeRuns(fights) {
  const length = Math.min(...fights.map(f => f.rows.length));
  return fights[0].rows.slice(0, length).map((row, i) =>
    row.map((value, c) => {
      if (typeof value !== 'number') return value;
      const values = fights.map(f => f.rows[i][c]);
      // The heap counter goes down when the collector runs: those frames say nothing.
      return quantile(c === 6 ? (values.some(v => v >= 0) ? values.filter(v => v >= 0) : [0]) : values, 0.5);
    }),
  );
}
function summarise(rows) {
  if (rows.length === 0) return null;
  const column = i => rows.map(r => r[i + 1]);
  const out = { frames: rows.length };
  COLUMNS.forEach((name, i) => {
    const values = name === 'garbageBytes' ? column(i).filter(v => v >= 0) : column(i);
    if (name === 'commits') { out.commitsPerSecond = round((values.reduce((a, b) => a + b, 0) * 60) / rows.length); return; }
    const digits = name.endsWith('Ms') ? 2 : 0;
    out[name] = { median: round(quantile(values, 0.5), digits), p95: round(quantile(values, 0.95), digits), max: round(Math.max(...values), digits) };
  });
  return out;
}

async function session({ query, viewport, runs, titleFrames, trace }) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--autoplay-policy=no-user-gesture-required'],
  });
  try {
    const context = await browser.newContext(viewport);
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', e => problems.push(e.message));
    page.on('console', m => m.type() === 'error' && problems.push(m.text()));
    // Isolation headers give performance.now() a 5 microsecond resolution instead of 100.
    await page.route(url => url.pathname === '/' || url.pathname.endsWith('/index.html'), async route => {
      const response = await route.fetch();
      await route.fulfill({ response, headers: { ...response.headers(), 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' } });
    });
    await page.addInitScript(instrument);
    const t0 = Date.now();
    await page.goto(`${base}/?${query}${EXTRA ? `&${EXTRA}` : ''}`);
    await page.waitForSelector('main[data-status=ready]', { timeout: 60_000 });
    const readyMs = Date.now() - t0;
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');
    const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
    const gcEvents = [];
    if (trace) {
      cdp.on('Tracing.dataCollected', ({ value }) => gcEvents.push(...value.filter(e => /^(MinorGC|MajorGC|V8\.GC_MC_BACKGROUND)$/.test(e.name))));
      await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['v8'], excludedCategories: ['*'] } }).catch(() => {});
    }
    const m0 = await metrics();
    const raw = await page.evaluate(play, { runs, titleFrames, deadline: startedAt + 110_000, stopAt: startedAt + HARD_LIMIT_MS });
    const m1 = await metrics();
    if (trace) {
      const complete = new Promise(done => { cdp.once('Tracing.tracingComplete', done); setTimeout(done, 5000); });
      await cdp.send('Tracing.end').catch(() => {});
      await complete;
    }
    await cdp.send('HeapProfiler.collectGarbage');
    const heapMB = (await metrics()).JSHeapUsedSize / 1048576;
    return { ...raw, readyMs, problems, gcEvents, heapMB, layout: { styleMs: 1000 * (m1.RecalcStyleDuration - m0.RecalcStyleDuration), layoutMs: 1000 * (m1.LayoutDuration - m0.LayoutDuration) } };
  } finally {
    await browser.close();
  }
}

/** New GPU objects and files after loading, grouped by trigger. */
function hitchesOf(raw, phases) {
  const groups = new Map();
  const add = (key, item) => groups.set(key, [...(groups.get(key) ?? []), item]);
  for (const c of raw.created) {
    if (!phases.test(c.phase) || c.kind === 'framebuffers') continue;
    add(JSON.stringify([c.phase, c.moment, c.after, c.gameMs, c.afterMs]), `${c.kind.replace(/s$/, '')} ${c.detail}`);
  }
  return [...groups].map(([key, items]) => {
    const [phase, moment, after, gameMs, afterMs] = JSON.parse(key);
    const counted = {};
    for (const item of items) counted[item] = (counted[item] ?? 0) + 1;
    return { phase, moment, after, gameMs, msAfterEvent: afterMs, created: Object.entries(counted).map(([k, n]) => (n > 1 ? `${n} x ${k}` : k)) };
  });
}
const lateFiles = raw => {
  const from = raw.created.find(c => c.phase === 'title' || c.phase === 'fight1')?.wall ?? Infinity;
  const begin = raw.created.find(c => c.phase === 'firstFrames')?.wall ?? from;
  return raw.resources.filter(r => r.start >= Math.min(from, begin) && /\.js/.test(r.name)).map(r => r.name);
};

function describe(raw, withTimings) {
  const merged = mergeRuns(raw.fights);
  const by = moment => merged.filter(r => r[0] === moment);
  const late = merged.filter(r => r[0].startsWith('late/'));
  const moments = {
    title: summarise(raw.title), heroMenu: summarise(by('heroMenu')), heroAction: summarise(by('heroAction')), bossCombo: summarise(by('bossCombo')),
    wave: summarise(by('wave')), bossOther: summarise(by('bossOther')), enrage: summarise(by('enrage')), lateFight: summarise(late), end: summarise(by('end')),
    wholeFight: summarise(merged.filter(r => r[0] !== 'end')),
  };
  const first = raw.fights[0].rows;
  const created = kind => raw.created.filter(c => c.kind === kind);
  const loaded = c => c.phase === 'load';
  const last = raw.fights.at(-1);
  const seconds = raw.fights.reduce((s, f) => s + f.rows.length / 60, 0) + raw.title.length / 60;
  const gc = name => raw.gcEvents.filter(e => e.name === name && e.dur);
  const pause = name => ({ perMinuteOfPlay: round((gc(name).length * 60) / seconds, 1), medianMs: round((quantile(gc(name).map(e => e.dur), 0.5) ?? 0) / 1000), maxMs: round(Math.max(0, ...gc(name).map(e => e.dur)) / 1000) });
  return {
    canvas: raw.canvas,
    fight: { runs: raw.fights.length, outcome: last.outcome, gameMs: last.gameMs, frames: first.length, events: raw.fights[0].events, sameLengthEveryRun: raw.fights.every(f => f.rows.length === first.length) },
    moments: withTimings ? moments : Object.fromEntries(Object.entries(moments).map(([k, m]) => [k, m && { frames: m.frames, draws: m.draws, triangles: m.triangles }])),
    frameAnatomy: Object.fromEntries(Object.entries(raw.samples).map(([k, s]) => [k, {
      activeMeshes: s.activeMeshes, materialsInUse: s.materialsInUse,
      glCalls: Object.values(s.counts).reduce((a, b) => a + b, 0),
      topGlCalls: Object.fromEntries(Object.entries(s.counts).sort((a, b) => b[1] - a[1]).slice(0, 8)),
      passes: s.passes.map(p => ({ size: `${p.w}x${p.h}`, samples: p.samples, screen: p.screen, draws: p.draws, triangles: p.tris, shaders: p.shaders })),
      postProcessMegapixels: round(s.passes.filter(p => p.draws === 1 && p.tris <= 2).reduce((sum, p) => sum + p.w * p.h, 0) / 1e6),
    }])),
    loading: {
      programsBeforeReady: created('programs').filter(loaded).length, programsOnFirstFrames: created('programs').filter(c => c.phase === 'firstFrames').length,
      textures: created('textures').filter(loaded).length, renderbuffers: created('renderbuffers').filter(loaded).map(c => c.detail),
      megabytesDownloaded: round(raw.resources.reduce((s, r) => s + r.bytes, 0) / 1048576), requests: raw.resources.length,
    },
    hitches: {
      programsDuringFight: created('programs').filter(c => c.phase.startsWith('fight')).length,
      texturesDuringFight: created('textures').filter(c => c.phase.startsWith('fight')).length,
      buffersDuringFight: created('buffers').filter(c => c.phase.startsWith('fight')).length,
      firstFrames: hitchesOf(raw, /^(firstFrames|title)$/).map(h => h.created).flat(),
      fight: hitchesOf(raw, /^fight/),
      scriptFilesFetchedAfterReady: lateFiles(raw),
    },
    ...(withTimings && {
      startCallMs: raw.fights.map(f => round(f.startMs, 1)),
      longTasksOver50ms: raw.longTasks.filter(l => l.phase !== 'load'),
      slowestFramesFirstFight: first.map((r, i) => ({ frame: i, moment: r[0], jsMs: round(r[1]), after: r.at(-2), newGpuObjects: r.at(-1) })).sort((a, b) => b.jsMs - a.jsMs).slice(0, 8),
      slowestFramesEveryRun: merged.map((r, i) => ({ frame: i, moment: r[0], jsMs: round(r[1]), after: r.at(-2) })).sort((a, b) => b.jsMs - a.jsMs).slice(0, 5),
      garbageCollector: { minor: pause('MinorGC'), major: pause('MajorGC') },
      htmlLayoutMsPerMinuteOfPlay: round(((raw.layout.styleMs + raw.layout.layoutMs) * 60) / seconds),
      leaksAfterRestarts: { afterFight1: raw.fights[0].after, afterLastFight: last.after },
      heapMBAfterFights: round(raw.heapMB, 1),
      adaptiveQuality: raw.adaptive,
      timerResolutionOk: raw.isolated,
    }),
    problems: raw.problems,
  };
}

try {
  say('laptop view, bot=expert');
  const laptop = await session({ query: 'seed=1&bot=expert&speed=1', viewport: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }, runs: RUNS, titleFrames: 150, trace: true });
  say(`done, ${laptop.fights.length} fights`);
  const result = { tool: 'requiem-measure 1', base, date: new Date().toISOString(), note: 'JS times are from a 2-core machine with no GPU: compare versions, do not read them as real frame times.', laptop: describe(laptop, true) };
  // A weaker player on a phone: hits taken, heals, knock-outs, and phone render sizes.
  if (COVERAGE && Date.now() - startedAt < HARD_LIMIT_MS - 30_000) {
    say('phone view, bot=average');
    const phone = await session({ query: 'seed=3&bot=average&speed=1', viewport: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }, runs: 1, titleFrames: 30 });
    result.phone = describe(phone, false);
  }
  result.tookSeconds = Math.round((Date.now() - startedAt) / 1000);
  say('finished');
  console.log(JSON.stringify(result, null, 1));
} catch (error) {
  say(`FAILED: ${error.stack}`);
  process.exitCode = 1;
}
