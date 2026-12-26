#!/usr/bin/env node
// Photographie le prologue tel qu'on le joue, à des instants choisis. Entre deux photos, rien n'est dessiné : c'est rapide, même sans carte graphique.
//   npx vite build -c vite.map.config.ts --mode test ; servir dist-map ; node scripts/prologue-shots.mjs <dossier> <scène> <instants en s, séparés par des virgules> [mother|sister] [marche]
// Sans rien demander, le frère va tout seul là où la scène l'attend. `marche` : touches tenues en plus, en « début-fin:touches », séparées par des virgules. Exemple : 2-5:KeyW,5-6:KeyW+KeyD
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { playAlone } from './prologue-alone.mjs';
const [out = '/tmp/prologue', scene = 'horse', instants = '2', saved = 'sister', walk = ''] = process.argv.slice(2);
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
  await page.evaluate(playAlone);
  await page.evaluate(([scene, saved]) => {
    const P = window.prologue, gl = window.engine._gl, real = {};
    window.engine.stopRenderLoop();
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) real[name] = gl[name].bind(gl);
    let idle = 0;
    // Sans dessiner, une image sur huit suffit à faire vivre les étincelles.
    const render = P.scene.render.bind(P.scene);
    window.draw = on => { for (const name in real) gl[name] = on ? real[name] : () => {}; P.scene.render = on ? render : () => { if (++idle % 8 === 0) render(); }; };
    window.at = performance.now(); window.spent = 0;
    document.getElementById('veil').style.display = 'none';
    P.stage.answers.saved = saved;
    void P.play(scene, scene);
    const rest = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
    /** Avance jusqu'à cet instant, puis dessine. */
    window.goto = async (until, holds) => {
      window.draw(false);
      while (window.spent < until) {
        window.playAlone(saved, new Set(holds.filter(h => window.spent >= h.from && window.spent < h.to).flatMap(h => h.keys)));
        // Deux fois moins d'images qu'en jeu : assez pour marcher, deux fois plus court à attendre.
        P.frame((window.at += 1000 / 30)); window.spent += 1 / 30;
        await rest();
      }
      window.draw(true);
      P.frame((window.at += 1000 / 60)); window.spent += 1 / 60;
      P.frame((window.at += 1000 / 60)); window.spent += 1 / 60;
    };
  }, [scene, saved]);
  for (const at of instants.split(',').map(Number)) {
    await page.evaluate(([at, holds]) => window.goto(at, holds), [at, holds]);
    writeFileSync(join(out, `${scene}-${at.toFixed(1).padStart(5, '0')}.jpg`), await page.screenshot({ type: 'jpeg', quality: 86 }));
  }
} finally {
  await browser.close();
}
