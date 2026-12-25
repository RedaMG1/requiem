import type { HeroId } from '../core/types';
import { wholeSecond } from './bossMoves';
import { clipTimeAt, coilAt } from './clipSync';
import type { Shot } from './camera';

export interface Move {
  clip: string;
  /** Instant du geste où l'arme touche, en secondes. */
  contact: number;
  /** Suite du geste après l'impact, en secondes. */
  follow?: number;
  /** Inclinaison du corps vers l'avant à l'impact, en radians. */
  lean?: number;
  /** Forgé d'un seul tenant : il porte déjà son élan et sa tenue, et se joue à sa vitesse. */
  whole?: boolean;
  /** Torsion du buste, en radians. Positive, il se déroule vers sa gauche ; négative, vers sa droite. */
  coil?: number;
  /** Buste qui se cambre en s'armant, puis se ferme sur le coup, en radians. */
  whip?: number;
  /** Temps pris pour s'armer, en ms. */
  wind?: number;
}

/** Façon d'arriver à une étape : posée, en prenant de l'élan, en s'amortissant, ou régulière. */
type Curve = 'glide' | 'dash' | 'land' | 'line';
export type Keys = readonly (readonly [at: number, value: number, curve?: Curve])[];

/** Geste joué librement, en boucle si `cycle` donne sa durée en secondes. */
interface Motion {
  from: number;
  clip: string;
  speed?: number;
  cycle?: number;
  /** Instant du geste où l'on commence, en secondes. */
  start?: number;
}
/** Coup réglé pour toucher à `impact`. */
interface Blow {
  from: number;
  move: Move;
  impact: number;
}
export type Act = Motion | Blow;

/** Coup porté : son instant, et le côté où part la lame. 1 vers la gauche de celui qui frappe, −1 vers sa droite, 0 tout droit. */
export interface Swing { impact: number; side: number }
export const swingsOf = (blows: readonly { move: Move; impact: number }[]): Swing[] => blows.map(({ move, impact }) => ({ impact, side: Math.sign(move.coil ?? 0) }));

export interface Choreography {
  melee: boolean;
  /** Distance au boss, à l'arrivée, et décalage sur le côté. */
  range: number;
  offset: number;
  acts: readonly Act[];
  /** Coups déjà réglés dans un geste d'un seul tenant. Sinon, ce sont ceux de `acts`. */
  blows?: readonly Swing[];
  /** Trajet vers la cible : 0 à sa place, 1 au contact. Négatif, il recule. */
  reach: Keys;
  /** Écart sur le côté et hauteur, en mètres. */
  side?: Keys;
  high?: Keys;
  /** Recul depuis ce trajet, en mètres. */
  recoil?: Keys;
  /** Tour sur soi-même et inclinaison, en radians. */
  turn?: Keys;
  lean?: Keys;
  crouch?: Keys;
  /** Changements de plan. `ms` à 0 : une coupe. */
  shots: readonly { at: number; shot: Shot; ms: number }[];
  /** Moments où ses pieds soulèvent la poussière. */
  dust?: readonly number[];
}

export const blowsOf = (scene: Choreography): readonly Swing[] => scene.blows ?? swingsOf(scene.acts.filter(act => 'move' in act));

const CURVES: Record<Curve, (t: number) => number> = {
  glide: t => t * t * (3 - 2 * t),
  dash: t => t ** 1.7,
  land: t => 1 - (1 - t) ** 1.9,
  line: t => t,
};

/** Valeur à l'instant `t`, entre l'étape passée et la suivante. */
export function track(t: number, keys: Keys | undefined): number {
  if (!keys?.length) return 0;
  if (t <= keys[0]![0]) return keys[0]![1];
  for (let i = 1; i < keys.length; i++) {
    const [at, value, curve = 'glide'] = keys[i]!;
    if (t >= at) continue;
    const [before, from] = keys[i - 1]!;
    return from + (value - from) * CURVES[curve]((t - before) / (at - before));
  }
  return keys.at(-1)![1];
}

