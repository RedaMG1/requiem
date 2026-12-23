import { ACTION_MS, BOSS_RECOVERY_MS, ENRAGE_MS } from '../data/actions';
import { BOSS, BOSS_ATTACKS, type BossAttackId, type BossHit } from '../data/boss';
import { HEROES, SPEEDS } from '../data/heroes';
import { tuning } from '../data/tuning';
import { chooseAttack } from './bossAi';
import { createDefense, type HitResult, type PressResult } from './defense';
import { createRng } from './rng';
import { createScheduler } from './scheduler';
import { createTimeline } from './timeline';
import { HERO_IDS, type ActorId, type DefenseKind, type HeroId } from './types';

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
  enraged?: boolean;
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

/** Attaque du boss en cours. */
interface Volley {
  target: HeroId;
  weaponHits: number;
  parried: number;
  /** Coups pas encore tombés. */
  pending: Map<number, BossHit & { impactAt: number }>;
  closed: boolean;
}

export function createCombat({ seed, start = {} }: { seed: number; start?: CombatStart }): Combat {
  const timeline = createTimeline(SPEEDS);
  const scheduler = createScheduler();
  const defense = createDefense();
  const rng = createRng(seed);
  const history: BossAttackId[] = [];
  let volley: Volley | null = null;
  let nextHitId = 0;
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
    boss: { hp: start.bossHp ?? BOSS.maxHp, maxHp: BOSS.maxHp, marks: start.marks ?? 0, enraged: start.enraged ?? false },
    elan: start.elan ?? 0,
    guarding: start.guarding ?? false,
    potions: start.potions ?? tuning.potions,
    stats: { parried: 0, dodged: 0, jumped: 0, hit: 0, elapsedMs: 0 },
  };

  const emit = (event: CombatEvent) => {
    for (const listener of [...listeners]) listener(event);
  };
  const alive = (id: HeroId) => state.heroes[id].hp > 0;
  const standing = () => HERO_IDS.filter(alive);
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
    if (state.actor === 'boss') startBossAttack();
  };

  const finish = (outcome: 'victory' | 'defeat') => {
    scheduler.clear();
    defense.clear();
    volley = null;
    state.status = outcome;
    emit({ type: outcome });
  };

  /** Fin d'une action : la colère passe avant le tour suivant. */
  const endAction = () => {
    if (state.boss.enraged || state.boss.hp > state.boss.maxHp * tuning.enrageAt) return beginTurn();
    enrage();
    state.status = 'enrage';
    emit({ type: 'enrage', endMs: ENRAGE_MS });
    scheduler.after(ENRAGE_MS, () => beginTurn());
  };

  const enrage = () => {
    state.boss.enraged = true;
    timeline.setSpeed('boss', SPEEDS.boss * tuning.enrageSpeed);
  };

  const damageBoss = (amount: number, by: HeroId, counter: boolean) => {
    const dealt = Math.min(state.boss.hp, Math.round(amount));
    state.boss.hp -= dealt;
    emit({ type: 'bossDamaged', amount: dealt, by, counter });
    if (state.boss.hp === 0) finish('victory');
  };

  // --- Tour du boss ---

  const startBossAttack = () => {
    const id = chooseAttack(rng, history, state.boss.enraged);
    history.push(id);
    const { hits } = BOSS_ATTACKS[id];
    const weaponHits = hits.filter(h => h.kind === 'weapon').length;
    const heroes = standing();
    const picked = rng.pick(heroes, heroes.map(() => 1));
    const redirected = weaponHits > 0 && state.guarding && picked !== 'colossus';
    const target = redirected ? 'colossus' : picked;
    if (redirected) state.guarding = false;

    const pending: Volley['pending'] = new Map();
    for (const hit of hits) {
      const impactAt = scheduler.now + hit.at;
      pending.set(nextHitId, { ...hit, impactAt });
      queueDefense(nextHitId, hit.kind, impactAt);
      nextHitId += 1;
      scheduler.after(hit.at, settleHits);
      scheduler.after(hit.at + tuning.lateGrace + 1, settleHits);
    }
    volley = { target, weaponHits, parried: 0, pending, closed: false };
    emit({ type: 'bossAttack', attack: id, targets: weaponHits > 0 ? [target] : heroes, redirected, impactsMs: hits.map(h => h.at) });
  };

  const queueDefense = (id: number, kind: BossHit['kind'], impactAt: number) =>
    defense.queue({ id, impactAt, accepts: kind === 'wave' ? ['jump'] : ['parry', 'dodge'] });

  const settleHits = () => {
    for (const result of defense.resolve(scheduler.now)) applyHit(result);
    if (volley && !volley.closed && volley.pending.size === 0) closeVolley(volley);
  };

  const applyHit = (result: HitResult) => {
    const hit = volley?.pending.get(result.id);
    if (!volley || !hit) return;
    volley.pending.delete(result.id);
    state.stats[result.outcome] += 1;
    if (result.outcome === 'parried') {
      volley.parried += 1;
      gainAp(volley.target);
      if (volley.target === 'duelist') state.elan = Math.min(tuning.elanMax, state.elan + 1);
    }
    const damage = result.outcome === 'hit' ? hit.damage : 0;
    for (const id of hit.kind === 'wave' ? standing() : [volley.target]) {
      state.heroes[id].hp = Math.max(0, state.heroes[id].hp - damage);
      emit({ type: 'hitResolved', hero: id, result, damage });
      if (!alive(id)) knockOut(id);
    }
    if (standing().length === 0) finish('defeat');
  };

  const knockOut = (id: HeroId) => {
    if (id === 'colossus') state.guarding = false;
    emit({ type: 'down', hero: id });
    refreshOrder();
    if (volley?.target !== id) return;
    // La cible est tombée : ses coups restants n'ont plus lieu, l'onde si.
    defense.clear();
    for (const [hitId, hit] of [...volley.pending]) {
      if (hit.kind === 'weapon') volley.pending.delete(hitId);
      else queueDefense(hitId, hit.kind, hit.impactAt);
    }
  };

  const closeVolley = (done: Volley) => {
    done.closed = true;
    const countered = done.weaponHits > 1 && done.parried === done.weaponHits && alive(done.target);
    if (!countered) return void scheduler.after(BOSS_RECOVERY_MS, endAction);
    const { impact, end } = ACTION_MS.counter;
    emit({ type: 'counter', hero: done.target, impactMs: impact, endMs: end });
    scheduler.after(impact, () => damageBoss(tuning.counterDamage, done.target, true));
    scheduler.after(end, endAction);
  };

  const press = (kind: DefenseKind, at: number) => {
    if (state.status !== 'boss' || !volley) return;
    const result = defense.press(kind, at);
    const hero = alive(volley.target) ? volley.target : standing()[0];
    if (result !== 'idle' && hero) emit({ type: 'press', hero, kind, result });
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
    scheduler.after(end, endAction);
    return true;
  };

  if (state.boss.enraged) enrage();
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
    press,
    advance(dtMs) {
      if (state.status === 'victory' || state.status === 'defeat') return;
      scheduler.advance(dtMs);
      settleHits();
      state.stats.elapsedMs = scheduler.now;
    },
    on(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
