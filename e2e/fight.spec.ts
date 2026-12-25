import { expect, test, type Page } from '@playwright/test';

/** Image la plus légère : ces essais tournent sans carte graphique. */
const open = async (page: Page, query: string) => {
  await page.goto(`/?level=4&${query}`);
  await expect(page.locator('main')).toHaveAttribute('data-status', 'ready', { timeout: 60_000 });
  // La scène a déjà été dessinée au chargement. Ensuite on ne teste que le jeu et l'interface.
  await page.evaluate(() => ((window as any).requiem.rig.render = () => {}));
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
  await expect(page.getByRole('dialog')).toContainText(/Rang [SABC] Nouveau record/);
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
  await expect.poll(() => bossHp(page), { timeout: 30_000 }).toBe('1960');
});

test('pas de souris en combat : le curseur est caché et ne touche rien ; il revient en pause', async ({ page }) => {
  const cursor = (selector: string) => page.locator(selector).first().evaluate(node => getComputedStyle(node).cursor);
  await open(page, 'seed=1');
  expect(await cursor('.screen button')).toBe('pointer');
  await begin(page);
  await expect(page.locator('.menu')).toBeVisible();
  for (const selector of ['canvas', '.menu button', 'body']) expect(await cursor(selector)).toBe('none');
  // Passer la souris sur une action ne la choisit pas, cliquer ne la lance pas.
  const { x, y, width, height } = (await page.locator('.menu button').nth(1).boundingBox())!;
  await page.mouse.move(x + width / 2, y + height / 2, { steps: 4 });
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator('.menu button').first()).toHaveAttribute('data-selected');
  expect(await page.evaluate(() => (window as any).requiem.session().combat.state.status)).toBe('hero');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Pause' })).toBeVisible();
  expect(await cursor('canvas')).not.toBe('none');
  expect(await cursor('.paused button')).toBe('pointer');
  await page.getByRole('button', { name: 'Reprendre' }).click();
  expect(await cursor('canvas')).toBe('none');
});

test('Échap met en pause : le combat n’avance plus, puis reprend', async ({ page }) => {
  await open(page, 'seed=1');
  await begin(page);
  await page.keyboard.press('Enter');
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

test('les boutons à l’écran défendent comme les touches', async ({ page }) => {
  await open(page, 'seed=7');
  await begin(page);
  await page.keyboard.press('Enter');
  const parry = page.getByRole('group', { name: 'Défenses' }).getByRole('button', { name: /Parade/ });
  await expect(parry).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => {
    const { session } = (window as any).requiem;
    (window as any).presses = [];
    session().combat.on((e: any) => e.type === 'press' && (window as any).presses.push(e.kind));
  });
  await parry.dispatchEvent('pointerdown');
  await expect.poll(() => page.evaluate(() => (window as any).presses)).toEqual(['parry']);
});

test('les réglages restent après un rechargement, et tous les sons se chargent', async ({ page }) => {
  const warnings: string[] = [];
  page.on('console', message => ['warning', 'error'].includes(message.type()) && /son|audio/i.test(message.text()) && warnings.push(message.text()));
  await open(page, 'seed=1');
  await page.getByLabel('Réduire les effets').check();
  await page.reload();
  await expect(page.locator('main')).toHaveAttribute('data-status', 'ready', { timeout: 60_000 });
  await expect(page.getByLabel('Réduire les effets')).toBeChecked();
  // Tous les sons sont lus dès l'écran titre : plus rien à charger une fois le combat commencé.
  const late: string[] = [];
  await page.waitForLoadState('networkidle');
  page.on('request', request => late.push(request.url()));
  await begin(page);
  await page.waitForTimeout(1500);
  expect(late).toEqual([]);
  expect(warnings).toEqual([]);
});

test('le record et la luminosité restent, et les flèches règlent le curseur choisi', async ({ page }) => {
  await open(page, 'seed=1&bot=expert&speed=12&bossHp=200');
  await expect(page.getByText('Ton record')).toHaveCount(0);
  await begin(page);
  await expect(page.getByRole('dialog', { name: 'Victoire' })).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Écran titre' }).click();
  await expect(page.getByText(/Ton record : rang [SABC], en 0 min/)).toBeVisible();
  const light = page.getByRole('slider', { name: 'Luminosité' });
  await light.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(light).toHaveValue('1.2');
  // Le niveau, lui, n'a pas bougé.
  await expect(page.getByRole('radio', { name: 'Normal' })).toBeChecked();
  await open(page, 'seed=1');
  await expect(light).toHaveValue('1.2');
  await expect(page.getByText(/Ton record/)).toBeVisible();
  await page.getByRole('radio', { name: 'Maître' }).check({ force: true });
  await expect(page.getByText(/Ton record/)).toHaveCount(0);
});

test('regarder un autre niveau en pause ne change pas où va le record', async ({ page }) => {
  await open(page, 'seed=1&bossHp=30');
  await begin(page);
  await page.keyboard.press('Escape');
  await page.getByRole('radio', { name: 'Histoire' }).check({ force: true });
  await page.getByRole('radio', { name: 'Normal' }).check({ force: true });
  await page.getByRole('button', { name: 'Reprendre' }).click();
  // La pause est arrivée avant la première image du combat : le tour ne commence qu'après.
  await expect(page.getByRole('navigation', { name: 'Actions' })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Victoire' })).toBeVisible({ timeout: 40_000 });
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('requiem.records')!)))).toEqual(['normal']);
});