const FOLLOW_SEC = 0.4;

/** Instant du geste à montrer, `elapsed` ms après son départ, pour toucher à `impact`. `rebound` : recul d'une lame parée, en secondes. */
export function clipSecond({ contact, follow = FOLLOW_SEC, whole }: Move, elapsed: number, impact: number, rebound = 0): number {
  const seconds = whole ? wholeSecond(elapsed, [impact], { contacts: [contact] }) : clipTimeAt(elapsed, impact, contact, undefined, follow);
  return Math.max(0, seconds - rebound);
}

export interface Torso { twist: number; arch: number }

/** Torsion et cambrure du buste à l'instant `t` d'un enchaînement. Entre deux coups, le plus fort des deux l'emporte. */
export function torsoAt(t: number, blows: readonly { move: Move; impact: number }[], out: Torso): Torso {
  out.twist = out.arch = 0;
  for (const { move: { coil = 0, whip = 0, wind }, impact } of blows) {
    const amount = coilAt(t - impact, wind);
    if (Math.abs(coil * amount) > Math.abs(out.twist)) out.twist = coil * amount;
    if (Math.abs(whip * amount) > Math.abs(out.arch)) out.arch = whip * amount;
  }
  return out;
}

/** Geste à montrer à l'instant `t`, où il en est, et quand il a commencé. */
export function actAt(t: number, acts: readonly Act[]): { clip: string; seconds: number; from: number } {
  let act = acts[0]!;
  for (const next of acts) if (next.from <= t) act = next;
  const { from } = act;
  const elapsed = Math.max(0, t - from);
  if ('move' in act) return { clip: act.move.clip, seconds: clipSecond(act.move, elapsed, act.impact - from), from };
  const seconds = (act.start ?? 0) + (elapsed / 1000) * (act.speed ?? 1);
  return { clip: act.clip, seconds: act.cycle ? seconds % act.cycle : seconds, from };
}

// --- Gestes ---

// Chaque `contact` est mesuré sur la lame : `tests/moves.test.ts` vérifie qu'elle est bien sur la cible à cet instant.

export const CHOP: Move = { clip: '2H_Melee_Attack_Chop', contact: 0.83, lean: 0.3, coil: -0.35, whip: 0.32, wind: 340 };
export const SWEEP: Move = { clip: '2H_Melee_Attack_Slice', contact: 0.43, lean: 0.26, coil: -0.55, whip: 0.1, wind: 320 };
const SHOVE: Move = { clip: 'Block_Attack', contact: 0.33, follow: 0.2, coil: 0.3, whip: 0.2 };
const SHOOT: Move = { clip: 'Spellcast_Shoot', contact: 0.45, follow: 0.3, coil: 0.4, whip: 0.3 };
const INVOKE: Move = { clip: 'Spellcast_Long', contact: 1.5, follow: 0.5, whip: 0.36, wind: 420 };

/** Attaques d'un seul tenant de la Duelliste, animées par Astra : à la bonne vitesse, le corps et la lame y sont déjà réglés sur chaque coup. */
export const WHOLE = {
  attack: { clip: 'Taille', sides: [1, -1, 0] },
  skill: { clip: 'Estocade', sides: [0, -1] },
  ultimate: { clip: 'Danse', sides: [1, -1, 1, 0] },
  counter: { clip: 'Contre', sides: [1, -1] },
} as const;
const whole = (id: keyof typeof WHOLE, impacts: readonly number[]) => ({
  acts: [{ from: 0, clip: WHOLE[id].clip }],
  blows: wholeSwings(id, impacts),
});
export const wholeSwings = (id: keyof typeof WHOLE, impacts: readonly number[]): Swing[] => impacts.map((impact, i) => ({ impact, side: WHOLE[id].sides[i] ?? 0 }));

const TURN = Math.PI * 2;
/** Temps de vol de la braise de la mage. */
export const BOLT_MS = 260;

