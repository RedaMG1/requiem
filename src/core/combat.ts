import { ACTION_MS, BOSS_RECOVERY_MS } from '../data/actions';
import { BOSS } from '../data/boss';
import type { BossAttackId } from '../data/boss';
import { HEROES, SPEEDS } from '../data/heroes';
import { tuning } from '../data/tuning';
import type { HitResult, PressResult } from './defense';
import { createScheduler } from './scheduler';
import { createTimeline } from './timeline';
import type { ActorId, DefenseKind, HeroId } from './types';

export type Command =
  | { type: 'attack' }
  | { type: 'skill' }
  | { type: 'guard' }
  | { type: 'heal' | 'revive'; target: HeroId };

export interface HeroState {
  hp: number;
  maxHp: number;
  ap: number;
}

export interface CombatState {
  status: 'hero' | 'acting' | 'boss' | 'enrage' | 'victory' | 'defeat';
  actor: ActorId;
  /** Tour en cours, puis les cinq suivants. */
  order: ActorId[];
  heroes: Record<HeroId, HeroState>;
  boss: { hp: number; maxHp: number; marks: number; enraged: boolean };
  elan: number;
  guarding: boolean;
  potions: number;
  stats: { parried: number; dodged: number; jumped: number; hit: number; elapsedMs: number };
}

export type CombatEvent =
  | { type: 'turn'; actor: ActorId }
  | { type: 'heroAction'; hero: HeroId; command: Command; impactMs: number; endMs: number }
  | { type: 'bossAttack'; attack: BossAttackId; targets: HeroId[]; redirected: boolean; impactsMs: number[] }
  | { type: 'press'; hero: HeroId; kind: DefenseKind; result: PressResult }
  | { type: 'hitResolved'; hero: HeroId; result: HitResult; damage: number }
  | { type: 'bossDamaged'; amount: number; by: HeroId; counter: boolean }
  | { type: 'healed' | 'revived' | 'down'; hero: HeroId }
  | { type: 'counter'; hero: HeroId; impactMs: number; endMs: number }
  | { type: 'enrage'; endMs: number }
  | { type: 'victory' }
  | { type: 'defeat' };

/** Situation de départ, pour les essais et les tests. */
export interface CombatStart {
  actor?: ActorId;
  hp?: Partial<Record<HeroId, number>>;
  ap?: Partial<Record<HeroId, number>>;
  bossHp?: number;
  marks?: number;
  elan?: number;
  guarding?: boolean;
  potions?: number;
}

export interface Combat {
  readonly state: Readonly<CombatState>;
  readonly now: number;
  can(command: Command): boolean;
  command(command: Command): boolean;
  press(kind: DefenseKind, at: number): void;
  advance(dtMs: number): void;
  on(listener: (event: CombatEvent) => void): () => void;
}

