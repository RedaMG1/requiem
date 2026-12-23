import type { DefenseKind } from '../core/types';

/** `pause` bascule la pause ; `suspend` la force quand le joueur quitte la page. */
export type GameAction = DefenseKind | 'up' | 'down' | 'confirm' | 'back' | 'pause' | 'suspend' | 'tuning';

export interface TimedAction {
  action: GameAction;
  realMs: number;
}

export interface Input {
  /** Rend et vide les actions reçues depuis le dernier appel. */
  drain(): TimedAction[];
  dispose(): void;
}

/** Touches physiques : F, D et Espace sont au même endroit en AZERTY et en QWERTY. */
const KEYS: Record<string, GameAction[]> = {
  KeyF: ['parry'],
  KeyD: ['dodge'],
  Space: ['jump'],
  ArrowUp: ['up'],
  ArrowDown: ['down'],
  Enter: ['confirm'],
  NumpadEnter: ['confirm'],
  Backspace: ['back'],
  Escape: ['pause'],
  KeyT: ['tuning'],
};

/** Manette standard : A, B, RB, Start, croix haut et bas. */
const BUTTONS: [index: number, actions: GameAction[]][] = [
  [0, ['jump', 'confirm']],
  [1, ['dodge', 'back']],
  [5, ['parry']],
  [9, ['pause']],
  [12, ['up']],
  [13, ['down']],
];

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || target.matches('input:not([type=checkbox]), textarea, select'));

export function createInput(target: Window): Input {
  let queue: TimedAction[] = [];
  const held = new Set<number>();
  const listening = new AbortController();
  const { signal } = listening;

  const push = (actions: readonly GameAction[], realMs: number) => {
    for (const action of actions) queue.push({ action, realMs });
  };

  target.addEventListener(
    'keydown',
    event => {
      const actions = KEYS[event.code];
      if (!actions || event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
      event.preventDefault();
      if (!event.repeat) push(actions, event.timeStamp);
    },
    { signal },
  );
  const suspend = () => push(['suspend'], performance.now());
  target.addEventListener('blur', suspend, { signal });
  target.document.addEventListener(
    'visibilitychange',
    () => {
      if (target.document.visibilityState === 'hidden') suspend();
    },
    { signal },
  );

  const readGamepads = () => {
    const pads = target.navigator.getGamepads?.() ?? [];
    const pressed = (index: number) => pads.some(pad => pad?.connected && pad.buttons[index]?.pressed);
    for (const [index, actions] of BUTTONS) {
      if (!pressed(index)) held.delete(index);
      else if (!held.has(index)) {
        held.add(index);
        push(actions, performance.now());
      }
    }
  };

  return {
    drain() {
      if (!signal.aborted) readGamepads();
      const actions = queue;
      queue = [];
      return actions;
    },
    dispose() {
      listening.abort();
      queue = [];
    },
  };
}
