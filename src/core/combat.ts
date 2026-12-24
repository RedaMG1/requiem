import { actionTiming, BOSS_RECOVERY_MS, BREAK_MS, counterTiming, DRILL_PAUSE_MS, ENRAGE_MS, RECOVER_MS, type ActionTiming, type StrikeType } from '../data/actions';
import { ANSWERS, BOSS_ATTACKS, PIERCE_DRAIN, HITS_EVERYONE, type BossAttackId, type BossHit } from '../data/boss';
import { DIFFICULTIES, type DifficultyId } from '../data/difficulty';
import { WATCHER, type Foe } from '../data/foes';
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
  | { type: 'ultimate' }
  | { type: 'guard' }
  | { type: 'heal' | 'revive'; target: HeroId };

export interface HeroState {
  hp: number;
  maxHp: number;
  ap: number;
}

export interface CombatState {
  status: 'hero' | 'acting' | 'boss' | 'enrage' | 'broken' | 'victory' | 'defeat';
  actor: ActorId;
  /** Tour en cours, puis les cinq suivants. */
  order: ActorId[];
  heroes: Record<HeroId, HeroState>;
  /** `rupture` va de 0 à `tuning.rupture.max`. Brisé, le boss perd un tour et subit davantage. */
  boss: { hp: number; maxHp: number; marks: number; enraged: boolean; rupture: number; broken: boolean };
  elan: number;
  guarding: boolean;
  potions: number;
  stats: { parried: number; perfect: number; dodged: number; jumped: number; hit: number; strikes: number; /** Défenses réussies à la suite, et meilleure série. */ streak: number; best: number; elapsedMs: number };
}

export type CombatEvent =
  | { type: 'turn'; actor: ActorId }
  | { type: 'heroAction'; hero: HeroId; command: Command; impactsMs: readonly number[]; /** Impacts qui portent un cercle. */ rings: readonly number[]; endMs: number }
  | { type: 'bossAttack'; attack: BossAttackId; targets: HeroId[]; redirected: boolean; impactsMs: number[] }
  | { type: 'press'; heroes: HeroId[]; kind: DefenseKind; result: PressResult; /** Écart avec l'impact du coup concerné. Négatif : en avance. */ offsetMs: number }
  | { type: 'strike'; hero: HeroId; result: 'armed' | 'early' }
  | { type: 'hitResolved'; hero: HeroId; result: HitResult; damage: number }
  | { type: 'drained'; hero: HeroId; amount: number }
  | { type: 'bossDamaged'; amount: number; by: HeroId; counter: boolean; timed: boolean; /** Dernier coup de l'attaque. */ last: boolean }
  | { type: 'healed'; hero: HeroId; amount: number }
  | { type: 'revived' | 'down'; hero: HeroId }
  | { type: 'counter'; heroes: readonly HeroId[]; /** Toutes les parades étaient parfaites. */ perfect: boolean; impactsMs: readonly number[]; by: readonly HeroId[]; endMs: number }
  | { type: 'enrage' | 'broken' | 'recovered'; endMs: number }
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
  rupture?: number;
  broken?: boolean;
  elan?: number;
  guarding?: boolean;
  potions?: number;
}

/** Prochain instant où un appui compte : de quoi dessiner le cercle et ralentir le temps. */
export interface Cue {
  side: 'defend' | 'strike';
  /** Change à chaque nouveau coup. */
  id: number;
  on: readonly ActorId[];
  impactAt: number;
  /** Fenêtre de la réponse conseillée, puis de chaque réponse acceptée. */
  windowMs: number;
  windows: Partial<Record<DefenseKind, number>>;
  accepts: readonly DefenseKind[];
  /** L'appui a déjà eu lieu. */
  armed: boolean;
  /** Un appui raté bloque la défense jusqu'à cet instant. */
  lockedUntil: number;
}

