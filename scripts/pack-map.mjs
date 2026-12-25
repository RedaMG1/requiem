// Emballe modèles, images et sons dans un seul fichier de code, pour les hébergeurs qui refusent .glb et .ogg.
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
const OUT = 'dist-map', files = {};
for (const dir of ['assets', 'audio', 'textures']) for (const n of readdirSync(`${OUT}/${dir}`)) if (/\.(glb|ogg|webp)$/.test(n)) { files[`${dir}/${n}`] = readFileSync(`${OUT}/${dir}/${n}`).toString('base64'); rmSync(`${OUT}/${dir}/${n}`); }
for (const n of readdirSync(`${OUT}/assets`)) if (n.endsWith('.woff')) rmSync(`${OUT}/assets/${n}`);
for (const dir of ['audio', 'textures']) rmSync(`${OUT}/${dir}`, { recursive: true });
writeFileSync(`${OUT}/files.js`, `globalThis.requiemFiles={${Object.entries(files).map(([k, v]) => `${JSON.stringify(k)}:"${v}"`).join(',\n')}};\n`);
writeFileSync(`${OUT}/index.html`, readFileSync(`${OUT}/map.html`, 'utf8').replace('<script type="module"', '<script defer src="./files.js"></script>\n    <script type="module"').replaceAll(' crossorigin', ''));
rmSync(`${OUT}/map.html`);
console.log(Object.keys(files).length, 'fichiers emballés,', (statSync(`${OUT}/files.js`).size / 1048576).toFixed(1), 'Mo');
