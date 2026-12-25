// Emballe modèles, images et sons dans un seul fichier de code, pour les hébergeurs qui refusent .glb et .ogg.
// Usage : npm run build:share
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'dist-share';
const files = {};
for (const dir of ['assets', 'audio', 'textures']) {
  for (const name of readdirSync(join(OUT, dir))) {
    if (!/\.(glb|ogg|webp)$/.test(name)) continue;
    const path = `${dir}/${name}`;
    files[path] = readFileSync(join(OUT, path)).toString('base64');
    rmSync(join(OUT, path));
  }
}
for (const dir of ['audio', 'textures']) rmSync(join(OUT, dir), { recursive: true });
// Toutes les cibles lisent le woff2 : l'ancien format ne ferait qu'alourdir le dossier.
for (const name of readdirSync(join(OUT, 'assets'))) if (name.endsWith('.woff')) rmSync(join(OUT, 'assets', name));

const entries = Object.entries(files).map(([path, data]) => `${JSON.stringify(path)}:"${data}"`);
writeFileSync(join(OUT, 'files.js'), `globalThis.requiemFiles={\n${entries.join(',\n')}\n};\n`);
const page = join(OUT, 'index.html');
writeFileSync(page, readFileSync(page, 'utf8').replace('<script type="module"', '<script defer src="./files.js"></script>\n    <script type="module"').replaceAll(' crossorigin', ''));
console.log(`${entries.length} fichiers emballés, ${(statSync(join(OUT, 'files.js')).size / 1048576).toFixed(1)} Mo`);
