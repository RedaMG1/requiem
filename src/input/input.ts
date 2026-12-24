import type { DefenseKind } from '../core/types';

/** `pause` bascule la pause ; `suspend` la force quand le joueur quitte la page. */
export type GameAction = DefenseKind | 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back' | 'pause' | 'suspend' | 'tuning' | 'tap';

export type Device = 'keyboard' | 'gamepad' | 'touch';

export interface TimedAction {
  action: GameAction;
  realMs: number;
}

export interface Input {
  /** Rend et vide les actions reçues depuis le dernier appel. */
  drain(): TimedAction[];
  /** Dernier appareil utilisé. */
  readonly device: Device;
  dispose(): void;
}

export interface InputOptions {
  /** Appareil supposé avant le premier appui. */
  device?: Device;
  /** Appelé dès qu'une action arrive, pour répondre sans attendre la prochaine image. */
  wake?: () => void;
  /** Zone dont un clic ou un toucher compte comme une action : la scène, sans l'interface. */
  surface?: HTMLElement;
  /** Vrai devant un menu à boutons, faux en plein combat, où toutes les touches sont au jeu. */
  menus?: () => boolean;
}

/** Touches physiques : F, D et Espace sont au même endroit en AZERTY et en QWERTY. */
const KEYS: Record<string, GameAction[]> = {
  KeyF: ['parry'],
  KeyD: ['dodge'],
  Space: ['jump'],
  ArrowUp: ['up'],
  ArrowDown: ['down'],
  ArrowLeft: ['left'],
  ArrowRight: ['right'],
  Enter: ['confirm'],
  NumpadEnter: ['confirm'],
  Backspace: ['back'],
  Escape: ['pause'],
  KeyT: ['tuning'],
};

/** Manette standard : A, B, RB, Start, croix. */
const BUTTONS: [index: number, actions: GameAction[]][] = [
  [0, ['jump', 'confirm']],
  [1, ['dodge', 'back']],
  [5, ['parry']],
  [9, ['pause']],
  [12, ['up']],
  [13, ['down']],
  [14, ['left']],
  [15, ['right']],
];

/** Au-delà, l'heure donnée par la manette n'est pas celle de cet appui. */
const PAD_MAX_AGE_MS = 60;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || target.matches('input:not([type=checkbox], [type=radio], [type=range]), textarea, select'));

/** Un curseur choisi au clavier se règle avec les flèches. */
const isSliding = (target: EventTarget | null, code: string) =>
  code.startsWith('Arrow') && target instanceof HTMLElement && target.matches('input[type=range]');

/** Entrée active un bouton choisi, Espace aussi, et coche une case. */
const activates = (target: EventTarget | null, code: string) =>
  target instanceof HTMLElement &&
  ((code === 'Space' && target.matches('button, input[type=checkbox], input[type=radio]')) || (code.endsWith('Enter') && target.matches('button')));

export function createInput(target: Window, { wake, surface, menus = () => false, device: guess = 'keyboard' }: InputOptions = {}): Input {
  let queue: TimedAction[] = [];
  const held = new Set<number>();
  const listening = new AbortController();
  const { signal } = listening;
  let device: Device = guess;

  const push = (actions: readonly GameAction[], realMs: number) => {
    for (const action of actions) queue.push({ action, realMs });
  };

  target.addEventListener(
    'keydown',
    event => {
      const actions = KEYS[event.code];
      if (!actions || event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target) || isSliding(event.target, event.code)) return;
      if (menus() && activates(event.target, event.code)) return;
      event.preventDefault();
      device = 'keyboard';
      if (event.repeat) return;
      push(actions, event.timeStamp);
      wake?.();
    },
    { signal },
  );
  target.addEventListener(
    'pointerdown',
    event => {
      if (event.pointerType === 'touch') device = 'touch';
      if (!surface || event.target !== surface) return;
      push(['tap'], event.timeStamp);
      wake?.();
    },
    { signal },
  );
  const suspend = () => {
    push(['suspend'], performance.now());
    wake?.();
  };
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
    const holder = (index: number) => pads.find(pad => pad?.connected && pad.buttons[index]?.pressed);
    const now = performance.now();
    for (const [index, actions] of BUTTONS) {
      const pad = holder(index);
      if (!pad) held.delete(index);
      else if (!held.has(index)) {
        held.add(index);
        device = 'gamepad';
        // On lit la manette une fois par image, mais elle date elle-même son dernier changement.
        const age = now - pad.timestamp;
        push(actions, age >= 0 && age <= PAD_MAX_AGE_MS ? pad.timestamp : now);
      }
    }
  };

  return {
    get device() {
      return device;
    },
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