const RUN = { clip: 'Running_A', cycle: 0.8 };
const HEAVY_RUN = { clip: 'Running_B', cycle: 1.067 };
/** Lame tendue sur le côté : c'est `turn` qui fait la pirouette. */
const WHIRL = { clip: '2H_Melee_Attack_Spinning' };
const HOP_BACK = 'Dodge_Backward';

type Scene = (impacts: readonly number[], end: number) => Choreography;

/** Course, deux entailles croisées, pirouette, et la lame tombe d'en haut. */
const slashes: Scene = ([a = 0, b = 0, c = 0], end) => ({
  melee: true, range: 4, offset: 0.35,
  ...whole('attack', [a, b, c]),
  reach: [[0, 0], [100, -0.05, 'land'], [a - 70, 1], [b, 1.04], [b + 120, 0.96], [c, 1.05, 'dash'], [c + 300, 1.05], [end - 90, 0]],
  side: [[0, 0], [a, -0.45], [b, 0.5], [c, 0], [end - 90, 0]],
  high: [[b + 90, 0], [c - 210, 1.1, 'land'], [c, 0, 'dash'], [c + 310, 0], [c + 520, 0.75, 'land'], [end - 90, 0, 'dash']],
  turn: [[b + 60, 0], [c - 70, TURN], [end, TURN]],
  shots: [{ at: 110, shot: 'heroAttack', ms: 0 }, { at: c - 230, shot: 'finisher', ms: 0 }],
  dust: [90, a - 80, c + 10, c + 320, end - 90],
});

/** Elle recule, arme sa lame, traverse la nef d'un trait, puis l'arrache en tournant. */
const lunge: Scene = ([a = 0, b = 0], end) => ({
  melee: true, range: 3.95, offset: 0.4,
  ...whole('skill', [a, b]),
  reach: [[0, 0], [300, -0.2, 'land'], [a - 290, -0.24], [a, 1, 'dash'], [b - 150, 1.02], [b, 0.95], [b + 250, 0.95], [end - 90, 0]],
  high: [[0, 0], [130, 0.28, 'land'], [290, 0, 'dash'], [b + 260, 0], [b + 470, 0.8, 'land'], [end - 90, 0, 'dash']],
  turn: [[b - 20, 0], [b + 250, TURN], [end, TURN]],
  shots: [{ at: 0, shot: 'draw', ms: 0 }, { at: a - 270, shot: 'lunge', ms: 0 }, { at: b - 170, shot: 'finisher', ms: 420 }],
  dust: [290, a - 280, a - 150, a, b + 270, end - 90],
});

const SHOCK_MS = 150;
/** Elle passe sous le bras du boss en tournant, et remonte en deux coups. */
const riposte: Scene = ([a = 0, b = 0], end) => ({
  melee: true, range: 3.5, offset: 0.2,
  ...whole('counter', [a, b]),
  // Le choc de la parade descend d'abord dans son bras et ses genoux : c'est de là qu'elle repart.
  acts: [{ from: 0, clip: 'Parade' }, { from: SHOCK_MS, clip: WHOLE.counter.clip, start: SHOCK_MS / 1000 }],
  reach: [[0, 0], [90, 0.02], [a - 70, 1, 'land'], [b, 1.05], [b + 260, 1.05], [end - 80, 0]],
  side: [[0, 0], [a - 170, -1, 'land'], [a, -0.55], [b, 0.35], [b + 260, 0.35], [end - 80, 0]],
  high: [[b - 10, 0], [b + 110, 0.7, 'land'], [b + 260, 0, 'dash'], [b + 280, 0], [b + 460, 0.6, 'land'], [end - 80, 0, 'dash']],
  turn: [[110, 0], [a - 50, TURN], [end, TURN]],
  shots: [{ at: 0, shot: 'counter', ms: 240 }],
  dust: [120, a - 60, b + 260, end - 80],
});