test('tout au clavier : Tab puis Entrée active le bouton choisi, Espace coche', async ({ page }) => {
  await open(page, 'seed=1');
  const sound = page.getByRole('checkbox', { name: 'Son' });
  await sound.focus();
  await page.keyboard.press('Space');
  await expect(sound).not.toBeChecked();
  await page.getByRole('button', { name: 'S’entraîner à parer' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('navigation', { name: 'Entraînement' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Arrêter l’entraînement' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Requiem' })).toBeVisible();
});

test('le niveau se choisit aux flèches ou à la souris, et reste après un rechargement', async ({ page }) => {
  await open(page, 'seed=1');
  await expect(page.getByRole('radio', { name: 'Normal' })).toBeChecked();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('radio', { name: 'Histoire' })).toBeChecked();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('radio', { name: 'Histoire' })).toBeChecked();
  await page.getByText('Maître', { exact: true }).click();
  await page.reload();
  await expect(page.locator('main')).toHaveAttribute('data-status', 'ready', { timeout: 60_000 });
  await expect(page.getByRole('radio', { name: 'Maître' })).toBeChecked();
  await begin(page);
  expect(await page.evaluate(() => (window as any).requiem.session().combat.difficulty)).toBe('master');
});

test('le temps ralentit avant un coup, et une parade le relâche', async ({ page }) => {
  await open(page, 'seed=1&actor=boss&open=slash');
  const scales = await page.evaluate(() => {
    const r = (window as any).requiem;
    r.rig.engine.stopRenderLoop();
    r.rig.render = () => {};
    let t = performance.now();
    r.start();
    const { combat } = r.session();
    const until = (ms: number) => { while (combat.now < ms) r.frame((t += 16)); return r.clock.scale as number; };
    const early = until(400);
    const close = until(780);
    const event = new KeyboardEvent('keydown', { code: 'KeyF', bubbles: true });
    Object.defineProperty(event, 'timeStamp', { value: t });
    window.dispatchEvent(event);
    for (let i = 0; i < 5; i++) r.frame((t += 16));
    return { early, close, released: r.clock.scale as number, parried: (until(1000), combat.state.stats.parried) };
  });
  expect(scales.early).toBe(1);
  expect(scales.close).toBeCloseTo(0.5, 1);
  expect(scales.released).toBeGreaterThan(0.75);
  expect(scales.parried).toBe(1);
});

test('l’ouverture montre le boss, et se passe d’un appui', async ({ page }) => {
  await open(page, 'seed=1&intro=1');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Le Veilleur' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Actions' })).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('navigation', { name: 'Actions' })).toBeVisible();
});

