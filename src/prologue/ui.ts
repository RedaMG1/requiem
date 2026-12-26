import type { Device, GameAction } from '../input/input';
import { SPEAKERS, type Line } from './script';
import './prologue.css';

/** Une question posée au joueur. `picked` reste vide tant qu'il n'a pas répondu. */
export interface Question<T extends string> {
  readonly picked: T | null;
  /** Vers quelle réponse le joueur se tourne, sans l'avoir encore donnée. −1 : aucune. */
  readonly leaning: number;
  /** Répond, ou montre vers quoi il penche, à sa place : quand la réponse se donne en marchant. */
  pick(id: T): void;
  lean(index: number): void;
}
export interface Option<T extends string> {
  id: T;
  label: string;
}
export type DefenseLabel = 'parry' | 'dodge' | 'jump' | 'act';

/** Tout ce que le joueur lit et touche pendant le prologue. */
export interface Ui {
  line(line: Line | null): void;
  /** `sides` : une réponse de chaque côté de l'écran, là où sont les gens. On y répond en marchant. */
  ask<T extends string>(options: readonly Option<T>[], where: 'list' | 'sides', title: string): Question<T>;
  /** Une question attend sa réponse. */
  readonly asking: boolean;
  /** Range la question. */
  answered(): void;
  /** Quelle touche, et pour quoi faire. `held` : il faut la garder appuyée, et où l'on en est, de 0 à 1. */
  prompt(action: DefenseLabel | null, text?: string, held?: number): void;
  /** Où en est la touche gardée appuyée. */
  held(share: number): void;
  /** Un mot au milieu de l'écran, après un appui : « Parfait », « Trop tôt »… */
  verdict(text: string, tone: 'perfect' | 'good' | 'bad'): void;
  /** Ce qui se passe sans qu'on le voie. */
  note(text: string | null): void;
  /** Rideau : 1 cache tout. */
  curtain(to: 0 | 1, ms: number, color?: string): void;
  title(text: string | null): void;
  /** Le nom du lieu où l'on arrive. */
  place(text: string): void;
  /** Ce qu'il y a à faire, tant qu'on marche. `mission` : c'est une mission, et elle s'annonce. */
  goal(text: string | null, mission?: boolean): void;
  /** Vie d'Arthas et de l'inconnu, de 0 à 1. `null` : rien à montrer. */
  vitals(own: number | null, foe?: number): void;
  /** Les boutons de défense, sur un écran tactile. */
  pads(on: boolean): void;
  /** Rend vrai si l'action a servi ici. */
  handle(action: GameAction): boolean;
  /** Le doigt se pose sur l'invite, ou la quitte. */
  onGrip: (on: boolean) => void;
  /** Appelé quand on touche un bouton de défense. */
  onPad: (action: GameAction, realMs: number) => void;
  setDevice(device: Device): void;
  setCinema(on: boolean): void;
  clear(): void;
  dispose(): void;
}

const KEYS: Record<Exclude<Device, 'touch'>, Record<DefenseLabel, string>> = {
  keyboard: { parry: 'F', dodge: 'D', jump: 'Espace', act: 'F' },
  gamepad: { parry: 'RB', dodge: 'B', jump: 'A', act: 'RB' },
};
const DIGITS = /^(?:Digit|Numpad)([1-4])$/;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent: HTMLElement, text = '') => {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  parent.append(node);
  return node;
};

