// Range tous les sons du jeu dans des dossiers au nom clair, avec un « Tout écouter » par dossier et les musiques entières.
// Usage : node scripts/pack-sounds.mjs dossier-de-sortie   (ffmpeg doit être installé). Le catalogue est dans `sounds.list.mjs`.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { describe, FOLDERS } from './sounds.list.mjs';

const RATE = 44100, AUDIO = 'public/audio';
const [to] = process.argv.slice(2);
if (!to) throw new Error('Donner le dossier de sortie.');
const decode = path => {
  const run = spawnSync('ffmpeg', ['-loglevel', 'error', '-i', path, '-f', 'f32le', '-ar', RATE, '-ac', 2, 'pipe:1'], { maxBuffer: 1 << 30 });
  if (run.status !== 0) throw new Error(`${path} : ${run.stderr}`);
  return new Float32Array(run.stdout.buffer.slice(run.stdout.byteOffset, run.stdout.byteOffset + run.stdout.byteLength));
};
const encode = (path, pcm) => {
  const run = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', RATE, '-ac', 2, '-i', 'pipe:0', '-c:a', 'libmp3lame', '-q:a', 3, path], { input: Buffer.from(pcm.buffer) });
  if (run.status !== 0) throw new Error(`${path} : ${run.stderr}`);
};
const fade = (x, seconds) => { const n = Math.min(x.length / 2, seconds * RATE); for (let i = 0; i < n; i++) { x[x.length - 2 - i * 2] *= i / n; x[x.length - 1 - i * 2] *= i / n; } return x; };
/** Bout à bout, tous à la même force : dans le jeu, un pas est bien plus faible qu'une grille. `gap` : le silence entre deux, en secondes. */
function lineUp(paths, { longest = 12, gap = 0.5 } = {}) {
  const parts = paths.map(path => {
    let x = decode(path);
    if (x.length > longest * RATE * 2) x = fade(x.slice(0, longest * RATE * 2), 1.5);
    let top = 1e-6;
    for (const v of x) top = Math.max(top, Math.abs(v));
    return x.map(v => (v / top) * 0.7);
  });
  const out = new Float32Array(parts.reduce((sum, x) => sum + x.length + Math.round(gap * RATE) * 2, 0));
  let at = 0;
  for (const x of parts) { out.set(x, at); at += x.length + Math.round(gap * RATE) * 2; }
  return out;
}
/** Plusieurs couches jouées ensemble, deux tours, puis un fondu. */
const mixDown = (layers, levels) => {
  const parts = layers.map(name => decode(`${AUDIO}/${name}.ogg`)), length = parts[0].length, out = new Float32Array(length * 2);
  let top = 1e-6;
  for (let i = 0; i < out.length; i++) { for (let k = 0; k < parts.length; k++) out[i] += (parts[k][i % length] ?? 0) * levels[k]; top = Math.max(top, Math.abs(out[i])); }
  return fade(out.map(v => (v / top) * 0.85), 5);
};
/** Les mêmes volumes que dans `src/audio/themes.ts`, au moment le plus plein du morceau. */
const SONGS = [
  ['Les quais', ['t-quays', 't-quays-song'], [0.72, 0.52]], ['La ville', ['t-city', 't-city-song'], [1, 0.52]], ['Les jardins', ['t-gardens', 't-gardens-song'], [0.72, 0.55]],
  ['Combat en ville', ['t-blades', 't-blades-high'], [0.81, 0.75]], ['Combat parmi les tombes', ['t-waltz', 't-waltz-high'], [0.9, 0.72]], ['Le Veilleur', ['music0', 'music1', 'music2'], [0.55, 0.75, 0.7]],
];

const byFolder = new Map(Object.keys(FOLDERS).map(id => [id, []]));
for (const file of readdirSync(AUDIO).filter(f => f.endsWith('.ogg')).map(f => f.slice(0, -4)).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }))) {
  const line = describe(file);
  if (!line) throw new Error(`${file} n'est pas dans sounds.list.mjs`);
  byFolder.get(line.folder).push({ file, ...line });
}
const list = [];
for (const [id, sounds] of byFolder) {
  const folder = `${to}/${FOLDERS[id]}`;
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  list.push('', FOLDERS[id]);
  for (const { file, label, version } of sounds) {
    const versions = sounds.some(s => s.label === label && s.file !== file), name = `${label}${versions ? ` ${version || 1}` : ''} (${file})`;
    copyFileSync(`${AUDIO}/${file}.ogg`, `${folder}/${name}.ogg`);
    list.push(`   ${name}`);
  }
  if (id !== 'musique') encode(`${folder}/00 Tout écouter.mp3`, lineUp(sounds.map(s => `${AUDIO}/${s.file}.ogg`), id === 'lieux' ? { longest: 14, gap: 0.8 } : { gap: 0.35 }));
}
mkdirSync(`${to}/${FOLDERS.musique}/Morceaux entiers`, { recursive: true });
for (const [name, layers, levels] of SONGS) encode(`${to}/${FOLDERS.musique}/Morceaux entiers/${name}.mp3`, mixDown(layers, levels));
writeFileSync(`${to}/Liste des sons.txt`, `﻿Tous les sons du jeu, dossier par dossier. Entre parenthèses, le nom du fichier dans le jeu.\r\n${list.join('\r\n')}\r\n`);
console.log([...byFolder].map(([id, s]) => `${FOLDERS[id]} : ${s.length}`).join('\n'));
