import { expect, test, type Page } from '@playwright/test';

/** Ce que la page d'essai laisse voir de la carte. */
interface MapView {
  engine: { stopRenderLoop(): void };
  scene: { render(): void };
  fight: { game: { rig: { scene: { render(): void } } } };
  frame(now: number): void;
  go(x: number, z: number, a?: number): void;
  peace(): void;
  war(): void;
  look(v: [number, number]): void;
  wayX(z: number): number;
  readonly view: { readonly yaw: number };
  readonly mode: string;
  readonly pos: { x: number; y: number; z: number };
  readonly state: { gate: boolean; flames: boolean[] };
  readonly foes: { x: number; z: number; a: number; mood: string }[];
  readonly world: { readonly here: string; readonly zones: ReadonlyMap<string, unknown> };
}
declare const window: Window & { map: MapView; at: number; step(ms: number): Promise<void> };

/** Entre dans la carte par ses boutons, puis fait avancer le jeu nous-mêmes, sans dessiner : l'ordinateur d'essai est lent. */
async function enter(page: Page, address: string, start: () => Promise<void>) {
  const problems: string[] = [];
  page.on('pageerror', error => problems.push(error.message));
  await page.goto(address);
  await start();
  await page.waitForSelector('body[data-ready=yes]', { timeout: 200_000 });
  await page.evaluate(() => {
    const { map } = window;
    map.engine.stopRenderLoop();
    map.scene.render = map.fight.game.rig.scene.render = () => {};
    window.at = performance.now();
    window.step = async ms => {
      for (const end = window.at + ms; window.at < end; ) {
        window.at += 16.7;
        map.frame(window.at);
        await new Promise<void>(done => {
          const { port1, port2 } = new MessageChannel();
          port1.onmessage = () => done();
          port2.postMessage(0);
        });
      }
    };
  });
  return problems;
}
const step = (page: Page, ms: number) => page.evaluate(time => window.step(time), ms);
const place = (page: Page) => page.evaluate(() => ({ x: window.map.pos.x, z: window.map.pos.z, here: window.map.world.here, mode: window.map.mode, yaw: window.map.view.yaw }));

test.describe.configure({ timeout: 300_000 });

test('au clavier : après le prologue, la vallée, puis la ville sans écran de chargement', async ({ page }) => {
  const problems = await enter(page, '/map.html', async () => {
    await page.waitForSelector('body[data-ready=prologue]', { timeout: 110_000 });
    await page.getByRole('button', { name: 'Passer le prologue' }).click();
  });
  await page.keyboard.press('Enter');
  await expect(page.locator('#veil')).toHaveClass(/clear/);
  await step(page, 7500);
  await expect(page.locator('#place')).toHaveText('La vallée');
  const start = await place(page);
  expect(start.here).toBe('orchard');
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await step(page, 2000);
  const after = await place(page);
  expect(after.z).toBeLessThan(start.z - 6);
  // On passe chaque frontière en courant, le regard dans le sens du chemin.
  for (const [z, here] of [[226, 'hollow'], [132, 'shore'], [52, 'jetty']] as const) {
    await page.evaluate(z => window.map.go(window.map.wayX(z), z), z);
    await step(page, 1900);
    expect((await place(page)).here).toBe(here);
  }
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
  await expect(page.locator('#place')).toHaveText('La jetée');
  // Ce qu'on a quitté est rendu : la maison et le verger ne sont plus en mémoire.
  await expect.poll(async () => { await step(page, 500); return page.evaluate(() => window.map.world.zones.has('orchard')); }, { timeout: 40_000 }).toBe(false);
  expect(problems).toEqual([]);
});

test('une rencontre, les deux flammes, la grille, puis les portes', async ({ page }) => {
  const problems = await enter(page, '/map.html?carte&zone=square', async () => {});
  await page.keyboard.press('Enter');
  await step(page, 7500);
  // Dans le dos du veilleur de la ruelle, la touche propose de frapper.
  await page.evaluate(() => { const { map } = window, [foe] = map.foes; map.war(); map.go(foe!.x - Math.sin(foe!.a) * 2.6, foe!.z - Math.cos(foe!.a) * 2.6, foe!.a); });
  await step(page, 100);
  await expect(page.locator('#act')).toContainText('Frapper');
  await page.keyboard.press('f');
  await expect.poll(async () => { await step(page, 200); return (await place(page)).mode; }, { timeout: 30_000 }).toBe('fight');
  await expect(page.locator('#fight')).toContainText('Veilleur de la ruelle');
  await step(page, 1500);
  await page.keyboard.press('Escape');
  await step(page, 300);
  await page.getByRole('button', { name: /Fuir/ }).click();
  await expect.poll(async () => { await step(page, 300); return (await place(page)).mode; }, { timeout: 30_000 }).toBe('map');
  await page.evaluate(() => window.map.peace());
  for (const [x, z] of [[-42, -44], [40, -36]] as const) {
    await page.evaluate(([x, z]) => window.map.go(x, z), [x, z] as const);
    await step(page, 400);
  }
  expect(await page.evaluate(() => window.map.state)).toMatchObject({ gate: true, flames: [true, true] });
  await page.evaluate(() => window.map.go(0, -95));
  await step(page, 200);
  await expect(page.locator('#act')).toContainText('Pousser les portes');
  await page.keyboard.press('f');
  await expect.poll(async () => { await step(page, 300); return (await place(page)).mode; }, { timeout: 40_000 }).toBe('fight');
  expect(problems).toEqual([]);
});

test.describe('au pouce', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  test('le pouce gauche marche, le pouce droit regarde', async ({ page }) => {
    const problems = await enter(page, '/map.html?carte', async () => {});
    await page.locator('#go').tap();
    await step(page, 7500);
    const before = await place(page);
    const touch = (type: string, id: number, x: number, y: number) => page.locator('#view').dispatchEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: x, clientY: y, bubbles: true });
    await page.evaluate(() => { HTMLCanvasElement.prototype.setPointerCapture = () => {}; });
    await touch('pointerdown', 1, 150, 280);
    await touch('pointermove', 1, 150, 210);
    await step(page, 2500);
    const walked = await place(page);
    expect(walked.z).toBeLessThan(before.z - 6);
    await touch('pointerdown', 2, 650, 200);
    await touch('pointermove', 2, 560, 200);
    await step(page, 1500);
    const turned = await place(page);
    expect(Math.abs(turned.yaw - walked.yaw)).toBeGreaterThan(0.15);
    // Le pouce gauche tient toujours : on avance encore.
    expect(Math.hypot(turned.x - walked.x, turned.z - walked.z)).toBeGreaterThan(2);
    await touch('pointerup', 1, 150, 210);
    await step(page, 800);
    const stopped = await place(page);
    await step(page, 800);
    expect(Math.abs((await place(page)).z - stopped.z)).toBeLessThan(0.1);
    expect(problems).toEqual([]);
  });
});
