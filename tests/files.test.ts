import { afterEach, expect, test, vi } from 'vitest';
import { readFile } from '../src/files';

afterEach(() => {
  delete globalThis.requiemFiles;
  vi.unstubAllGlobals();
});

test('un fichier emballé est lu sans réseau', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  globalThis.requiemFiles = { 'audio/hit.ogg': btoa('\x00\x01\xff') };
  expect([...(await readFile('audio/hit.ogg'))]).toEqual([0, 1, 255]);
  expect(fetch).not.toHaveBeenCalled();
});
test('sinon il est téléchargé', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array([7, 8]))));
  expect([...(await readFile('assets/mage.glb'))]).toEqual([7, 8]);
});
test('un fichier absent donne une erreur qui le nomme', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
  await expect(readFile('assets/boss.glb')).rejects.toThrow('assets/boss.glb : 404');
});
