/**
 * Décide quelles zones sont en mémoire, et étale le travail. Aucune 3D ici : que des noms, des étapes et du temps.
 *
 * - On garde la zone où l'on est, ses voisines, et le décor lointain qu'on en voit.
 * - Le travail est coupé en petites étapes. À chaque image, on en fait autant que le budget le permet, au moins une.
 * - Une zone quittée attend un peu avant de partir : faire demi-tour sur une frontière ne recharge rien.
 */

/** Une étape de travail, courte. */
export type Step = () => void;

export interface Link<Id extends string> {
  readonly neighbours: readonly Id[];
  readonly sees: readonly Id[];
}

export interface Host<Id extends string> {
  /** Demande la fabrication d'une zone. La réponse arrive plus tard, par `deliver`. */
  request(id: Id): void;
  /** Étapes pour défaire une zone. */
  clear(id: Id): Step[];
  /** La zone est entière : elle peut remplacer sa silhouette. */
  ready(id: Id): void;
  /** La zone s'en va : la silhouette revient avant qu'on la défasse. */
  leaving(id: Id): void;
}

export type Phase = 'out' | 'asked' | 'building' | 'in' | 'clearing';

interface Slot {
  phase: Phase;
  steps: Step[];
  next: number;
  /** Depuis quand plus personne n'en a besoin. */
  idleSince: number;
}

/** Temps avant de libérer une zone quittée. */
export const LINGER_MS = 6000;

export class Streamer<Id extends string> {
  readonly #slots = new Map<Id, Slot>();
  readonly #links: Readonly<Record<Id, Link<Id>>>;
  readonly #host: Host<Id>;
  readonly #clock: () => number;
  #here: Id | null = null;
  #wanted: Id[] = [];
  /** Coût de la dernière étape : on n'en commence pas une de plus si elle risque de déborder. */
  #cost = 0;
  /** Temps passé à la dernière image. */
  spent = 0;

  constructor(links: Readonly<Record<Id, Link<Id>>>, host: Host<Id>, clock: () => number) {
    this.#links = links;
    this.#host = host;
    this.#clock = clock;
  }

  phase(id: Id): Phase {
    return this.#slots.get(id)?.phase ?? 'out';
  }

  /** Ce qui doit être en mémoire ici, le plus pressé d'abord. */
  wanted(here: Id): Id[] {
    const { neighbours, sees } = this.#links[here];
    return [...new Set([here, ...neighbours, ...sees])];
  }

  /** Vrai si tout ce qu'on voit d'ici est en place. */
  get settled(): boolean {
    return this.#here !== null && this.#wanted.every(id => this.phase(id) === 'in');
  }

  enter(here: Id, now: number): void {
    if (here === this.#here) return;
    this.#here = here;
    this.#wanted = this.wanted(here);
    for (const [id, slot] of this.#slots) slot.idleSince = this.#wanted.includes(id) ? Infinity : Math.min(slot.idleSince, now);
    this.#ask();
  }

  #ask(): void {
    for (const id of this.#wanted) {
      const slot = this.#slots.get(id);
      // Une zone qu'on est en train de défaire repart de zéro, une fois défaite.
      if (slot && slot.phase !== 'out') continue;
      this.#slots.set(id, { phase: 'asked', steps: [], next: 0, idleSince: Infinity });
      this.#host.request(id);
    }
  }

  /** L'atelier a fini : voici les étapes pour poser la zone. */
  deliver(id: Id, steps: Step[]): void {
    const slot = this.#slots.get(id);
    if (slot?.phase !== 'asked') return;
    Object.assign(slot, { phase: 'building', steps, next: 0 });
  }

  /** À chaque image. `budget` : le temps qu'on peut y passer. */
  update(now: number, budget: number): void {
    const from = this.#clock();
    this.spent = 0;
    if (!this.#pending(now)) return;
    let did = 0;
    for (const id of this.#order()) {
      const slot = this.#slots.get(id)!;
      while (slot.next < slot.steps.length) {
        if (did > 0 && this.spent + this.#cost > budget) return;
        const before = this.#clock();
        slot.steps[slot.next++]!();
        const after = this.#clock();
        // On retient le coût en l'oubliant peu à peu : une étape chère rend prudent, sans tout bloquer.
        this.#cost = Math.max(after - before, this.#cost * 0.7);
        this.spent = after - from;
        did++;
      }
      slot.steps = [];
      slot.next = 0;
      if (slot.phase === 'building') {
        slot.phase = 'in';
        this.#host.ready(id);
      } else if (slot.phase === 'clearing') {
        this.#slots.delete(id);
        this.#ask();
      }
    }
    for (const [id, slot] of this.#slots) {
      if (slot.phase !== 'in' || now - slot.idleSince < LINGER_MS) continue;
      slot.phase = 'clearing';
      this.#host.leaving(id);
      slot.steps = this.#host.clear(id);
      slot.next = 0;
      return;
    }
  }

  /** La plupart du temps, il n'y a rien à faire : on s'en assure sans rien jeter en mémoire. */
  #pending(now: number): boolean {
    for (const slot of this.#slots.values()) if (slot.phase === 'building' || slot.phase === 'clearing' || (slot.phase === 'in' && now - slot.idleSince >= LINGER_MS)) return true;
    return false;
  }

  /** Ce qui manque ici d'abord, dans l'ordre d'importance ; défaire vient après. */
  *#order(): Generator<Id> {
    for (const id of this.#wanted) if (this.phase(id) === 'building') yield id;
    for (const [id, slot] of [...this.#slots]) if (slot.phase === 'clearing' || (slot.phase === 'building' && !this.#wanted.includes(id))) yield id;
  }
}
