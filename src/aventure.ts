import '@fontsource/im-fell-english/latin-400.css';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import './ui/style.css';
import { Engine } from '@babylonjs/core/Engines/engine';
import { Effect } from '@babylonjs/core/Materials/effect';
import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression';
import '@babylonjs/loaders/glTF/2.0';
import { quietMouse } from './input/mouse';
import { createMap } from './map/main';
import { createPrologue, type SceneId } from './prologue/prologue';
import { createSaves } from './saves';

/** La page de l'aventure : l'écran titre, le prologue, puis la carte et ses combats. Un seul moteur pour tout. */

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('view');
const veil = $('veil');
const hint = $('hint');
const [go, other] = [$<HTMLButtonElement>('go'), $<HTMLButtonElement>('other')];

/** Ce qui occupe l'écran en ce moment. */
interface Part {
  frame(now: number): void;
  sleep(on: boolean): void;
  resize(): void;
}
let part: Part | null = null;

const touch = matchMedia('(pointer: coarse)').matches;
document.body.classList.toggle('touch', touch);
quietMouse(window);
const saves = createSaves(localStorageOrNothing());
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const options = () => saves.options(reduced);
/** Pour essayer un morceau tout de suite : `?carte`, ou `?scene=night`. */
const asked = new URLSearchParams(location.search);

/** Un écran où l'on choisit d'entrer. Rend le bouton choisi. */
const choose = (text: string, main: string, second?: string) =>
  new Promise<'main' | 'second'>(done => {
    hint.textContent = text;
    go.textContent = main;
    go.hidden = false;
    other.hidden = second === undefined;
    if (second) other.textContent = second;
    if (!touch) go.focus({ preventScroll: true });
    const pick = (which: 'main' | 'second') => () => {
      go.hidden = other.hidden = true;
      go.onclick = other.onclick = null;
      done(which);
    };
    go.onclick = pick('main');
    other.onclick = pick('second');
  });

async function run() {
  const engine = new Engine(canvas, false, { powerPreference: 'high-performance', audioEngine: false });
  const sharp = 1 / Math.min(devicePixelRatio || 1, touch ? 1.35 : 1.5);
  engine.setHardwareScalingLevel(sharp);
  MeshoptCompression.Configuration.decoder.url = `${import.meta.env.BASE_URL}lib/meshopt_decoder.js`;
  Effect.PersistentMode = true;
  engine.runRenderLoop(() => part?.frame(performance.now()));
  let resizing: ReturnType<typeof setTimeout>;
  new ResizeObserver(() => {
    clearTimeout(resizing);
    // Chaque changement de taille refait toutes les images intermédiaires : on attend que la fenêtre ne bouge plus.
    resizing = setTimeout(() => {
      engine.resize();
      part?.resize();
    }, 120);
  }).observe(canvas);
  document.addEventListener('visibilitychange', () => part?.sleep(document.hidden));

  const scene = asked.get('scene') as SceneId | null;
  const known = saves.story();
  let straight = asked.has('carte');
  if (!straight) {
    // Le jeu commence en ville, sans même charger le prologue : Reda l'a mis de côté le 26/12, le temps de travailler le reste. Il se voit sur demande.
    if (!scene) straight = (await choose(known ? 'Tu es en route vers la cathédrale.' : 'Mets le son.', known ? 'Continuer' : 'Commencer', known ? 'Revoir le prologue' : 'Voir le prologue')) === 'main';
    if (!straight) await tellPrologue(engine, scene);
  }
  await enterMap(engine, sharp, straight);
}

async function tellPrologue(engine: Engine, from: SceneId | null) {
  hint.textContent = 'La maison s’éveille…';
  const prologue = await createPrologue(canvas, engine, $('story'), $('stick'), options);
  if (import.meta.env.MODE === 'test') Object.assign(window, { prologue, engine });
  document.body.dataset.ready = 'prologue';
  const pick = await choose(touch ? 'Mets le son. Pouce gauche pour marcher, à fond pour courir. Pouce droit pour regarder.' : 'Mets le son. ZQSD ou les flèches pour marcher, Maj pour courir, la souris pour regarder.', 'Commencer', saves.story() || from ? undefined : 'Passer le prologue');
  if (pick === 'main') {
    prologue.unlock();
    veil.classList.add('clear');
    part = prologue;
    canvas.focus();
    saves.keepStory(await prologue.play(from ?? 'horse'));
    part = null;
  }
  // Le titre du prologue est encore à l'écran : le voile prend sa place, au même endroit, pendant que la ville se prépare.
  veil.classList.add('card', 'now');
  veil.classList.remove('clear');
  hint.textContent = '';
  await new Promise(done => setTimeout(done, 60));
  prologue.dispose();
  delete document.body.dataset.ready;
}

async function enterMap(engine: Engine, sharp: number, plain: boolean) {
  if (plain) hint.textContent = 'La ville s’éveille…';
  const map = await createMap(engine, {
    touch, sharp,
    tell: (text: string) => {
      if (plain) hint.textContent = text;
    },
    ended: () => {
      veil.classList.remove('clear', 'now', 'card');
      void choose('Le Veilleur est tombé, et le jour entre dans la nef. L’essai s’arrête ici.', 'Recommencer').then(() => {
        veil.classList.add('clear');
        map.begin(!options().sound);
      });
    },
  });
  document.body.dataset.ready = 'yes';
  part = map;
  await choose(plain ? (touch ? 'Pouce gauche pour marcher, pouce droit pour regarder.' : 'ZQSD ou flèches pour marcher, la souris pour regarder.') : '', plain ? 'Entrer' : 'Continuer');
  veil.classList.remove('now');
  veil.classList.add('clear');
  map.begin(!options().sound);
}

/** Certains navigateurs refusent même de nommer le stockage. */
function localStorageOrNothing(): Pick<Storage, 'getItem' | 'setItem'> {
  try {
    return localStorage;
  } catch {
    return { getItem: () => null, setItem: () => {} };
  }
}

run().catch((error: unknown) => {
  console.error(error);
  veil.classList.remove('clear');
  hint.textContent = 'Le jeu n’a pas pu s’afficher sur cet appareil.';
});