export function createCombat({ start = {} }: { seed: number; start?: CombatStart }): Combat {
  const timeline = createTimeline(SPEEDS);
  const scheduler = createScheduler();
  const listeners = new Set<(event: CombatEvent) => void>();

  const hero = (id: HeroId): HeroState => ({
    maxHp: HEROES[id].maxHp,
    hp: start.hp?.[id] ?? HEROES[id].maxHp,
    ap: start.ap?.[id] ?? 0,
  });
  const state: CombatState = {
    status: 'acting',
    actor: 'duelist',
    order: [],
    heroes: { duelist: hero('duelist'), colossus: hero('colossus'), mage: hero('mage') },
    boss: { hp: start.bossHp ?? BOSS.maxHp, maxHp: BOSS.maxHp, marks: start.marks ?? 0, enraged: false },
    elan: start.elan ?? 0,
    guarding: start.guarding ?? false,
    potions: start.potions ?? tuning.potions,
    stats: { parried: 0, dodged: 0, jumped: 0, hit: 0, elapsedMs: 0 },
  };

  const emit = (event: CombatEvent) => {
    for (const listener of [...listeners]) listener(event);
  };
  const alive = (id: HeroId) => state.heroes[id].hp > 0;
  const isActive = (actor: ActorId) => actor === 'boss' || alive(actor);

  const refreshOrder = () => {
    state.order = [state.actor, ...timeline.preview(5, isActive)];
  };
  const gainAp = (id: HeroId) => {
    state.heroes[id].ap = Math.min(tuning.apMax, state.heroes[id].ap + 1);
  };

  // --- Enchaînement des tours ---

  const beginTurn = (forced?: ActorId) => {
    state.actor = forced ?? timeline.next(isActive);
    refreshOrder();
    state.status = state.actor === 'boss' ? 'boss' : 'hero';
    emit({ type: 'turn', actor: state.actor });
    if (state.actor === 'boss') scheduler.after(BOSS_RECOVERY_MS, () => beginTurn());
  };

  const damageBoss = (amount: number, by: HeroId, counter: boolean) => {
    const dealt = Math.min(state.boss.hp, Math.round(amount));
    state.boss.hp -= dealt;
    emit({ type: 'bossDamaged', amount: dealt, by, counter });
  };

  // --- Actions des héros ---

  /** Dépense l'Élan accumulé et rend le multiplicateur de dégâts. */
  const spendElan = () => {
    const boost = 1 + state.elan * tuning.elanStep;
    state.elan = 0;
    return boost;
  };

  const attack = (id: HeroId) => {
    gainAp(id);
    if (id === 'mage') state.boss.marks = Math.min(tuning.marksMax, state.boss.marks + 1);
    damageBoss(HEROES[id].attackDamage * (id === 'duelist' ? spendElan() : 1), id, false);
  };

  const skill = (id: HeroId) => {
    if (id === 'duelist') return damageBoss(tuning.estocDamage * spendElan(), id, false);
    if (id === 'mage') {
      const marks = state.boss.marks;
      state.boss.marks = 0;
      return damageBoss(tuning.markDamage * marks, id, false);
    }
    timeline.delay('boss', tuning.ramDelay);
    damageBoss(tuning.ramDamage, id, false);
  };

  const effect = (id: HeroId, command: Command) => {
    switch (command.type) {
      case 'attack':
        return attack(id);
      case 'skill':
        return skill(id);
      case 'guard':
        state.guarding = true;
        return;
      case 'heal': {
        const target = state.heroes[command.target];
        target.hp = Math.min(target.maxHp, target.hp + tuning.potionHeal);
        return emit({ type: 'healed', hero: command.target });
      }
      case 'revive': {
        const target = state.heroes[command.target];
        target.hp = Math.round(target.maxHp * tuning.reviveRatio);
        timeline.reset(command.target);
        return emit({ type: 'revived', hero: command.target });
      }
    }
  };

  const can = (command: Command): boolean => {
    if (state.status !== 'hero' || state.actor === 'boss') return false;
    const id = state.actor;
    const { ap } = state.heroes[id];
    switch (command.type) {
      case 'attack':
        return true;
      case 'skill':
        return ap >= HEROES[id].skillCost && (id !== 'mage' || state.boss.marks > 0);
      case 'guard':
        return id === 'colossus' && ap >= tuning.guardCost && !state.guarding;
      case 'heal': {
        const target = state.heroes[command.target];
        return state.potions > 0 && target.hp > 0 && target.hp < target.maxHp;
      }
      case 'revive':
        return !alive(command.target);
    }
  };

  const command = (order: Command): boolean => {
    if (!can(order) || state.actor === 'boss') return false;
    const id = state.actor;
    const { impact, end } = ACTION_MS[order.type];
    state.status = 'acting';
    if (order.type === 'skill') state.heroes[id].ap -= HEROES[id].skillCost;
    if (order.type === 'guard') state.heroes[id].ap -= tuning.guardCost;
    if (order.type === 'heal') state.potions -= 1;
    emit({ type: 'heroAction', hero: id, command: order, impactMs: impact, endMs: end });
    scheduler.after(impact, () => {
      effect(id, order);
      refreshOrder();
    });
    scheduler.after(end, () => beginTurn());
    return true;
  };

  scheduler.after(0, () => beginTurn(start.actor));

  return {
    get state() {
      return state;
    },
    get now() {
      return scheduler.now;
    },
    can,
    command,
    press() {},
    advance(dtMs) {
      scheduler.advance(dtMs);
      state.stats.elapsedMs = scheduler.now;
    },
    on(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
