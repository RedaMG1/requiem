import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { HitResult } from '../core/defense';
import type { DefenseKind } from '../core/types';
import type { Clock } from '../input/clock';
import type { Device } from '../input/input';
import { REBOUND_SEC, wholeSecond, type BossMove } from '../scene/bossMoves';
import { clipSecond, torsoAt, type Move, type Torso } from '../scene/choreography';
import { burstAt, reboundAt, strikeAt, weightAt } from '../scene/clipSync';
import type { Ring } from '../scene/focus';
import type { Tempo } from '../scene/tempo';
import type { TimingRing } from '../scene/timingRing';
import { createExchange, type Blow, type Exchange, type Rules } from './exchange';
import type { Impacts } from './impacts';
import type { Lens } from './lens';
import type { ShotId, Sounds } from './sound';
import type { Ui } from './ui';

/** Ce qu'un duel demande à un corps. */
export interface Fighter {
  readonly root: TransformNode;
  readonly chest: TransformNode;
  play(clip: string, options?: { loop?: boolean; fadeMs?: number; speed?: number }): void;
  hold(clip: string, seconds: number, fadeMs?: number): void;
  /** Porte son poids dans le coup. */
  bend?(weight: number, lean: number, torso: Torso): void;
  /** Son arme laisse une traînée pendant ce temps. */
  streak?(ms: number): void;
}

/** Quelqu'un à sa place. */
export interface Corner {
  fighter: Fighter;
  home: Vector3;
  idle: string;
}

export interface Assault {
  blows: readonly Blow[];
  /** Distance entre les deux au moment du choc. */
  reach: number;
  /** Tous les coups d'un seul geste, forgé d'un seul tenant. */
  whole?: BossMove;
  /** Bruit d'annonce, puis bruit du geste avant chaque choc. */
  windup?: ShotId;
  whip?: ShotId;
  /** Le bruit de deux armes qui se rencontrent. */
  clash: readonly ShotId[];
  dust: 'wood' | 'steel';
  /** Rien à défendre : ni cercle, ni ralenti, ni appui. Le coup porte. */
  sure?: boolean;
}

export interface Duel {
  /** Une attaque à défendre. `onHit` est appelé à chaque coup tombé. */
  start(attacker: Corner, defender: Corner, assault: Assault, onHit?: (result: HitResult, blow: Blow) => void): Exchange;
  /** L'attaque est finie, et chacun est revenu à sa place. */
  readonly idle: boolean;
  /** Le cercle montré en ce moment. */
  readonly ring: Ring | null;
  press(kind: DefenseKind, gameMs: number): boolean;
  frame(dtMs: number, device: Device): void;
  stop(): void;
}

const RETURN_MS = 620;
const LINGER_MS = 260;
const PARRY = { clip: 'Parade', ms: 420 };
const DODGE = { clip: 'Esquive', ms: 480 };
const JUMP = { clip: 'Jump_Full_Short', ms: 640, speed: 1.75, high: 1.15 };
const HIT = { clip: 'Hit_A', ms: 520 };
const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const UPRIGHT: Torso = { twist: 0, arch: 0 };