export interface CombatSetup {
  seed: number;
  /** L'adversaire. Sans précision, le Veilleur. */
  foe?: Foe;
  start?: CombatStart;
  difficulty?: DifficultyId;
  /** Premières attaques du boss, avant que le tirage ne prenne la main. */
  opening?: readonly BossAttackId[];
  /** Entraînement : le boss attaque sans fin avec ces coups, et personne ne tombe. */
  drill?: () => BossAttackId;
}

export interface Combat {
  readonly difficulty: DifficultyId;
  /** Vaut pour les coups qui n'ont pas encore été défendus. */
  setDifficulty(next: DifficultyId): void;
  readonly state: Readonly<CombatState>;
  readonly now: number;
  can(command: Command): boolean;
  command(command: Command): boolean;
  press(kind: DefenseKind, at: number): void;
  /** Appui pendant l'attaque d'un héros, pour porter une frappe juste. */
  strike(at: number): void;
  readonly cue: Cue | null;
  /** Attaque de héros en cours, en temps depuis son départ. */
  readonly swing: { impactsMs: readonly number[] } | null;
  advance(dtMs: number): void;
  on(listener: (event: CombatEvent) => void): () => void;
}

/** Attaque du boss en cours. */
interface Volley {
  target: HeroId;
  /** Coups qui se parent, coups parés, et parades parfaites. */
  parryable: number;
  parried: number;
  perfect: number;
  /** Le coup paré visait toute l'équipe. */
  together: boolean;
  /** Coups pas encore tombés. */
  pending: Map<number, BossHit & { impactAt: number }>;
  closed: boolean;
}

/** Attaque d'un héros en cours. */
interface Swing {
  hero: HeroId;
  startedAt: number;
  impactsMs: readonly number[];
  /** Où en est la frappe juste de chaque coup. `none` : ce coup n'a pas de cercle. */
  timing: ('none' | 'open' | 'armed' | 'missed')[];
  /** Coups déjà portés. */
  done: number;
  /** Dégâts de toute l'attaque, fixés au premier coup. */
  power: number;
}

/** Après un coup, un appui un peu en retard ne gâche pas le suivant. */
const STRIKE_LATE_MS = 90;