test('entraînement : choisir un coup, puis revenir au titre et lancer un vrai combat', async ({ page }) => {
  await open(page, 'seed=1');
  await page.getByRole('button', { name: /entraîner/ }).click();
  const panel = page.getByRole('navigation', { name: 'Entraînement' });
  await expect(panel.getByRole('button', { name: 'Taillade' })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowDown');
  await expect(panel.getByRole('button', { name: 'Enchaînement' })).toHaveAttribute('aria-pressed', 'true');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
  await expect(page.locator('.attack')).toContainText('Onde', { timeout: 30_000 });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Arrêter l’entraînement' }).click();
  await begin(page);
  await expect(page.getByRole('meter', { name: 'Vie du boss' })).toBeVisible();
  await expect(panel).toHaveCount(0);
});

test('à l’entraînement, la ligne dit de combien l’appui a manqué', async ({ page }) => {
  await open(page, 'seed=1');
  await page.getByRole('button', { name: 'S’entraîner à parer' }).click();
  const line = page.getByRole('navigation', { name: 'Entraînement' }).getByRole('status');
  await expect(line).toHaveText('Ton appui s’affichera ici');
  // Un appui 400 ms avant l'impact : la fenêtre est de 170 ms, il en manque 230.
  await page.evaluate(async () => {
    const { combat } = (window as any).requiem.session();
    while (!combat.cue || combat.cue.impactAt - combat.now > 400) await new Promise(r => setTimeout(r));
    combat.press('parry', combat.cue.impactAt - 400);
  });
  await expect(line).toHaveText('Trop tôt de 230 ms');
});

test('au doigt : un bouton met en pause, et permet de quitter l’entraînement', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })).newPage();
  await open(page, 'seed=1');
  await page.getByRole('button', { name: 'S’entraîner à parer' }).tap();
  await page.getByRole('button', { name: 'Pause' }).tap();
  await page.getByRole('button', { name: 'Arrêter l’entraînement' }).tap();
  await expect(page.getByRole('heading', { name: 'Requiem' })).toBeVisible();
});

test('le panneau T change la fenêtre de parade du combat en cours', async ({ page }) => {
  await open(page, 'seed=1');
  await page.getByRole('button', { name: /entraîner/ }).click();
  const window_ = () => page.evaluate(() => (window as any).requiem.session().combat.cue?.windowMs as number | undefined);
  await expect.poll(window_, { timeout: 20_000 }).toBe(170);
  await page.keyboard.press('KeyT');
  await page.getByLabel(/Parade \(ms\)/).fill('300');
  await expect.poll(window_, { timeout: 20_000 }).toBe(300);
});

test('à son tour, une touche suffit : ni souris, ni menu à parcourir', async ({ page }) => {
  await open(page, 'seed=1&ap=9&open=slash');
  await begin(page);
  const status = () => page.evaluate(() => (window as any).requiem.session().combat.state.status as string);
  const last = () => page.evaluate(() => (window as any).ordered as string | undefined);
  await page.evaluate(() => (window as any).requiem.session().combat.on((e: any) => { if (e.type === 'heroAction') (window as any).ordered = e.command.type; }));
  await expect(page.locator('.menu kbd').first()).toHaveText('F');
  await page.keyboard.press('KeyE');
  await expect.poll(last).toBe('skill');
  await expect.poll(status, { timeout: 30_000 }).toBe('hero');
  // Un appui de parade en retard, juste au début du tour, ne doit pas partir en attaque.
  await page.evaluate(() => {
    (window as any).ordered = undefined;
    const { combat } = (window as any).requiem.session();
    combat.on((e: any) => { if (e.type === 'turn' && e.actor !== 'boss') window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', bubbles: true })); });
  });
  await page.keyboard.press('KeyQ');
  await expect.poll(last).toBe('ultimate');
  await page.evaluate(() => ((window as any).ordered = undefined));
  await expect.poll(status, { timeout: 60_000 }).toBe('hero');
  await page.waitForTimeout(500);
  expect(await last()).toBeUndefined();
  await page.keyboard.press('KeyF');
  await expect.poll(last).toBe('attack');
});
test('passer l’ouverture en appuyant plusieurs fois ne lance pas une attaque', async ({ page }) => {
  await open(page, 'seed=1&intro=1');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Le Veilleur' })).toBeVisible();
  await page.evaluate(() => {
    for (let i = 0; i < 3; i++) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', bubbles: true }));
  });
  await expect(page.getByRole('navigation', { name: 'Actions' })).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as any).requiem.session().combat.state.status)).toBe('hero');
});
