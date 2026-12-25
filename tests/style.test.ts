import { readFileSync, statSync } from 'node:fs';
import { expect, test } from 'vitest';

const css = readFileSync('src/ui/style.css', 'utf8');
const skins = [...css.matchAll(/url\('(\.\/skins\/[^']+)'\)/g)].map(found => found[1]!);

test('les images des menus voyagent dans la feuille : la page emballée ne peut rien aller chercher', () => {
  expect(skins).toHaveLength(3);
  for (const skin of skins) expect(skin).toMatch(/\?inline$/);
});

test('elles restent légères', () => {
  const bytes = skins.reduce((sum, skin) => sum + statSync(`src/ui/${skin.replace('?inline', '')}`).size, 0);
  expect(bytes).toBeLessThan(64 * 1024);
});

test('la souris ne se voit que dans les menus : chaque menu le dit, et rien d’autre ne touche au curseur', () => {
  const read = (file: string) => readFileSync(file, 'utf8');
  for (const file of ['map.html', 'src/ui/screens.tsx']) for (const [tag] of read(file).matchAll(/<\w+[^>]*role="dialog"[^>]*>/g)) expect(tag, file).toContain('data-menu');
  for (const name of ['id="veil"', 'screen title', 'tuning board']) expect([read('map.html'), read('src/ui/screens.tsx'), read('src/ui/Tuning.tsx')].some(text => new RegExp(`<\\w+[^>]*${name}[^>]*data-menu`).test(text)), name).toBe(true);
  expect(read('src/prologue/prologue.ts')).toContain("box.dataset.menu = ''");
  expect(css).toMatch(/:root:not\(:has\(\[data-menu\]:not\(\[hidden\], \.clear\)\)\) \* \{ cursor: none !important; \}/);
  for (const file of ['src/map/view.ts', 'src/map/main.ts', 'src/game.ts']) expect(read(file), file).not.toContain('style.cursor');
});
