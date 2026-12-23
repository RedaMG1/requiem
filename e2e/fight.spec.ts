import { expect, test, type Page } from '@playwright/test';

const open = async (page: Page, query: string) => {
  await page.goto(`/?${query}`);
  await expect(page.locator('main')).toHaveAttribute('data-status', 'ready', { timeout: 60_000 });
};
const begin = (page: Page) => page.getByRole('button', { name: 'Commencer' }).click();
const bossHp = (page: Page) => page.getByRole('meter', { name: 'Vie du boss' }).getAttribute('aria-valuenow');
const elapsed = (page: Page) => page.evaluate(() => (window as any).requiem.session().combat.now as number);

test('du titre à la victoire, puis un nouveau combat intact', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', error => problems.push(error.message));
  page.on('console', message => message.type() === 'error' && problems.push(message.text()));
  await open(page, 'seed=1&bot=expert&speed=12');
  await begin(page);
  await expect(page.getByRole('dialog', { name: 'Victoire' })).toBeVisible({ timeout: 100_000 });
  await expect(page.getByRole('dialog')).toContainText('Coups reçus');
  await page.getByRole('button', { name: 'Recommencer' }).click();
  await expect(page.getByRole('meter', { name: 'Vie du boss' })).toBeVisible();
  const state = await page.evaluate(() => {
    const { boss, potions, heroes } = (window as any).requiem.session().combat.state;
    return { enraged: boss.enraged, potions, mage: heroes.mage.maxHp };
  });
  expect(state).toEqual({ enraged: false, potions: 3, mage: 80 });
  expect(problems).toEqual([]);
});

test('sans défense : défaite, puis recommencer', async ({ page }) => {
  await open(page, 'seed=1&bot=none&speed=12');
  await begin(page);
  await expect(page.getByRole('dialog', { name: 'Défaite' })).toBeVisible({ timeout: 100_000 });
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('meter', { name: 'Vie du boss' })).toBeVisible();
});

test('au clavier : choisir, valider, et lire pourquoi un ordre est impossible', async ({ page }) => {
  await open(page, 'seed=1');
  await page.keyboard.press('Enter');
  const menu = page.getByRole('navigation', { name: 'Actions' });
  await expect(menu).toContainText('Duelliste');
  await page.keyboard.press('ArrowDown');
  await expect(menu.locator('p')).toHaveText('3 PA requis');
  await page.keyboard.press('Enter');
  await expect(menu).toBeVisible();
  await page.keyboard.press('ArrowUp');
  await expect(menu.locator('p')).toHaveText('40 dégâts');
  await page.keyboard.press('Enter');
  await expect(menu).toHaveCount(0);
  await expect.poll(() => bossHp(page), { timeout: 30_000 }).toBe('1360');
});

test('à la souris : cliquer sur l’attaque suffit', async ({ page }) => {
  await open(page, 'seed=1');
  await begin(page);
  await page.getByRole('button', { name: /Taille/ }).click();
  await expect.poll(() => bossHp(page), { timeout: 30_000 }).toBe('1360');
});

test('Échap met en pause : le combat n’avance plus, puis reprend', async ({ page }) => {
  await open(page, 'seed=1');
  await begin(page);
  await page.getByRole('button', { name: /Taille/ }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Pause' })).toBeVisible();
  const before = await elapsed(page);
  await page.waitForTimeout(1200);
  expect(await elapsed(page)).toBe(before);
  await page.getByRole('button', { name: 'Reprendre' }).click();
  await expect.poll(() => elapsed(page)).toBeGreaterThan(before);
});

test('quitter la fenêtre met en pause', async ({ page }) => {
  await open(page, 'seed=1');
  await begin(page);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.getByRole('dialog', { name: 'Pause' })).toBeVisible();
});
