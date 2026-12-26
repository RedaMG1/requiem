import type { createView } from './view';

/** Touches physiques : ZQSD sur un clavier français, WASD ailleurs, ou les flèches. */
const KEYS: Record<string, string> = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run' };
/** Course du pouce, du centre au bord de la manette dessinée, en points d'écran. */
const THROW = 52;

/** Où le joueur veut aller, dans le repère de la caméra : `x` vers la droite, `y` devant. `amount` : de 0 à 1. */
export interface Push { x: number; y: number; run: boolean; amount: number }

export interface Drive {
  /** Touches tenues : `u`, `d`, `l`, `r`, `run`. */
  readonly keys: Set<string>;
  read(dt: number): Push;
  /** Oublie tout ce qui est tenu. */
  clear(): void;
  dispose(): void;
}

/**
 * La marche, au clavier, au pouce ou à la manette, la même en ville et dans le prologue. Pouce gauche pour marcher, pouce droit pour regarder.
 * `active` : le joueur dirige en ce moment. `click` : le bouton de la souris, une fois qu'elle est capturée. `pad` : ce que fait un bouton de la manette, par son numéro, au moment de l'appui.
 */
export function createDrive(canvas: HTMLElement, box: HTMLElement, view: ReturnType<typeof createView>, { active, click, pad: actions = {} }: { active(): boolean; click?(): void; pad?: Record<number, () => void> }): Drive {
  const keys = new Set<string>(), knob = box.firstElementChild as HTMLElement, listening = new AbortController(), { signal } = listening;
  const push: Push = { x: 0, y: 0, run: false, amount: 0 };
  const buttons = Object.keys(actions).map(Number), down = new Set<number>();
  let thumb: number | null = null, ox = 0, oy = 0, sx = 0, sy = 0;
  const letGo = () => { thumb = null; sx = sy = 0; knob.style.transform = ''; box.style.cssText = ''; };
  const clear = () => { keys.clear(); letGo(); };

  addEventListener('keydown', e => { const k = KEYS[e.code]; if (!k) return; keys.add(k); e.preventDefault(); }, { signal });
  addEventListener('keyup', e => { const k = KEYS[e.code]; if (k) keys.delete(k); }, { signal });
  addEventListener('blur', clear, { signal });
  canvas.addEventListener('pointerdown', e => {
    if (!active()) return;
    // Souris capturée : le clic gauche agit, comme dans tous les jeux d'action.
    if (e.pointerType === 'mouse') { if (e.button === 0 && view.mode !== 'none') click?.(); return; }
    canvas.setPointerCapture(e.pointerId);
    if (e.clientX < innerWidth * 0.5 && thumb === null) { thumb = e.pointerId; ox = e.clientX; oy = e.clientY; box.style.cssText = `left:${ox - 62}px;top:${oy - 62}px;bottom:auto`; }
    else view.grab(e);
  }, { signal });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== thumb) return view.drag(e);
    const x = (e.clientX - ox) / THROW, y = (e.clientY - oy) / THROW, n = Math.max(1, Math.hypot(x, y));
    sx = x / n; sy = y / n;
    knob.style.transform = `translate(${sx * 39}px,${sy * 39}px)`;
  }, { signal });
  for (const name of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(name, e => { if (e.pointerId === thumb) letGo(); view.drop(e); }, { signal });

  const dead = (v = 0) => (Math.abs(v) > 0.16 ? (v - Math.sign(v) * 0.16) / 0.84 : 0);
  return {
    keys, clear,
    read(dt) {
      push.x = sx + (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0);
      push.y = -sy + (keys.has('u') ? 1 : 0) - (keys.has('d') ? 1 : 0);
      push.run = keys.has('run');
      const pad = navigator.getGamepads?.()[0];
      if (pad) {
        push.x += dead(pad.axes[0]); push.y -= dead(pad.axes[1]);
        view.spin(dead(pad.axes[2]) * dt * 2.7, dead(pad.axes[3]) * dt * 1.7);
        push.run ||= Boolean(pad.buttons[7]?.pressed || pad.buttons[10]?.pressed);
        for (const index of buttons) {
          if (!pad.buttons[index]?.pressed) down.delete(index);
          else if (!down.has(index)) { down.add(index); if (active()) actions[index]!(); }
        }
      }
      push.amount = Math.min(1, Math.hypot(push.x, push.y));
      if (push.amount < 0.1) push.amount = 0;
      if (thumb !== null && push.amount > 0.9) push.run = true;
      return push;
    },
    dispose() { clear(); listening.abort(); },
  };
}
