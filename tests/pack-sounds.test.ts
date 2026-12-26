import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { describe as about, FOLDERS, SOUNDS } from '../scripts/sounds.list.mjs';
import { SOUND_FILES } from '../src/audio/audio';
import { THEMES } from '../src/audio/themes';
import { MAP_SOUNDS } from '../src/map/sound';

const files = readdirSync('public/audio').filter(f => f.endsWith('.ogg')).map(f => f.slice(0, -4));

test('chaque son du jeu a son dossier et son nom dans le pack', () => {
  expect(files.filter(name => !about(name))).toEqual([]);
  expect(files.filter(name => !(about(name)!.folder in FOLDERS))).toEqual([]);
});
test('aucune ligne du pack ne parle d’un son disparu', () => {
  const bases = new Set(files.map(name => (SOUNDS[name] ? name : name.replace(/-?\d+$/, ''))));
  expect(Object.keys(SOUNDS).filter(name => !bases.has(name))).toEqual([]);
});
test('aucun fichier de la ville ne traîne sans servir', () => {
  const used = new Set([...MAP_SOUNDS, ...SOUND_FILES, ...Object.values(THEMES).flatMap(t => t.layers)]);
  expect(files.filter(name => name.startsWith('m-') && !used.has(name))).toEqual([]);
});
test('chaque enregistrement gardé dit d’où il vient', () => {
  const sources = readFileSync('art/sounds/SOURCES.md', 'utf8');
  expect(readdirSync('art/sounds').filter(f => f.endsWith('.mp3') && !sources.includes(`\`${f.slice(0, -4)}\``))).toEqual([]);
  // La licence MIT demande que sa mention accompagne le jeu.
  expect(readFileSync('CREDITS.md', 'utf8')).toContain('Copyright (c) 2026 Leon Lin');
});