export function createUi(place: HTMLElement): Ui {
  const root = el('div', 'story', place);
  const curtain = el('div', 'curtain', root);
  const flash = el('p', 'verdict', root);
  const note = el('p', 'note', root);
  note.setAttribute('aria-live', 'polite');
  const title = el('h1', 'title gilt', root);
  title.hidden = true;
  const where = el('p', 'place', root);
  const goal = el('p', 'goal', root);
  goal.hidden = true;
  const vitals = el('div', 'vitals', root);
  vitals.hidden = true;
  const bar = (className: string, name: string) => {
    const box = el('div', className, vitals);
    el('span', 'name', box, name);
    return el('i', 'fill', el('div', 'gauge', box));
  };
  const foe = bar('foe', SPEAKERS.stranger);
  const own = bar('own', SPEAKERS.brother);
  const prompt = el('p', 'prompt beam', root);
  prompt.hidden = true;
  const key = el('kbd', '', prompt);
  const deed = el('span', '', prompt);
  // Au doigt, l'invite est elle-même le bouton.
  prompt.addEventListener('pointerdown', event => {
    if (device !== 'touch' || shown !== 'act') return;
    ui.onPad('confirm', event.timeStamp);
    ui.onGrip(true);
  });
  for (const name of ['pointerup', 'pointercancel', 'pointerleave'] as const) prompt.addEventListener(name, () => ui.onGrip(false));
  const subtitle = el('div', 'subtitle', root);
  subtitle.setAttribute('aria-live', 'polite');
  const speaker = el('b', '', subtitle);
  const words = el('p', '', subtitle);
  const choices = el('div', 'choices', root);
  choices.setAttribute('role', 'group');
  choices.hidden = true;
  const pads = el('div', 'pads', root);
  pads.hidden = true;

  let device: Device = 'keyboard';
  let shown: DefenseLabel | null = null;
  let question: { readonly picked: string | null } | null = null;
  let buttons: HTMLButtonElement[] = [];
  let chosen = -1;

  const ui: Ui = {
    onPad: () => {},
    onGrip: () => {},
    get asking() {
      return question !== null && question.picked === null;
    },
    line(line) {
      subtitle.classList.toggle('on', line !== null);
      if (!line) return;
      subtitle.dataset.who = line.who;
      speaker.textContent = SPEAKERS[line.who];
      words.textContent = line.text;
    },
    ask(options, where, name) {
      type Id = (typeof options)[number]['id'];
      const asked = {
        picked: null as Id | null,
        pick(id: Id) {
          asked.picked ??= id;
          buttons.forEach((button, i) => button.classList.toggle('picked', options[i]!.id === asked.picked));
        },
        lean: point,
        get leaning() {
          return chosen;
        },
      };
      question = asked;
      choices.className = `choices ${where}`;
      choices.setAttribute('aria-label', name);
      buttons = options.map(({ id, label }, i) => {
        const button = el('button', where === 'list' ? 'beam' : '', choices);
        button.type = 'button';
        if (where === 'list') el('kbd', '', button, String(i + 1));
        el('span', '', button, label);
        button.addEventListener('click', () => asked.pick(id));
        button.addEventListener('pointerenter', () => point(i));
        return button;
      });
      // Rien n'est choisi d'avance quand la réponse est grave : c'est au joueur de se tourner vers quelqu'un.
      chosen = -1;
      if (where === 'list') point(0);
      choices.hidden = false;
      return asked;
    },
    answered() {
      question = null;
      buttons = [];
      choices.hidden = true;
      choices.replaceChildren();
    },
    prompt(action, text = '', share) {
      shown = action;
      prompt.hidden = action === null;
      prompt.classList.toggle('hold', share !== undefined);
      if (share !== undefined) ui.held(share);
      deed.textContent = text;
      if (action === null) return;
      key.hidden = device === 'touch';
      if (device !== 'touch') key.textContent = KEYS[device][action];
      for (const pad of pads.children) pad.classList.toggle('wanted', (pad as HTMLElement).dataset.pad === action);
    },
    held: share => prompt.style.setProperty('--held', share.toFixed(3)),
    verdict(text, tone) {
      flash.textContent = text;
      flash.dataset.tone = tone;
      for (const animation of flash.getAnimations()) animation.cancel();
      flash.animate([{ opacity: 0, transform: 'translate(-50%, 8px)' }, { opacity: 1, transform: 'translate(-50%, 0)', offset: 0.15 }, { opacity: 1, offset: 0.65 }, { opacity: 0, transform: 'translate(-50%, -6px)' }], { duration: 950, easing: 'ease-out' });
    },
    note(text) {
      note.classList.toggle('on', text !== null);
      if (text !== null) note.textContent = text;
    },
    curtain(to, ms, color) {
      if (color) curtain.style.background = color;
      curtain.style.transition = ms > 0 ? `opacity ${ms}ms ease-in-out` : 'none';
      // Sans relire la page ici, un changement sans transition se mélangerait au suivant.
      void curtain.offsetWidth;
      curtain.style.opacity = String(to);
    },
    title(text) {
      title.hidden = text === null;
      title.textContent = text;
    },
    place(text) {
      where.textContent = text;
      for (const animation of where.getAnimations()) animation.cancel();
      where.animate([{ opacity: 0 }, { opacity: 1, offset: 0.22 }, { opacity: 1, offset: 0.72 }, { opacity: 0 }], { duration: 5200, easing: 'ease-in-out' });
    },
    goal(text, mission = false) {
      goal.hidden = text === null;
      if (text !== null) goal.textContent = text;
      goal.classList.toggle('mission', mission);
      if (!mission || text === null) return;
      for (const animation of goal.getAnimations()) animation.cancel();
      goal.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 1100, easing: 'ease-out' });
    },
    vitals(ownShare, foeShare = 1) {
      vitals.hidden = ownShare === null;
      if (ownShare === null) return;
      own.style.transform = `scaleX(${ownShare})`;
      foe.style.transform = `scaleX(${foeShare})`;
    },
    pads(on) {
      pads.hidden = !on;
    },
    handle(action) {
      if (!question || question.picked !== null) return false;
      // De chaque côté de l'écran : on répond en marchant, jamais d'un appui.
      if (choices.classList.contains('sides')) return false;
      const step = action === 'up' || action === 'left' ? -1 : action === 'down' || action === 'right' ? 1 : 0;
      if (step !== 0) {
        point((chosen + step + buttons.length) % buttons.length);
        return true;
      }
      if (action === 'confirm' || action === 'jump' || action === 'parry') {
        buttons[chosen]?.click();
        return true;
      }
      return false;
    },
    setDevice(next) {
      if (next === device) return;
      device = next;
      root.classList.toggle('touch', device === 'touch');
      if (shown && device !== 'touch') key.textContent = KEYS[device][shown];
      key.hidden = device === 'touch';
    },
    setCinema: on => root.classList.toggle('cinema', on),
    clear() {
      ui.answered();
      ui.line(null);
      ui.prompt(null);
      ui.note(null);
      ui.title(null);
      ui.goal(null);
      ui.vitals(null);
      ui.pads(false);
    },
    dispose() {
      window.removeEventListener('keydown', digits);
      root.remove();
    },
  };

  function point(index: number) {
    chosen = index;
    buttons.forEach((button, i) => {
      button.classList.toggle('chosen', i === index);
      if (button.classList.contains('beam')) button.classList.toggle('lit', i === index);
    });
  }
  /** Les réponses du repas se choisissent aussi par leur numéro. */
  function digits(event: KeyboardEvent) {
    const number = DIGITS.exec(event.code)?.[1];
    if (!question || !number || event.repeat || !choices.classList.contains('list')) return;
    const button = buttons[Number(number) - 1];
    if (!button) return;
    event.preventDefault();
    point(Number(number) - 1);
    button.click();
  }
  window.addEventListener('keydown', digits);

  for (const [action, label] of [['dodge', 'Esquiver'], ['jump', 'Sauter'], ['parry', 'Parer']] as const) {
    const pad = el('button', 'pad', pads, label);
    pad.type = 'button';
    pad.dataset.pad = action;
    pad.addEventListener('pointerdown', event => {
      event.preventDefault();
      ui.onPad(action, event.timeStamp);
    });
  }
  return ui;
}
