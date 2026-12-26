import { smoothDamp, type Spring } from './smooth';

const CALM = 9;
/** Radians par point de souris, à sensibilité 1. Le même réglage de base que la plupart des jeux d'action. */
const MOUSE = 0.0021;
const PITCH = { low: -0.3, high: 0.95, start: 0.13 };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * Regard du joueur. À la souris : on clique une fois, puis on bouge la souris, sans rien tenir.
 * Si la page n'a pas le droit de capturer la souris, le regard suit quand même le curseur, et continue de tourner au bord de l'écran.
 */
export function createView(canvas: HTMLCanvasElement, touch: boolean) {
  const yaw: Spring = { value: 0, speed: 0 }, pitch: Spring = { value: PITCH.start, speed: 0 }, zoom: Spring = { value: 1, speed: 0 };
  let toYaw = 0, toPitch = PITCH.start, toZoom = 1, still = CALM, sensitivity = 1;
  let mode: 'none' | 'locked' | 'free' = 'none', finger: number | null = null, fx = 0, fy = 0, edgeX = 0, edgeY = 0, asked = 0;
  const listeners = new Set<(on: boolean) => void>(), listening = new AbortController(), { signal } = listening;
  try { sensitivity = clamp(Number(localStorage.getItem('requiem-souris')) || 1, 0.3, 2.5); } catch { /* pas de mémoire ici : réglage de base */ }
  const add = (dx: number, dy: number) => { toYaw -= dx; toPitch = clamp(toPitch + dy, PITCH.low, PITCH.high); still = 0; };
  const enter = (next: typeof mode) => { if (next === mode) return; mode = next; for (const tell of listeners) tell(next !== 'none'); };
  const free = () => { if (mode === 'none' && document.pointerLockElement !== canvas) enter('free'); };

  document.addEventListener('pointerlockchange', () => enter(document.pointerLockElement === canvas ? 'locked' : 'none'), { signal });
  document.addEventListener('pointerlockerror', free, { signal });
  document.addEventListener('mousemove', e => {
    if (mode === 'none') return;
    // Certains navigateurs envoient parfois un bond énorme : ce n'est pas la main du joueur.
    if (Math.abs(e.movementX) > 350 || Math.abs(e.movementY) > 350) return;
    add(e.movementX * MOUSE * sensitivity, e.movementY * MOUSE * sensitivity * 0.85);
    if (mode !== 'free') return;
    const x = e.clientX / innerWidth, y = e.clientY / innerHeight, side = (v: number) => (v < 0.06 ? (v - 0.06) / 0.06 : v > 0.94 ? (v - 0.94) / 0.06 : 0);
    edgeX = side(x); edgeY = side(y);
  }, { signal });
  document.addEventListener('mouseleave', () => { edgeX = edgeY = 0; }, { signal });
  addEventListener('keydown', e => { if (e.code === 'Escape' && mode === 'free') enter('none'); }, { signal });
  addEventListener('blur', () => { if (mode === 'free') enter('none'); }, { signal });
  canvas.addEventListener('wheel', e => { if (mode === 'none') return; e.preventDefault(); toZoom = clamp(toZoom * Math.exp(e.deltaY * 0.0009), 0.72, 1.45); }, { passive: false, signal });

  return {
    get yaw() { return yaw.value; },
    get pitch() { return pitch.value; },
    get zoom() { return zoom.value; },
    get mode() { return mode; },
    get sensitivity() { return sensitivity; },
    set sensitivity(v: number) { sensitivity = v; try { localStorage.setItem('requiem-souris', String(v)); } catch { /* sans mémoire, il vaut pour cette partie */ } },
    onChange(tell: (on: boolean) => void) { listeners.add(tell); },
    /** À appeler depuis un clic : le navigateur l'exige. */
    async capture() {
      if (touch || mode !== 'none') return;
      const mine = ++asked;
      try { await canvas.requestPointerLock?.({ unadjustedMovement: true }); } catch (error) {
        // Sans accélération, ce n'est pas possible partout : on redemande la capture simple, puis on s'en passe.
        if ((error as Error).name === 'NotSupportedError') try { await canvas.requestPointerLock(); } catch { free(); } else free();
      }
      setTimeout(() => { if (mine === asked) free(); }, 350);
    },
    /** Rend la souris au joueur, pour qu'il réponde à une question. Personne n'est prévenu : ce n'est pas une pause. */
    release() {
      asked++;
      if (mode === 'none') return;
      mode = 'none';
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    },
    dispose() { this.release(); listeners.clear(); listening.abort(); },
    grab(e: PointerEvent) { if (finger !== null) return; finger = e.pointerId; fx = e.clientX; fy = e.clientY; },
    drag(e: PointerEvent) {
      if (e.pointerId !== finger) return;
      const k = 3.1 / Math.min(innerWidth, 900) * sensitivity;
      add((e.clientX - fx) * k, (e.clientY - fy) * k * 0.7); fx = e.clientX; fy = e.clientY;
    },
    drop(e: PointerEvent) { if (e.pointerId === finger) finger = null; },
    spin(dx: number, dy: number) { if (dx || dy) add(dx, dy); },
    /** La caméra revient doucement derrière elle, mais jamais contre la main du joueur, et jamais à la souris. */
    trail(step: number) { if (mode === 'none' && still > 1.4) toYaw += step * Math.min(1, (still - 1.4) / 1.2); },
    /** Un petit mouvement de caméra pendant un geste. Dès que le joueur regarde ailleurs, elle le laisse faire. */
    drift(step: number) { if (still > 0.35) toYaw += step; },
    look(y: number, p: number) { toYaw = yaw.value = y; toPitch = pitch.value = p; yaw.speed = pitch.speed = 0; },
    reset() { this.look(0, PITCH.start); toZoom = 1; still = CALM; },
    update(dt: number) {
      still += dt;
      if (mode === 'free' && (edgeX || edgeY)) add(edgeX * dt * 2.6 * sensitivity, edgeY * dt * 1.1 * sensitivity);
      // Un lissage très court : il efface le grain de la souris sans qu'on sente un retard.
      const time = finger !== null || touch ? 0.055 : 0.03;
      smoothDamp(yaw, toYaw, time, dt); smoothDamp(pitch, toPitch, time, dt); smoothDamp(zoom, toZoom, 0.16, dt);
    },
  };
}
