import { expect, test, type Page } from '@playwright/test';
import { playAlone } from '../scripts/prologue-alone.mjs';
import type { Prologue } from '../src/prologue/prologue';

/** `alone` : pour qui il court la nuit. Rempli, il marche et agit tout seul ; vide, rien ne bouge sans une touche. */
declare const window: Window & { prologue: Prologue; engine: { stopRenderLoop(): void }; at: number; alone: 'mother' | 'sister' | ''; playAlone(night: string): void; step(ms: number): Promise<void> };

/** Ouvre une scène du prologue, puis fait avancer le jeu nous-mêmes : l'image ne sert à rien ici, et l'ordinateur d'essai est lent. */
async function open(page: Page, scene: string, alone: 'mother' | 'sister' | '' = '') {
  const problems: string[] = [];
  page.on('pageerror', error => problems.push(error.message));
  await page.goto(`/map.html?scene=${scene}`);
  await page.waitForSelector('body[data-ready=prologue]', { timeout: 110_000 });
  await page.evaluate(playAlone);
  await page.evaluate(who => {
    const { prologue } = window;
    window.alone = who;
    if (who) prologue.stage.answers.night = who;
    window.engine.stopRenderLoop();
    prologue.scene.render = () => {};
    window.at = performance.now();
    window.step = async ms => {
      for (const end = window.at + ms; window.at < end; ) {
        window.at += 16.7;
        if (window.alone) window.playAlone(window.alone);
        prologue.frame(window.at);
        await new Promise<void>(done => {
          const { port1, port2 } = new MessageChannel();
          port1.onmessage = () => done();
          port2.postMessage(0);
        });
      }
    };
  }, alone);
  // Au clavier seulement : le bouton est déjà choisi.
  if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) await page.locator('#veil button:visible').first().tap(); else await page.keyboard.press('Enter');
  await expect(page.locator('#veil')).toHaveClass(/clear/);
  return problems;
}
const step = (page: Page, ms: number) => page.evaluate(time => window.step(time), ms);
/** Avance jusqu'à ce que ce soit vrai dans la page. */
async function until(page: Page, ready: () => boolean, patienceMs = 40_000) {
  for (let spent = 0; spent < patienceMs; spent += 100) {
    if (await page.evaluate(ready)) return;
    await step(page, 100);
  }
  throw new Error(`jamais arrivé : ${ready}`);
}
const playing = (page: Page) => page.evaluate(() => window.prologue.playing);

const said = (page: Page) => page.evaluate(() => document.querySelector('.subtitle.on p')?.textContent ?? '');

test('la cour : on rejoint la petite, on pare, on esquive, on saute, puis on file à la porte sans l’attendre', async ({ page }) => {
  const problems = await open(page, 'day', 'sister');
  const prompt = page.locator('.story .prompt');
  for (const [key, word] of [['KeyF', 'Parer'], ['KeyF', 'Parer'], ['KeyD', 'Esquiver'], ['Space', 'Sauter']] as const) {
    await until(page, () => window.prologue.stage.duel.ring?.open === true);
    await expect(prompt).toContainText(word);
    await page.keyboard.press(key);
    await until(page, () => window.prologue.stage.duel.idle);
    await expect(page.locator('.story .verdict')).toHaveText({ Parer: /Paré|Parfait/, Esquiver: 'Esquivé', Sauter: 'Sauté' }[word]);
  }
  await step(page, 500);
  await expect(prompt).toBeHidden();
  // Il court droit à la porte, au lieu de la suivre : elle doit venir quand même.
  await until(page, () => window.prologue.stage.stroll.free);
  await page.evaluate(() => { window.alone = ''; });
  await page.keyboard.down('KeyW');
  await until(page, () => {
    const { stage, view } = window.prologue, { x, z } = stage.cast.brother.root.position, { position: door } = stage.mark('door');
    view.look(Math.atan2(door.x - x, door.z - z) - Math.PI, 0.1);
    return Math.hypot(door.x - x, door.z - z) < 1.4;
  });
  await page.keyboard.up('KeyW');
  await until(page, () => /Rentrer/.test(document.querySelector('.prompt:not([hidden]) span')?.textContent ?? ''), 60_000);
  await page.keyboard.press('KeyF');
  await until(page, () => window.prologue.playing === 'evening', 10_000);
  expect(problems).toEqual([]);
});

test('au clavier seul, on marche : haut avance, et la caméra reste dans le dos', async ({ page }) => {
  await open(page, 'day');
  await step(page, 700);
  const where = () => page.evaluate(() => {
    const { stage } = window.prologue, { x, z } = stage.cast.brother.root.position, eye = stage.lens.camera.position;
    return { x, z, behind: Math.hypot(eye.x - x, eye.z - z), facing: Math.cos(stage.cast.brother.root.rotation.y - Math.atan2(x - eye.x, z - eye.z)) };
  });
  const before = await where();
  await page.keyboard.down('ArrowUp');
  await step(page, 900);
  await page.keyboard.up('ArrowUp');
  const after = await where();
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeGreaterThan(1.5);
  expect(after.behind).toBeGreaterThan(3);
  expect(after.facing).toBeGreaterThan(0.8);
});

