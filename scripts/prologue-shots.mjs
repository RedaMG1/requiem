#!/usr/bin/env node
// Photographie le prologue tel qu'on le joue, à des instants choisis. Entre deux photos, rien n'est dessiné : c'est rapide, même sans carte graphique.
//   npx vite build -c vite.map.config.ts --mode test ; servir dist-map ; node scripts/prologue-shots.mjs <dossier> <scène> <instants en s, séparés par des virgules> [mother|sister] [marche]
// `marche` : touches tenues, en « début-fin:touches », séparées par des virgules. Exemple : 2-5:KeyW,5-6:KeyW+KeyD
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
const [out = '/tmp/prologue', scene = 'day', instants = '2', night = 'sister', walk = ''] = process.argv.slice(2);
const base = process.env.BASE ?? 'http://localhost:5301', [width, height] = [Number(process.env.WIDTH ?? 1120), Number(process.env.HEIGHT ?? 630)];
mkdirSync(out, { recursive: true });
const holds = walk.split(',').filter(Boolean).map(one => { const [when, keys] = one.split(':'), [from, to] = when.split('-').map(Number); return { from, to, keys: keys.split('+') }; });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', e => console.error('ERREUR', e.message));
  page.on('console', m => { if (m.type() === 'error') console.error(m.text().slice(0, 600)); });
  await page.goto(`${base}/map.html?scene=${scene}`);
  await page.waitForSelector('body[data-ready=prologue]', { timeout: 240_000 });
  await page.evaluate(([scene, night]) => {
    const P = window.prologue, gl = window.engine._gl, real = {};
    window.engine.stopRenderLoop();
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) real[name] = gl[name].bind(gl);
    window.draw = on => { for (const name in real) gl[name] = on ? real[name] : () => {}; };
    window.at = performance.now(); window.spent = 0;
    document.getElementById('veil').style.display = 'none';
    P.stage.answers.night = night;
    void P.play(scene, scene);
    const rest = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
    /** Avance jusqu'à cet instant, en répondant à tout, puis dessine. */
    window.goto = async (until, holds) => {
      window.draw(false);
      const held = new Set(), key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
      while (window.spent < until) {
        const want = new Set(holds.filter(h => window.spent >= h.from && window.spent < h.to).flatMap(h => h.keys));
        for (const k of want) if (!held.has(k)) { held.add(k); key('keydown', k); }
        for (const k of held) if (!want.has(k)) { held.delete(k); key('keyup', k); }
        const buttons = document.querySelectorAll('.choices:not([hidden]) button');
        if (buttons.length) ([...buttons].find(b => b.textContent.includes(night === 'mother' ? 'mère' : 'sœur')) ?? buttons[2]).click();
        if (/Frapper|Ramasser|Tenir|Rentrer|Porter|S’asseoir|Partir/.test(document.querySelector('.prompt:not([hidden]) span')?.textContent ?? '')) P.stage.nudge();
        P.frame((window.at += 1000 / 60)); window.spent += 1 / 60;
        await rest();
      }
      window.draw(true);
      P.frame((window.at += 1000 / 60)); window.spent += 1 / 60;
      P.frame((window.at += 1000 / 60)); window.spent += 1 / 60;
    };
  }, [scene, night]);
  for (const at of instants.split(',').map(Number)) {
    await page.evaluate(([at, holds]) => window.goto(at, holds), [at, holds]);
    writeFileSync(join(out, `${scene}-${String(at).padStart(5, '0')}.jpg`), await page.screenshot({ type: 'jpeg', quality: 86 }));
  }
} finally {
  await browser.close();
}