export function createCombat({ seed, foe = WATCHER, start = {}, difficulty = 'normal', opening = [], drill }: CombatSetup): Combat {
  let level = difficulty;
  const rules = () => DIFFICULTIES[level];
  const timeline = createTimeline(SPEEDS);
  const scheduler = createScheduler();
  const defense = createDefense(rules);
  const rng = createRng(seed);
  const history: BossAttackId[] = [];
  let volley: Volley | null = null;
  let swing: Swing | null = null;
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
    boss: { hp: start.bossHp ?? foe.maxHp, maxHp: foe.maxHp, marks: start.marks ?? 0, enraged: start.enraged ?? false, rupture: start.rupture ?? 0, broken: start.broken ?? false },
    elan: start.elan ?? 0,
    guarding: start.guarding ?? false,
    potions: start.potions ?? tuning.potions,
    stats: { parried: 0, perfect: 0, dodged: 0, jumped: 0, hit: 0, strikes: 0, streak: 0, best: 0, elapsedMs: 0 },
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
  const gainAp = (id: HeroId, amount = 1) => {
    state.heroes[id].ap = Math.min(tuning.apMax, state.heroes[id].ap + amount);
  };
  const fillRupture = (cause: Exclude<keyof typeof tuning.rupture, 'max'>) => {
    if (state.boss.broken) return;
    state.boss.rupture = Math.min(tuning.rupture.max, state.boss.rupture + tuning.rupture[cause]);
  };

  // --- Enchaînement des tours ---

  const beginTurn = (forced?: ActorId) => {
    state.actor = forced ?? timeline.next(isActive);
    refreshOrder();
    state.status = state.actor === 'boss' ? 'boss' : 'hero';
    emit({ type: 'turn', actor: state.actor });
    if (state.actor !== 'boss') return;
    if (!state.boss.broken) return startBossAttack();
    state.boss.broken = false;
    emit({ type: 'recovered', endMs: RECOVER_MS });
    scheduler.after(RECOVER_MS, startBossAttack);
  };

  const finish = (outcome: 'victory' | 'defeat') => {
    scheduler.clear();
    defense.clear();
    volley = null;
    swing = null;
    state.status = outcome;
    emit({ type: outcome });
  };

  /** Fin d'une action : la colère passe d'abord, puis la rupture, puis le tour suivant. */
  const endAction = () => {
    swing = null;
    if (drill) return repeatDrill();
    if (foe.enrages && !state.boss.enraged && state.boss.hp <= state.boss.maxHp * tuning.enrageAt) {
      enrage();
      state.status = 'enrage';
      emit({ type: 'enrage', endMs: ENRAGE_MS });
      return void scheduler.after(ENRAGE_MS, endAction);
    }
    if (state.boss.rupture >= tuning.rupture.max) {
      state.boss.rupture = 0;
      state.boss.broken = true;
      timeline.delay('boss', 1);
      state.status = 'broken';
      refreshOrder();
      emit({ type: 'broken', endMs: BREAK_MS });
      return void scheduler.after(BREAK_MS, () => beginTurn());
    }
    beginTurn();
  };

  /** Tout le monde retrouve ses forces, et le boss recommence. */
  const repeatDrill = () => {
    for (const id of HERO_IDS) Object.assign(state.heroes[id], { hp: HEROES[id].maxHp, ap: 0 });
    Object.assign(state.boss, { hp: foe.maxHp, rupture: 0 });
    state.elan = 0;
    scheduler.after(DRILL_PAUSE_MS, () => beginTurn('boss'));
  };

  const enrage = () => {
    state.boss.enraged = true;
    timeline.setSpeed('boss', SPEEDS.boss * tuning.enrageSpeed);
  };

  /** Dégâts exacts et arrondis de l'attaque en cours : le partage entre ses coups ne change pas le total. */
  const tally = { exact: 0, dealt: 0 };
  const openTally = () => Object.assign(tally, { exact: 0, dealt: 0 });

  const damageBoss = (amount: number, by: HeroId, { counter = false, timed = false, last = true } = {}) => {
    tally.exact += amount * (state.boss.broken ? tuning.brokenBoost : 1);
    const part = Math.round(tally.exact) - tally.dealt;
    tally.dealt += part;
    const dealt = Math.min(state.boss.hp, part);
    state.boss.hp -= dealt;
    emit({ type: 'bossDamaged', amount: dealt, by, counter, timed, last });
    if (state.boss.hp === 0) finish('victory');
  };

  // --- Tour du boss ---

  const startBossAttack = () => {
    const id = drill?.() ?? opening[history.length] ?? chooseAttack(rng, history, state.boss.enraged, foe.attacks);
    history.push(id);
    const { hits } = BOSS_ATTACKS[id];
    const parryable = hits.filter(h => ANSWERS[h.kind].includes('parry'));
    const heroes = standing();
    const picked = rng.pick(heroes, heroes.map(() => 1));
    const everyone = hits.every(h => HITS_EVERYONE[h.kind]);
    const redirected = !everyone && state.guarding && picked !== 'colossus';
    const target = redirected ? 'colossus' : picked;
    if (redirected) state.guarding = false;

    const pending: Volley['pending'] = new Map();
    for (const hit of hits) {
      const impactAt = scheduler.now + hit.at;
      pending.set(nextHitId, { ...hit, impactAt });
      queueDefense(nextHitId, hit.kind, impactAt);
      nextHitId += 1;
      scheduler.after(hit.at, settleHits);
      scheduler.after(hit.at + rules().lateGrace + 1, settleHits);
    }
    volley = { target, parryable: parryable.length, parried: 0, perfect: 0, together: parryable.some(h => HITS_EVERYONE[h.kind]), pending, closed: false };
    emit({ type: 'bossAttack', attack: id, targets: everyone ? heroes : [target], redirected, impactsMs: hits.map(h => h.at) });
  };

  const queueDefense = (id: number, kind: BossHit['kind'], impactAt: number) =>
    defense.queue({ id, impactAt, accepts: ANSWERS[kind] });

  const settleHits = () => {
    for (const result of defense.resolve(scheduler.now)) applyHit(result);
    if (volley && !volley.closed && volley.pending.size === 0) closeVolley(volley);
  };

  const applyHit = (result: HitResult) => {
    const hit = volley?.pending.get(result.id);
    if (!volley || !hit) return;
    volley.pending.delete(result.id);
    state.stats[result.outcome] += 1;
    state.stats.streak = result.outcome === 'hit' ? 0 : state.stats.streak + 1;
    state.stats.best = Math.max(state.stats.best, state.stats.streak);
    const group = HITS_EVERYONE[hit.kind];
    const struck = group ? standing() : [volley.target];
    if (result.outcome === 'parried') {
      volley.parried += 1;
      if (result.perfect) {
        volley.perfect += 1;
        state.stats.perfect += 1;
      }
      fillRupture(result.perfect ? 'perfect' : 'parry');
      // Sur un coup de groupe, chacun gagne la même chose : 1 PA.
      for (const id of struck) gainAp(id, result.perfect && !group ? tuning.perfectAp : tuning.parryAp);
      if (struck.includes('duelist')) state.elan = Math.min(tuning.elanMax, state.elan + 1);
    }
    const damage = result.outcome === 'hit' ? Math.round(hit.damage * foe.might * rules().damage) : 0;
    for (const id of struck) {
      state.heroes[id].hp = Math.max(drill ? 1 : 0, state.heroes[id].hp - damage);
      emit({ type: 'hitResolved', hero: id, result, damage });
      if (hit.kind === 'pierce' && damage > 0) drain(id);
      if (!alive(id)) knockOut(id);
    }
    if (standing().length === 0) finish('defeat');
  };

  const drain = (id: HeroId) => {
    const amount = Math.min(state.heroes[id].ap, PIERCE_DRAIN);
    state.heroes[id].ap -= amount;
    if (amount > 0) emit({ type: 'drained', hero: id, amount });
  };

  const knockOut = (id: HeroId) => {
    if (id === 'colossus') state.guarding = false;
    emit({ type: 'down', hero: id });
    refreshOrder();
    if (volley?.target !== id) return;
    // La cible est tombée : ses coups restants n'ont plus lieu, ceux qui visent tout le monde si.
    defense.clear();
    for (const [hitId, hit] of [...volley.pending]) {
      if (HITS_EVERYONE[hit.kind]) queueDefense(hitId, hit.kind, hit.impactAt);
      else volley.pending.delete(hitId);
    }
  };

  const closeVolley = (done: Volley) => {
    done.closed = true;
    const heroes = done.together ? standing() : [done.target].filter(alive);
    const countered = done.parryable > 0 && done.parried === done.parryable && heroes.length > 0;
    if (!countered) return void scheduler.after(BOSS_RECOVERY_MS, endAction);
    counterAttack(done, heroes);
  };

  /** Tout a été paré : les héros visés rendent les coups. */
  const counterAttack = ({ parryable, parried, perfect: flawless, together }: Volley, heroes: readonly HeroId[]) => {
    const perfect = flawless === parried;
    const { impacts, shares, by, end } = counterTiming(heroes);
    const base = together ? tuning.counterTogether * heroes.length : tuning.counterDamage + tuning.counterPerHit * (parryable - 1);
    const power = base * (perfect ? tuning.counterPerfect : 1);
    openTally();
    emit({ type: 'counter', heroes, perfect, impactsMs: impacts, by, endMs: end });
    impacts.forEach((impact, i) =>
      scheduler.after(impact, () => {
        if (i === 0) fillRupture('counter');
        damageBoss(power * shares[i]!, by[i]!, { counter: true, last: i === impacts.length - 1 });
      }),
    );
    scheduler.after(end, endAction);
  };

  const press = (kind: DefenseKind, at: number) => {
    if (state.status !== 'boss' || !volley) return;
    const group = expectsEveryone();
    const upcoming = defense.next?.impactAt ?? Infinity;
    const result = defense.press(kind, at);
    // En retard, l'appui répondait au coup qui vient de tomber, pas au suivant.
    const impactAt = result === 'late' && at < upcoming ? defense.lastTakenAt : upcoming;
    const heroes = group || !alive(volley.target) ? standing() : [volley.target];
    if (result !== 'idle') emit({ type: 'press', heroes, kind, result, offsetMs: at - impactAt });
  };
  /** Vrai si le prochain coup vise tous les héros. */
  const expectsEveryone = () => {
    const next = defense.next;
    const hit = next && volley?.pending.get(next.id);
    return hit ? HITS_EVERYONE[hit.kind] : false;
  };

  // --- Actions des héros ---

  /** Dépense l'Élan accumulé et rend le multiplicateur de dégâts. */
  const spendElan = () => {
    const boost = 1 + state.elan * tuning.elanStep;
    state.elan = 0;
    return boost;
  };

  const heal = (id: HeroId, amount: number) => {
    const target = state.heroes[id];
    const given = Math.min(target.maxHp - target.hp, amount);
    target.hp += given;
    emit({ type: 'healed', hero: id, amount: given });
  };

  /** Début d'une attaque : ce qu'elle coûte et rapporte une seule fois, et ses dégâts en tout. */
  const openStrike = (id: HeroId, type: StrikeType): number => {
    const { marks } = state.boss;
    if (type === 'attack') {
      gainAp(id);
      fillRupture('attack');
      if (id === 'mage') state.boss.marks = Math.min(tuning.marksMax, marks + 1);
      return HEROES[id].attackDamage * (id === 'duelist' ? spendElan() : 1);
    }
    if (type === 'skill') {
      fillRupture(id === 'colossus' ? 'ram' : 'skill');
      if (id === 'duelist') return tuning.estocDamage * spendElan();
      if (id === 'mage') return tuning.markDamage * marks;
      timeline.delay('boss', tuning.ramDelay);
      return tuning.ramDamage;
    }
    fillRupture(id === 'colossus' ? 'quake' : 'ultimate');
    if (id === 'duelist') return tuning.danceDamage * actionTiming(id, type).impacts.length * spendElan();
    if (id === 'colossus') {
      timeline.delay('boss', tuning.quakeDelay);
      return tuning.quakeDamage;
    }
    for (const ally of standing()) heal(ally, tuning.requiemHeal);
    state.boss.marks = 0;
    return tuning.requiemDamage + tuning.requiemPerMark * marks;
  };

  const land = (current: Swing, type: StrikeType, { shares, rings, impacts }: ActionTiming, index: number) => {
    const { hero: id } = current;
    const timed = current.timing[index] === 'armed';
    current.done = index + 1;
    if (index === 0) {
      openTally();
      current.power = openStrike(id, type);
    }
    if (timed) {
      state.stats.strikes += 1;
      fillRupture('strike');
    }
    // Éclat : chaque coup consume sa marque.
    if (id === 'mage' && type === 'skill') state.boss.marks = Math.max(0, state.boss.marks - 1);
    const boost = timed ? (tuning.strikeBoost - 1) / rings.length : 0;
    damageBoss(current.power * (shares[index]! + boost), id, { timed, last: index === impacts.length - 1 });
  };

  const support = (command: Exclude<Command, { type: StrikeType }>) => {
    switch (command.type) {
      case 'guard':
        state.guarding = true;
        return;
      case 'heal':
        return heal(command.target, tuning.potionHeal);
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
      case 'ultimate':
        return ap >= tuning.ultimateCost;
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
    const action = actionTiming(id, order.type, state.boss.marks);
    const { impacts, rings, end } = action;
    state.status = 'acting';
    if (order.type === 'skill') state.heroes[id].ap -= HEROES[id].skillCost;
    if (order.type === 'ultimate') state.heroes[id].ap -= tuning.ultimateCost;
    if (order.type === 'guard') state.heroes[id].ap -= tuning.guardCost;
    if (order.type === 'heal') state.potions -= 1;
    const { type } = order;
    if (type === 'attack' || type === 'skill' || type === 'ultimate') {
      const current: Swing = { hero: id, startedAt: scheduler.now, impactsMs: impacts, timing: impacts.map((_, i) => (rings.includes(i) ? 'open' : 'none')), done: 0, power: 0 };
      swing = current;
      impacts.forEach((impact, index) =>
        scheduler.after(impact, () => {
          land(current, type, action, index);
          refreshOrder();
        }),
      );
    } else {
      swing = null;
      scheduler.after(impacts[0]!, () => {
        support(order);
        refreshOrder();
      });
    }
    emit({ type: 'heroAction', hero: id, command: order, impactsMs: impacts, rings, endMs: end });
    scheduler.after(end, endAction);
    return true;
  };

  /** Prochain coup qui porte un cercle. */
  const nextRing = ({ timing, done }: Swing) => timing.findIndex((ring, i) => i >= done && ring !== 'none');

  const strike = (at: number) => {
    if (!swing || state.status !== 'acting') return;
    const { hero, startedAt, impactsMs, timing, done } = swing;
    const ring = nextRing(swing);
    if (timing[ring] !== 'open') return;
    const elapsed = at - startedAt;
    const lead = impactsMs[ring]! - elapsed;
    // Un appui en retard sur un cercle ne compte pas pour le suivant.
    const justStruck = done > 0 && timing[done - 1] !== 'none' && elapsed - impactsMs[done - 1]! < STRIKE_LATE_MS;
    if (lead > tuning.strikeNotice || justStruck) return;
    const result = lead <= rules().window.parry ? 'armed' : 'early';
    timing[ring] = result === 'armed' ? 'armed' : 'missed';
    emit({ type: 'strike', hero, result });
  };

  const cue = (): Cue | null => {
    if (state.status === 'boss' && volley && !volley.closed) {
      const next = defense.next;
      if (!next) return null;
      const on = expectsEveryone() ? standing() : [volley.target];
      return { side: 'defend', id: next.id, on, impactAt: next.impactAt, windowMs: rules().window[next.accepts[0]!], windows: Object.fromEntries(next.accepts.map(kind => [kind, rules().window[kind]])), accepts: next.accepts, armed: next.armed, lockedUntil: next.lockedUntil };
    }
    if (state.status !== 'acting' || !swing) return null;
    const { startedAt, impactsMs, timing } = swing;
    const ring = nextRing(swing);
    if (ring < 0 || timing[ring] === 'missed') return null;
    return { side: 'strike', id: ring, on: ['boss'], impactAt: startedAt + impactsMs[ring]!, windowMs: rules().window.parry, windows: {}, accepts: [], armed: timing[ring] === 'armed', lockedUntil: -Infinity };
  };

  if (state.boss.enraged) enrage();
  scheduler.after(0, () => beginTurn(drill ? 'boss' : start.actor));

  return {
    get difficulty() {
      return level;
    },
    setDifficulty(next) {
      level = next;
    },
    get cue() {
      return cue();
    },
    get swing() {
      return swing;
    },
    get state() {
      return state;
    },
    get now() {
      return scheduler.now;
    },
    can,
    command,
    press,
    strike,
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
