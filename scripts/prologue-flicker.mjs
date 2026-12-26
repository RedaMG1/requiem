#!/usr/bin/env node
// Cherche une image noire ou abîmée au milieu d'une scène : un seul point faux peut éteindre tout l'écran le temps d'une image.
//   node scripts/prologue-flicker.mjs <scène> <instant en s> [images]
import { chromium } from '@playwright/test';
import { playAlone } from './prologue-alone.mjs';
const [scene = 'ashes', at = '8', count = '60'] = process.argv.slice(2), base = process.env.BASE ?? 'http://localhost:5301';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
  page.on('pageerror', e => console.error('ERREUR', e.message));
  await page.goto(`${base}/map.html?scene=${scene}`);
  await page.waitForSelector('body[data-ready=prologue]', { timeout: 240_000 });
  await page.evaluate(playAlone);
  const light = await page.evaluate(async ([scene, at, count]) => {
    const P = window.prologue, engine = window.engine, gl = engine._gl, names = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'], real = Object.fromEntries(names.map(n => [n, gl[n].bind(gl)]));
    engine.stopRenderLoop();
    void P.play(scene, scene);
    const rest = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
    let now = performance.now();
    const step = async () => { window.playAlone('sister'); P.frame((now += 1000 / 30)); await rest(); };
    for (const n of names) gl[n] = () => {};
    for (let i = 0; i < at * 30; i++) await step();
    for (const n of names) gl[n] = real[n];
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4), out = [];
    for (let i = 0; i < count; i++) {
      window.playAlone('sister');
      P.frame((now += 1000 / 30));
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let sum = 0;
      for (let k = 0; k < px.length; k += 64) sum += px[k] + px[k + 1] + px[k + 2];
      out.push(sum / (px.length / 64) / 3);
      await rest();
    }
    return out;
  }, [scene, Number(at), Number(count)]);
  const bad = light.filter((v, i) => i > 0 && i < light.length - 1 && v < Math.min(light[i - 1], light[i + 1]) * 0.6).length;
  console.log(scene, at, 's :', bad === 0 ? 'aucune image noire' : `${bad} IMAGES NOIRES`, `sur ${light.length}. Lumière ${Math.min(...light).toFixed(1)} à ${Math.max(...light).toFixed(1)}`);
  process.exitCode = bad === 0 ? 0 : 1;
} finally {
  await browser.close();
}