/** Course lourde, large fauchée, tour complet, et la hache s'abat. */
const axe: Scene = ([a = 0, b = 0], end) => ({
  melee: true, range: 3.6, offset: 0.9,
  acts: [
    { from: 0, ...HEAVY_RUN, speed: 1.15 },
    { from: 340, move: SWEEP, impact: a },
    { from: a + 130, ...WHIRL },
    { from: b - 380, move: { ...CHOP, follow: 0.3 }, impact: b },
    { from: b + 380, clip: HOP_BACK, speed: 0.6 },
  ],
  reach: [[0, 0], [180, -0.06, 'land'], [a - 60, 0.98], [a + 160, 1], [b - 230, 0.92], [b, 1.05, 'dash'], [b + 380, 1.05], [end - 100, 0]],
  high: [[b - 420, 0], [b - 230, 0.7, 'land'], [b, 0, 'dash'], [b + 390, 0], [b + 590, 0.45, 'land'], [end - 100, 0, 'dash']],
  turn: [[a - 330, 0], [a - 120, 0.45], [a + 70, -0.45], [b - 190, -TURN], [end, -TURN]],
  crouch: [[0, 0], [180, 0.5, 'land'], [340, 0.2], [a, 0.5], [a + 200, 0.25], [b - 230, 0], [b, 1, 'dash'], [b + 360, 0.75], [b + 590, 0.1], [end - 90, 0.65, 'land'], [end, 0]],
  lean: [[0, 0], [180, -0.06], [380, 0.36], [a, 0.22], [a + 200, 0.05], [b - 230, -0.16], [b, 0.42, 'dash'], [b + 360, 0.28], [b + 560, -0.12], [end - 90, 0.1], [end, 0]],
  shots: [{ at: 170, shot: 'heroAttack', ms: 0 }, { at: b - 330, shot: 'finisher', ms: 0 }],
  dust: [200, 420, a - 80, b, b + 400, end - 100],
});

/** Il se ramasse, charge de l'épaule, projette le boss, puis relève la hache. */
const ram: Scene = ([a = 0, b = 0], end) => ({
  melee: true, range: 2.7, offset: 0.7,
  acts: [
    { from: 0, clip: 'Blocking', cycle: 1.067 },
    { from: 400, ...RUN, speed: 1.45 },
    { from: a - 170, move: SHOVE, impact: a },
    { from: a + 130, move: SWEEP, impact: b },
    { from: b + 330, clip: HOP_BACK, speed: 0.6 },
  ],
  reach: [[0, 0], [360, -0.16, 'land'], [430, -0.16], [a, 1, 'dash'], [b - 130, 1.02], [b, 1.08], [b + 320, 1.08], [end - 100, 0]],
  high: [[b + 330, 0], [b + 540, 0.45, 'land'], [end - 100, 0, 'dash']],
  turn: [[120, 0], [380, 0.35], [a, 0.45], [a + 180, 0.6], [b, -0.3], [b + 320, -0.25], [end - 100, 0]],
  crouch: [[0, 0], [360, 0.95, 'land'], [560, 0.6], [a, 0.4], [a + 200, 0.85], [b, 0], [b + 320, 0.2], [b + 520, 0], [end - 90, 0.65, 'land'], [end, 0]],
  lean: [[0, 0], [360, 0.3], [600, 0.55], [a, 0.5], [a + 200, 0.32], [b, -0.16], [b + 320, -0.05], [end - 90, 0.1], [end, 0]],
  shots: [{ at: 0, shot: 'charge', ms: 0 }, { at: a - 240, shot: 'impact', ms: 0 }, { at: b - 200, shot: 'finisher', ms: 380 }],
  dust: [180, 330, 520, 680, 830, a, b + 340, end - 100],
});

