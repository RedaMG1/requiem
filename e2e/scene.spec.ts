import { expect, test } from '@playwright/test';

test('la scène s’affiche sans erreur', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', message => message.type() === 'error' && problems.push(message.text()));
  page.on('pageerror', error => problems.push(error.message));
  page.on('response', response => response.status() >= 400 && problems.push(`${response.status()} ${response.url()}`));
  await page.goto('/');
  await expect(page.locator('main')).toHaveAttribute('data-status', 'ready', { timeout: 60_000 });
  await page.waitForTimeout(1500);
  expect(problems).toEqual([]);
});

test('aucun fichier ne vient d’un autre site', async ({ page }) => {
  const hosts = new Set<string>();
  page.on('request', request => /^https?:/.test(request.url()) && hosts.add(new URL(request.url()).host));
  await page.goto('/');
  await expect(page.locator('main')).toHaveAttribute('data-status', 'ready', { timeout: 60_000 });
  expect([...hosts]).toEqual(['localhost:5199']);
});

test('sans WebGL, un message clair remplace l’écran noir', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Ton navigateur ne peut pas afficher la 3D');
});

test('fichier absent : message, puis Réessayer relance le jeu', async ({ page }) => {
  await page.route('**/assets/boss.glb', route => route.fulfill({ status: 404, body: '' }));
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Un fichier du jeu n’a pas pu être chargé', { timeout: 60_000 });
  await page.unroute('**/assets/boss.glb');
  await page.getByRole('button', { name: 'Réessayer' }).click();
  await expect(page.locator('main')).toHaveAttribute('data-status', 'ready', { timeout: 60_000 });
});
