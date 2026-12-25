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
