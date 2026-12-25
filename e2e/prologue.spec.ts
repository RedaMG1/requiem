import { expect, test, type Page } from '@playwright/test';
import type { Prologue } from '../src/prologue/prologue';

declare const window: Window & { prologue: Prologue; engine: { stopRenderLoop(): void }; at: number; step(ms: number): Promise<void> };

/** Ouvre une scène du prologue, puis fait avancer le jeu nous-mêmes : l'image ne sert à rien ici, et l'ordinateur d'essai est lent. */
async function open(page: Page, scene: string) {
  const problems: string[] = [];
  page.on('pageerror', error => problems.push(error.message));
  await page.goto(`/map.html?scene=${scene}`);
  await page.waitForSelector('body[data-ready=prologue]', { timeout: 110_000 });
  await page.evaluate(() => {
    const { prologue } = window;
    window.engine.stopRenderLoop();
    prologue.scene.render = () => {};
    window.at = performance.now();
    window.step = async ms => {
      for (const end = window.at + ms; window.at < end; ) {
        window.at += 16.7;
        prologue.frame(window.at);
        await new Promise<void>(done => {
          const { port1, port2 } = new MessageChannel();
          port1.onmessage = () => done();
          port2.postMessage(0);
        });
      }
    };
  });
  // Au clavier seulement : le bouton est déjà choisi.
  await page.keyboard.press('Enter');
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

test('la leçon se joue au clavier : parer, esquiver, sauter', async ({ page }) => {
  const problems = await open(page, 'day');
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
  expect(problems).toEqual([]);
});

test('à table, on répond par un numéro ; Entrée passe une réplique', async ({ page }) => {
  await open(page, 'evening');
  await until(page, () => document.querySelector('.subtitle.on p')?.textContent === 'Pourquoi tu fais ça tous les soirs ?');
  await step(page, 400);
  await page.keyboard.press('Enter');
  await step(page, 60);
  await expect(page.locator('.story .subtitle')).not.toHaveClass(/on/);
  await until(page, () => document.querySelector('.choices:not([hidden]) button') !== null);
  await expect(page.getByRole('group', { name: 'Ta réponse' }).getByRole('button')).toHaveCount(4);
  await page.keyboard.press('Digit2');
  await until(page, () => document.querySelector('.subtitle.on p')?.textContent === 'Traître !');
  expect(await page.evaluate(() => window.prologue.stage.answers.meal)).toBe('mother');
});

test('la nuit, l’épée finit par se briser, même sans rien rater', async ({ page }) => {
  await open(page, 'night');
  const press = { parry: 'KeyF', dodge: 'KeyD', jump: 'Space', strike: 'KeyF' } as const;
  for (let i = 0; i < 700 && (await playing(page)) === 'night'; i++) {
    const { tone, asks } = await page.evaluate(() => ({ tone: window.prologue.stage.duel.ring?.open ? window.prologue.stage.duel.ring.tone : null, asks: /Frapper/.test(document.querySelector('.prompt:not([hidden]) span')?.textContent ?? '') }));
    if (tone) await page.keyboard.press(press[tone]);
    else if (asks) await page.keyboard.press('KeyF');
    await step(page, 80);
  }
  expect(await playing(page)).toBe('choice');
});

test('le choix se fait avec les flèches, et le Veilleur compare les deux réponses', async ({ page }) => {
  await open(page, 'choice');
  await page.evaluate(() => {
    window.prologue.stage.answers.meal = 'mother';
  });
  await until(page, () => document.querySelector('.choices:not([hidden]) button') !== null);
  const sister = page.getByRole('button', { name: 'Ta sœur' });
  await expect(sister).not.toHaveClass(/chosen/);
  // Entrée sans s'être tourné vers personne ne choisit pas à sa place.
  await page.keyboard.press('Enter');
  await step(page, 200);
  await expect(sister).toBeVisible();
  const right = await page.evaluate(() => document.querySelector('.choices button:last-child')!.textContent === 'Ta sœur');
  await page.keyboard.press(right ? 'ArrowRight' : 'ArrowLeft');
  await step(page, 50);
  await expect(sister).toHaveClass(/chosen/);
  await page.keyboard.press('Enter');
  await until(page, () => /mentais/.test(document.querySelector('.subtitle.on p')?.textContent ?? ''), 60_000);
  await expect(page.locator('.story .subtitle p')).toHaveText('Tu mentais.');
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