/** Un pas dans la garde du boss, et la hache s'abat. */
const crush: Scene = ([a = 0], end) => ({
  melee: true, range: 3.0, offset: 0.3,
  acts: [
    { from: 0, clip: 'Block_Attack', speed: 1.8 },
    { from: 170, move: { ...CHOP, follow: 0.28 }, impact: a },
    { from: a + 400, clip: HOP_BACK, speed: 0.6 },
  ],
  reach: [[0, 0], [170, 0.55, 'land'], [a - 190, 0.6], [a, 1.05, 'dash'], [a + 390, 1.05], [end - 80, 0]],
  high: [[170, 0], [a - 180, 0.95, 'land'], [a, 0, 'dash'], [a + 400, 0], [a + 570, 0.35, 'land'], [end - 80, 0, 'dash']],
  turn: [[0, 0], [170, 0.4], [a, 0], [end, 0]],
  crouch: [[0, 0], [150, 0.6, 'land'], [a - 180, 0], [a, 1, 'dash'], [a + 380, 0.7], [a + 570, 0.1], [end - 70, 0.5, 'land'], [end, 0]],
  lean: [[0, 0], [150, 0.35], [a - 180, -0.2], [a, 0.45, 'dash'], [a + 380, 0.3], [end - 70, 0.08], [end, 0]],
  shots: [{ at: 0, shot: 'counter', ms: 240 }],
  dust: [160, a, a + 410, end - 80],
});

/** Elle s'élève en tournant, et lance sa braise au bout du tour. */
const mark: Scene = ([a = 0], end) => {
  const cast = a - BOLT_MS;
  return {
    melee: false, range: 4, offset: 0,
    acts: [
      { from: 0, clip: 'Spellcast_Raise', speed: 1.7 },
      { from: cast - 260, move: SHOOT, impact: cast },
    ],
    reach: [[0, 0], [cast - 120, 0.1], [cast + 70, 0.2, 'land'], [end - 100, 0]],
    high: [[0, 0], [cast - 160, 0.55, 'land'], [cast + 120, 0.5], [end - 200, 0]],
    turn: [[40, 0], [cast - 40, TURN], [end, TURN]],
    crouch: [[0, 0], [90, 0.35, 'land'], [cast - 160, 0], [end - 210, 0], [end - 150, 0.3], [end, 0]],
    lean: [[0, 0], [cast - 160, -0.16], [cast, 0.26, 'dash'], [a + 150, 0.12], [end - 100, 0]],
    shots: [{ at: 0, shot: 'heroAttack', ms: 420 }],
    dust: [60, end - 200],
  };
};

/** Elle s'élève, appelle les marques, et reste suspendue tant qu'elles éclatent. */
const shatter: Scene = (impacts, end) => {
  const first = impacts[0]!, last = impacts.at(-1)!;
  return {
    melee: false, range: 4, offset: 0,
    acts: [
      { from: 0, clip: 'Spellcast_Raise', speed: 1.35 },
      { from: first - 560, move: INVOKE, impact: first - 40 },
    ],
    reach: [[0, 0], [first - 200, 0.08], [first, 0.24, 'dash'], [last + 120, 0.24], [end - 120, 0]],
    high: [[0, 0], [first - 300, 1, 'land'], [last + 100, 0.95], [end - 200, 0]],
    turn: [[60, 0], [first - 320, TURN], [end, TURN]],
    crouch: [[0, 0], [110, 0.45, 'land'], [first - 300, 0], [end - 210, 0], [end - 140, 0.35], [end, 0]],
    lean: [[0, 0], [first - 250, -0.24], [first, 0.32, 'dash'], [last + 120, 0.24], [end - 200, 0]],
    shots: [{ at: 0, shot: 'ultimate', ms: 0 }, { at: first - 220, shot: 'requiem', ms: 0 }],
    dust: [60, end - 200],
  };
};

/** À bout portant : le souffle la renvoie en arrière. */
const blast: Scene = ([a = 0], end) => ({
  melee: false, range: 2.4, offset: -0.3,
  acts: [{ from: 0, move: SHOOT, impact: a }],
  reach: [[0, 0], [240, 0.9, 'land'], [a - 60, 0.95], [a + 200, 0.95], [end - 80, 0]],
  recoil: [[a, 0], [a + 260, 2.1, 'land'], [a + 400, 2.1], [end - 80, 0]],
  high: [[0, 0], [240, 0.2, 'land'], [a, 0.25], [a + 130, 0.5, 'land'], [a + 300, 0, 'dash']],
  turn: [[0, 0], [a - 180, TURN, 'land'], [end, TURN]],
  crouch: [[0, 0], [160, 0.5, 'land'], [a, 0.1], [a + 300, 0.6], [end - 80, 0]],
  lean: [[0, 0], [240, 0.12], [a, 0.36], [a + 120, -0.36, 'land'], [a + 420, 0.1], [end - 80, 0]],
  shots: [{ at: 0, shot: 'counter', ms: 240 }],
  dust: [60, a + 300],
});

