import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const OUT = 'dist-map', files = {};
for (const f of ['assets/duelist.glb', 'audio/music0.ogg']) files[f] = readFileSync(`${OUT}/${f}`).toString('base64');
for (const n of readdirSync(`${OUT}/assets`)) if (/\.(glb|woff)$/.test(n)) rmSync(`${OUT}/assets/${n}`);
rmSync(`${OUT}/audio`, { recursive: true });
writeFileSync(`${OUT}/files.js`, `globalThis.requiemFiles={${Object.entries(files).map(([k, v]) => `${JSON.stringify(k)}:"${v}"`).join(',\n')}};\n`);
writeFileSync(`${OUT}/index.html`, readFileSync(`${OUT}/map.html`, 'utf8').replace('<script type="module"', '<script defer src="./files.js"></script>\n    <script type="module"').replaceAll(' crossorigin', ''));
rmSync(`${OUT}/map.html`);