export function createDuel(deps: { clock: Clock; tempo: Tempo; ring: TimingRing; lens: Lens; sound: Sounds; ui: Ui; impacts: Impacts; rules: () => Rules }): Duel {
  const { clock, tempo, ring, lens, sound, ui, impacts, rules } = deps;
  let live: { attacker: Corner; defender: Corner; assault: Assault; exchange: Exchange; impacts: number[]; torso: { move: Move; impact: number }[]; onHit?: (result: HitResult, blow: Blow) => void; whipped: number; parriedAt: number } | null = null;
  /** Le geste du défenseur en ce moment. */
  let act: { kind: 'parry' | 'dodge' | 'jump' | 'hit'; at: number; struck: boolean; side: number } | null = null;
  let clashes = 0;
  let sides = 0;
  const from = new Vector3(), goal = new Vector3(), way = new Vector3(), aside = new Vector3(), at = new Vector3();
  const points = [at];
  const torso: Torso = { twist: 0, arch: 0 };

  const contact = (corner: Corner) => {
    at.copyFrom(corner.fighter.chest.getAbsolutePosition());
    return at;
  };
  const begin = (kind: NonNullable<typeof act>['kind'], struck: boolean) => {
    const { fighter } = live!.defender;
    act = { kind, at: clock.now, struck, side: sides++ % 2 ? 1 : -1 };
    if (kind === 'parry') fighter.hold(PARRY.clip, 0, struck ? 40 : 60);
    if (kind === 'dodge') fighter.play(DODGE.clip, { fadeMs: 45 });
    if (kind === 'jump') fighter.play(JUMP.clip, { fadeMs: 60, speed: JUMP.speed });
    if (kind === 'hit') fighter.play(HIT.clip, { fadeMs: 40 });
  };

  const land = (result: HitResult) => {
    const { assault, attacker, defender, exchange, onHit } = live!;
    const blow = exchange.blows[result.id]!;
    const point = contact(defender);
    // Au point où les armes se croisent, entre les deux corps.
    point.x -= way.x * 0.62;
    point.z -= way.z * 0.62;
    point.y += 0.18;
    switch (result.outcome) {
      case 'parried':
        act = { kind: 'parry', at: clock.now, struck: true, side: 1 };
        live!.parriedAt = clock.now;
        impacts.burst(assault.dust, point, result.perfect ? 1 : 0.7);
        if (assault.dust === 'steel') impacts.burst('flash', point);
        defender.fighter.streak?.(200);
        sound.play(assault.clash[clashes++ % assault.clash.length]!, { volume: result.perfect ? 1 : 0.85 });
        if (result.perfect) sound.play(assault.dust === 'steel' ? 'perfect' : 'p-perfect', { volume: assault.dust === 'steel' ? 0.8 : 0.35 });
        tempo.hitStop(result.perfect ? 110 : 60);
        lens.punch(result.perfect ? 0.9 : 0.5);
        lens.shake(assault.dust === 'steel' ? 0.32 : 0.12);
        ui.verdict(result.perfect ? 'Parfait' : 'Paré', result.perfect ? 'perfect' : 'good');
        break;
      case 'dodged':
      case 'jumped':
        ui.verdict(result.outcome === 'dodged' ? 'Esquivé' : 'Sauté', 'good');
        break;
      case 'hit':
        begin('hit', true);
        sound.play(assault.dust === 'steel' ? 'hit' : 'p-tap', { volume: assault.dust === 'steel' ? 0.9 : 0.8 });
        tempo.hitStop(assault.dust === 'steel' ? 90 : 40);
        lens.shake(assault.dust === 'steel' ? 0.55 : 0.18);
        if (result.miss === 'none' && !assault.sure) ui.verdict('Trop tard', 'bad');
    }
    void attacker;
    onHit?.(result, blow);
  };

  const moveAttacker = (t: number) => {
    const { attacker, defender, assault, exchange, impacts: moments, torso: coils, parriedAt } = live!;
    const { fighter, home } = attacker;
    defender.home.subtractToRef(home, way);
    const distance = way.length();
    way.scaleInPlace(1 / distance);
    way.scaleToRef(Math.max(0, distance - assault.reach), goal).addInPlace(home);
    const { index, elapsed, impact } = strikeAt(t, moments);
    const { move } = exchange.blows[index]!;
    const { whole } = assault;
    const rebound = reboundAt(clock.now - parriedAt);
    const last = moments.at(-1)!;
    if (whole) fighter.hold(whole.clip, Math.max(0, wholeSecond(t, moments, whole) - rebound * REBOUND_SEC), 140);
    else if (move) fighter.hold(move.clip, clipSecond(move, elapsed, impact, rebound * 0.18), 100);
    let weight = 0, lean = 0;
    for (let i = 0; i < moments.length; i++) {
      const w = weightAt(t, moments[i]!);
      weight = Math.max(weight, w);
      lean = Math.max(lean, w * (exchange.blows[i]!.move?.lean ?? 0));
    }
    const arrive = ease(clamp(t / (moments[0]! * 0.72)));
    const leave = ease(clamp((t - last - LINGER_MS) / RETURN_MS));
    Vector3.LerpToRef(from, goal, arrive * (1 - leave), fighter.root.position);
    if (leave > 0) Vector3.LerpToRef(goal, home, leave, fighter.root.position);
    way.scaleToRef(weight * 0.3 - rebound * 0.4, aside);
    fighter.root.position.addInPlace(aside);
    torsoAt(t, coils, torso);
    torso.twist *= 1 - rebound;
    fighter.bend?.(whole ? 0 : weight * 0.6 * (1 - rebound), lean * (1 - rebound), torso);
    if (index > live!.whipped && moments[index]! - t < 170) {
      live!.whipped = index;
      fighter.streak?.(330);
      if (assault.whip) sound.play(assault.whip, { volume: 0.8, rate: 0.95 + 0.1 * (index % 2) });
    }
    return t > last + LINGER_MS + RETURN_MS;
  };

  const moveDefender = () => {
    const { fighter, home, idle } = live!.defender;
    if (!act) return fighter.root.position.copyFrom(home);
    const t = clock.now - act.at;
    const { root } = fighter;
    // `way` va de l'attaquant vers lui : son dos est de ce côté.
    if (act.kind === 'parry') {
      if (act.struck) fighter.hold(PARRY.clip, t / 1000, 60);
      way.scaleToRef(act.struck ? 0.2 * burstAt(t, 70, PARRY.ms) : 0, aside);
      root.position.copyFrom(home).addInPlace(aside);
      if (act.struck && t > PARRY.ms) rest(idle);
      // Prêt trop longtemps sans que rien ne vienne : le coup a été annulé.
      else if (!act.struck && t > 900) rest(idle);
      return;
    }
    if (act.kind === 'dodge') {
      const burst = burstAt(t, 130, DODGE.ms);
      aside.set(-way.z * act.side, 0, way.x * act.side).scaleInPlace(1.15 * burst);
      root.position.copyFrom(home).addInPlace(aside);
      root.position.x += way.x * 0.35 * burst;
      root.position.z += way.z * 0.35 * burst;
      if (t > DODGE.ms) rest(idle);
      return;
    }
    if (act.kind === 'jump') {
      root.position.copyFrom(home);
      root.position.y += JUMP.high * Math.sin(Math.PI * clamp(t / JUMP.ms));
      if (t <= JUMP.ms) return;
      sound.play('p-earth2', { volume: 1.6 });
      rest(idle);
      return;
    }
    way.scaleToRef(0.45 * burstAt(t, 110, HIT.ms), aside);
    root.position.copyFrom(home).addInPlace(aside);
    if (t > HIT.ms) rest(idle);
  };
  const rest = (idle: string) => {
    act = null;
    live!.defender.fighter.play(idle, { loop: true, fadeMs: 200 });
  };

  return {
    start(attacker, defender, assault, onHit) {
      const moments = assault.blows.map(({ at: impact, travel = 0 }) => impact - travel);
      from.copyFrom(attacker.fighter.root.position);
      live = {
        attacker, defender, assault, impacts: moments, exchange: createExchange(assault.blows, clock.now, rules),
        torso: assault.blows.flatMap(({ move }, i) => (move ? [{ move, impact: moments[i]! }] : [])), whipped: -1, parriedAt: -Infinity, ...(onHit && { onHit }),
      };
      act = null;
      if (assault.windup) sound.play(assault.windup, { volume: 0.8 });
      sound.play(assault.dust === 'steel' ? 'p-crown' : 'p-cloth2', { volume: assault.dust === 'steel' ? 0.8 : 0.5 });
      return live.exchange;
    },
    get idle() {
      return live === null;
    },
    get ring() {
      return live && !live.assault.sure ? live.exchange.ring(clock.now) : null;
    },
    press(kind, gameMs) {
      if (!live || live.exchange.over || live.assault.sure) return false;
      const result = live.exchange.press(kind, gameMs);
      if (result === 'armed') {
        begin(kind, false);
        if (kind !== 'parry') sound.play(kind);
        sound.play(kind === 'parry' ? 'p-cloth1' : 'p-cloth3', { volume: 0.7 });
      } else if (result === 'early') ui.verdict('Trop tôt', 'bad');
      else if (result === 'late') ui.verdict('Trop tard', 'bad');
      else if (result === 'wrong') ui.verdict('Pas celle-là', 'bad');
      return result !== 'idle';
    },
    frame(dtMs, device) {
      void dtMs;
      if (!live) return;
      const now = clock.now;
      const { exchange } = live;
      const back = moveAttacker(now - exchange.startedAt);
      for (const result of exchange.resolve(now)) land(result);
      moveDefender();
      const { sure } = live.assault;
      const closing = sure ? null : exchange.ring(now);
      contact(live.defender);
      at.y -= 0.18;
      ring.show(closing, points, exchange.armed, device);
      const speed = sure ? 1 : exchange.focus(now);
      tempo.focus(speed);
      lens.focus(speed < 1 ? 1 : 0);
      if (!back || !exchange.over || act) return;
      const { attacker, defender } = live;
      attacker.fighter.root.position.copyFrom(attacker.home);
      defender.fighter.root.position.copyFrom(defender.home);
      attacker.fighter.bend?.(0, 0, UPRIGHT);
      attacker.fighter.play(attacker.idle, { loop: true, fadeMs: 260 });
      ring.show(null, points, false, device);
      live = null;
    },
    stop() {
      if (live) {
        live.attacker.fighter.bend?.(0, 0, UPRIGHT);
        live = null;
      }
      act = null;
      tempo.focus(1);
      lens.focus(0);
      ring.clear();
    },
  };
}
