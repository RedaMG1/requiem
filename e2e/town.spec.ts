import { expect, test } from '@playwright/test';

declare const window: Window & { map: { pos: { x: number; z: number }; update(dt: number): void; intro(v: number): void; peace(): void; state: { flames: boolean[]; gate: boolean }; mission: { open: boolean }; engine: { stopRenderLoop(): void } } };

test('le bouton Mission rappelle l’objectif, au clavier, et suit la partie sans l’arrêter', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', error => problems.push(error.message));
  await page.goto('/map.html?carte');
  await page.waitForSelector('body[data-ready=yes]', { timeout: 110_000 });
  const panel = page.locator('#mission'), button = page.locator('#missionBtn');
  // Pas avant d'être entré : l'écran de départ tient encore la page.
  await page.keyboard.press('j');
  await expect(panel).toBeHidden();
  await page.keyboard.press('Enter');
  await expect(button).toBeVisible();
  // Les images ne servent à rien ici : on fait avancer la ville nous-mêmes.
  await page.evaluate(() => { window.map.engine.stopRenderLoop(); window.map.peace(); window.map.intro(1); window.map.update(0.016); });

  await page.keyboard.press('j');
  await expect(panel).toContainText('Rejoins la cathédrale');
  await expect(panel).toContainText('Va vers le nord');
  await expect(panel.locator('ul')).toBeHidden();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  // Ce n'est pas un menu : le curseur reste caché.
  expect(await page.evaluate(() => getComputedStyle(document.body).cursor)).toBe('none');

  const go = (x: number, z: number) => page.evaluate(([x, z]) => { Object.assign(window.map.pos, { x, z }); window.map.update(0.016); }, [x, z] as const);
  await go(-41, -44);
  await expect(panel.locator('li.on')).toHaveText(['Au cloître, allumée']);
  for (const [x, z] of [[39, -35], [-66, -44], [66.4, -44]] as const) await go(x, z);
  await expect(panel).toContainText('Monte le grand escalier');
  expect(await page.evaluate(() => window.map.state.gate)).toBe(true);

  await page.keyboard.press('j');
  await expect(panel).toBeHidden();

  // À la manette : un appui, même long, l'ouvre une seule fois.
  await page.evaluate(() => {
    const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === 8, touched: i === 8, value: Number(i === 8) }));
    navigator.getGamepads = () => [{ connected: true, axes: [0, 0, 0, 0], buttons } as unknown as Gamepad];
    for (let i = 0; i < 5; i++) window.map.update(0.016);
  });
  await expect(panel).toBeVisible();
  expect(problems).toEqual([]);
});
