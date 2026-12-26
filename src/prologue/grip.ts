/** Une touche qu'on garde appuyée : tenir une patte collée, soulever une poutre, retirer sa manche. F, Espace, Entrée, un bouton de la manette, ou le doigt. */
export interface Grip {
  readonly held: boolean;
  /** Le doigt est sur l'invite, ou l'a quittée. */
  touch(on: boolean): void;
  clear(): void;
  dispose(): void;
}

const KEYS = new Set(['KeyF', 'Space', 'Enter', 'NumpadEnter']);
/** A et RB : les boutons qui agissent aussi d'un simple appui. */
const BUTTONS = [0, 5];

export function createGrip(target: Window): Grip {
  const down = new Set<string>(), listening = new AbortController(), { signal } = listening;
  let finger = false;
  const clear = () => { down.clear(); finger = false; };
  target.addEventListener('keydown', ({ code }) => { if (KEYS.has(code)) down.add(code); }, { signal });
  target.addEventListener('keyup', ({ code }) => { down.delete(code); }, { signal });
  target.addEventListener('blur', clear, { signal });
  return {
    get held() {
      if (finger || down.size > 0) return true;
      const pad = target.navigator.getGamepads?.()[0];
      return pad ? BUTTONS.some(index => pad.buttons[index]?.pressed) : false;
    },
    touch(on) {
      finger = on;
    },
    clear,
    dispose: () => listening.abort(),
  };
}