test('à table, on répond par un numéro ; Entrée passe une réplique', async ({ page }) => {
  await open(page, 'evening', 'sister');
  await until(page, () => document.querySelector('.subtitle.on p')?.textContent === 'Pourquoi tu fais ça tous les soirs ?');
  await step(page, 400);
  await page.keyboard.press('Enter');
  await step(page, 60);
  await expect(page.locator('.story .subtitle')).not.toHaveClass(/on/);
  // Ici, c'est au clavier de répondre.
  await page.evaluate(() => { window.alone = ''; });
  await until(page, () => document.querySelector('.choices:not([hidden]) button') !== null);
  await expect(page.getByRole('group', { name: 'Ta réponse' }).getByRole('button')).toHaveCount(4);
  await page.keyboard.press('Digit2');
  await until(page, () => document.querySelector('.subtitle.on p')?.textContent === 'Traître !');
  expect(await page.evaluate(() => window.prologue.stage.answers.meal)).toBe('mother');
  // Puis il la porte au lit, et la nuit commence.
  await page.evaluate(() => { window.alone = 'sister'; });
  await until(page, () => window.prologue.playing === 'night', 90_000);
});

test('la nuit, l’épée finit par se briser, même sans rien rater', async ({ page }) => {
  await open(page, 'night', 'sister');
  const press = { parry: 'KeyF', dodge: 'KeyD', jump: 'Space' } as const;
  for (let i = 0; i < 900 && (await playing(page)) === 'night'; i++) {
    const tone = await page.evaluate(() => (window.prologue.stage.duel.ring?.open ? window.prologue.stage.duel.ring.tone : null));
    if (tone && tone !== 'strike') await page.keyboard.press(press[tone]);
    await step(page, 80);
  }
  expect(await playing(page)).toBe('choice');
});

test('le choix se fait en courant, avec les flèches, et le Veilleur compare les deux réponses', async ({ page }) => {
  await open(page, 'choice');
  await page.evaluate(() => {
    window.prologue.stage.answers.meal = 'mother';
  });
  await until(page, () => document.querySelector('.choices.sides:not([hidden]) button') !== null);
  const sister = page.getByRole('button', { name: 'Ta sœur' });
  await expect(sister).not.toHaveClass(/chosen/);
  // Aucun appui ne choisit à sa place : il faut y aller.
  for (const key of ['Enter', 'KeyF', 'Space']) await page.keyboard.press(key);
  await step(page, 300);
  await expect(sister).toBeVisible();
  await expect(sister).not.toHaveClass(/picked/);
  await step(page, 700);
  const right = await page.evaluate(() => document.querySelector('.choices button:last-child')!.textContent === 'Ta sœur');
  await page.keyboard.down('ArrowUp');
  await page.keyboard.down(right ? 'ArrowRight' : 'ArrowLeft');
  await until(page, () => document.querySelector('.choices.sides button.chosen')?.textContent === 'Ta sœur');
  await until(page, () => document.querySelector('.choices.sides button.picked')?.textContent === 'Ta sœur', 15_000);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.up(right ? 'ArrowRight' : 'ArrowLeft');
  await until(page, () => /mentais/.test(document.querySelector('.subtitle.on p')?.textContent ?? ''), 60_000);
  expect(await said(page)).toBe('Tu mentais.');
});

for (const night of ['mother', 'sister'] as const) test(`l’aube se marche jusqu’au titre, ${night === 'mother' ? 'leur mère vivante' : 'devant la tombe'}`, async ({ page }) => {
  const problems = await open(page, 'dawn', night);
  await until(page, () => /Ramène-la|toujours/.test(document.querySelector('.subtitle.on p')?.textContent ?? ''), 60_000);
  await until(page, () => document.querySelector('.story .title:not([hidden])')?.textContent === 'Requiem', 90_000);
  // Il est sorti tout seul par le portail, le bâton et la lanterne en main.
  expect(await page.evaluate(() => window.prologue.stage.cast.brother.root.position.z)).toBeLessThan(-26);
  expect(problems).toEqual([]);
});

test('Échap met en pause, et permet de passer une scène, sauf le choix', async ({ page }) => {
  await open(page, 'evening');
  await step(page, 1500);
  await page.keyboard.press('Escape');
  await step(page, 50);
  const pause = page.getByRole('dialog', { name: 'Pause' });
  await expect(pause).toBeVisible();
  const before = await page.evaluate(() => window.prologue.stage.flow.now);
  await step(page, 1000);
  expect(await page.evaluate(() => window.prologue.stage.flow.now)).toBe(before);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await step(page, 600);
  await expect(pause).toBeHidden();
  expect(await playing(page)).toBe('night');
});

test.describe('au doigt, téléphone debout', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('la nuit, toucher l’écran ne choisit personne : on y va', async ({ page }) => {
    await open(page, 'choice');
    await until(page, () => document.querySelector('.choices.sides:not([hidden]) button') !== null);
    for (const [x, y] of [[80, 760], [310, 420], [80, 420]] as const) await page.touchscreen.tap(x, y);
    await step(page, 300);
    expect(await page.evaluate(() => document.querySelector('.choices.sides button.picked'))).toBeNull();
    await page.evaluate(() => { window.alone = 'mother'; });
    await until(page, () => document.querySelector('.choices.sides button.picked')?.textContent === 'Ta mère', 20_000);
  });
});

test('passer une scène en plein geste ne laisse aucune erreur', async ({ page }) => {
  const problems = await open(page, 'evening', 'sister');
  for (const next of ['night', 'choice'] as const) {
    await step(page, 1500);
    await page.evaluate(() => window.prologue.stage.flow.stop());
    await step(page, 500);
    expect(await playing(page)).toBe(next);
  }
  expect(problems).toEqual([]);
});