/** La première entaille de la Taille, seule : elle s'arrête au bout du geste. */
const FIRST_CUT: Move = { clip: WHOLE.attack.clip, contact: 0.56, follow: 0.06 };

/** Contre à trois : il accourt, frappe une fois, et s'écarte. */
const together = (id: HeroId, impact: number, end: number): Choreography => {
  const start = Math.max(0, impact - 480);
  const back = Math.min(end - 80, impact + 850);
  const melee = id !== 'mage';
  const move = id === 'duelist' ? FIRST_CUT : id === 'colossus' ? { ...CHOP, follow: 0.28 } : SHOOT;
  const heavy = id === 'colossus' ? 0.9 : 0.4;
  return {
    melee, range: { duelist: 3.6, colossus: 3.1, mage: 2.9 }[id], offset: { duelist: -0.7, mage: -1.8, colossus: 1.3 }[id],
    acts: id === 'duelist'
      ? [{ from: 0, clip: 'Garde' }, { from: start, move, impact }, { from: impact + 330, clip: WHOLE.attack.clip, start: 1.6 }]
      : [{ from: 0, ...RUN, speed: 1.4 }, { from: start + 60, move, impact: melee ? impact : impact - 40 }, { from: impact + 330, clip: HOP_BACK, speed: 0.7 }],
    reach: [[start, 0], [impact - 50, melee ? 1 : 0.35], [impact + 330, melee ? 1 : 0.3], [back, 0]],
    high: [[start + 40, 0], [impact - 170, heavy, 'land'], [impact, 0, 'dash'], [impact + 340, 0], [impact + 520, 0.5, 'land'], [back, 0, 'dash']],
    ...(id !== 'duelist' && {
      crouch: [[start, 0], [impact - 170, 0], [impact, heavy, 'dash'], [impact + 330, 0.4], [back, 0.4], [end, 0]],
      lean: [[start, 0], [start + 200, 0.35], [impact - 150, -0.05], [impact, 0.36, 'dash'], [impact + 330, 0.1], [back, 0], [end, 0]],
    } satisfies Pick<Choreography, 'crouch' | 'lean'>),
    shots: [],
    dust: melee ? [start + 60, impact, back] : [],
  };
};

const STRIKES: Record<HeroId, { attack: Scene; skill: Scene; counter: Scene }> = {
  duelist: { attack: slashes, skill: lunge, counter: riposte },
  colossus: { attack: axe, skill: ram, counter: crush },
  mage: { attack: mark, skill: shatter, counter: blast },
};

export const strikeOf = (id: HeroId, type: 'attack' | 'skill', impacts: readonly number[], end: number): Choreography => STRIKES[id][type](impacts, end);
export const counterOf = (id: HeroId, impacts: readonly number[], end: number): Choreography => STRIKES[id].counter(impacts, end);
export const counterTogether = together;

/** Ce qui manque à une lame brisée pour toucher, en mètres : il frappe d’un peu plus près, et ses bras tendus font le reste. */
export const SHORT_BLADE = 0.15;
const softer = (keys: Keys | undefined, part: number): Keys => (keys ?? []).map(([at, value, curve]) => [at, value * part, curve] as const);
/** La mise en scène de la Duelliste, pour le frère : ni pirouette ni grand bond. Il court, il tombe sur sa cible, et recule comme il peut. */
export const roughly = ({ turn: _, ...scene }: Choreography): Choreography => ({
  ...scene, range: scene.range - SHORT_BLADE, side: softer(scene.side, 0.6), high: softer(scene.high, 0.45),
});
