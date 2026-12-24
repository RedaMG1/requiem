import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { describe, expect, test, vi } from 'vitest';
import { createCombat, type Combat, type CombatStart } from '../src/core/combat';
import { HERO_IDS, type ActorId, type HeroId } from '../src/core/types';
import { BOSS_ATTACKS, type BossAttackId } from '../src/data/boss';
import { createAutoplay } from '../src/dev/autoplay';
import { createDirector } from '../src/scene/director';
import type { SceneRig } from '../src/scene/engine';
import { bossTurn, defend, setup } from './helpers';

const HOMES: Record<ActorId, Vector3> = { duelist: new Vector3(0, 0, 4), colossus: new Vector3(3.5, 0, 4.5), mage: new Vector3(-3, 0, 5.1), boss: new Vector3(0, 0, -3.4) };

/** Leur fin rejoint leur début. */
const LOOPS = new Set(['Running_A', 'Running_B', 'Blocking']);

/** Scène sans image : des positions, et la liste de ce qu'on lui demande. */
function fakeRig() {
  const actor = (id: ActorId) => {
    let clip = 'Idle';
    let held: number | null = null;
    let renewed = false;
    const cuts: string[] = [];
    return {
      /** Gestes qui changent d'instant d'un coup, sans avoir annoncé un nouveau départ. */
      cuts,
      renew: () => { renewed = true; },
      root: { position: HOMES[id].clone(), rotation: new Vector3(0, id === 'boss' ? 0 : Math.PI, 0) },
      crouch: 0,
      twist: 0,
      arch: 0,
      get clip() { return clip; },
      play: vi.fn((name: string) => { clip = name; held = null; }),
      setClipTime: vi.fn((name: string, seconds: number) => {
        if (!Number.isFinite(seconds) || seconds < 0) throw new Error(`temps invalide ${seconds} pour ${name}`);
        if (!renewed && !LOOPS.has(name) && held !== null && clip === name && Math.abs(seconds - held) > 0.1) cuts.push(`${name} ${held.toFixed(2)} → ${seconds.toFixed(2)}`);
        renewed = false;
        clip = name;
        held = seconds;
      }),
    };
  };
  const actors = { duelist: actor('duelist'), colossus: actor('colossus'), mage: actor('mage'), boss: actor('boss') };
  const camera = { blend: vi.fn(), cut: vi.fn(), shake: vi.fn(), punch: vi.fn(), focus: vi.fn(), update: vi.fn() };
  const gaze: Record<ActorId, ActorId | null> = { duelist: 'boss', colossus: 'boss', mage: 'boss', boss: null };
  const rig = { stature: 1, actors, gaze, homes: HOMES, facing: (id: ActorId) => (id === 'boss' ? 0 : Math.PI), camera, candles: { setLit: vi.fn() }, crown: { snuff: vi.fn() }, setDawn: vi.fn(), costumes: { boss: { setCracks: vi.fn() } } };
  return { rig: rig as unknown as SceneRig, actors, camera, gaze };
}

test.each(HERO_IDS)('ultime de %s : une coupe franche, la caméra ne traverse personne', id => {
  const { combat } = setup({ actor: id, ap: { [id]: 6 }, marks: 2 });
  const { rig, camera } = fakeRig();
  const director = createDirector(rig, combat, () => false);
  combat.command({ type: 'ultimate' });
  for (let t = 0; t < 500; t += 8) {
    combat.advance(8);
    director.update(8);
    // La Duelliste part de sa place : on ne passe de profil que quand elle entre dans ce plan.
    if (id === 'duelist' && t < 250) expect(camera.cut).not.toHaveBeenCalled();
  }
  expect(camera.cut).toHaveBeenCalledWith('ultimate', id);
  expect(camera.blend.mock.calls.some(c => c[0] === 'ultimate')).toBe(false);
});

describe('« Réduire les effets »', () => {
  test.each([[false, true], [true, false]])('option %s → secousse %s', (reduced, shaken) => {
    const run = bossTurn({ attack: 'wave' });
    const { rig, camera } = fakeRig();
    createDirector(rig, run.combat, () => reduced);
    defend(run.combat);
    expect(camera.shake.mock.calls.length > 0).toBe(shaken);
  });
});

describe('chacun retrouve sa place', () => {
  const settle = (start: CombatStart, act: (run: ReturnType<typeof setup>) => void) => {
    const run = setup(start);
    const { rig, actors } = fakeRig();
    const director = createDirector(rig, run.combat, () => false);
    act(run);
    for (let i = 0; i < 700 && (run.combat.state.status === 'acting' || i < 5); i++) {
      run.combat.advance(8);
      director.update(8);
    }
    return actors;
  };
  test.each(HERO_IDS)('après l’ultime : %s', hero => {
    const actors = settle({ actor: hero, ap: { [hero]: 6 }, marks: 2 }, ({ combat }) => combat.command({ type: 'ultimate' }));
    expect(Vector3.Distance(actors[hero].root.position, HOMES[hero])).toBeLessThan(1e-6);
    expect(actors[hero].root.rotation.asArray()).toEqual([0, Math.PI, 0]);
    expect(actors[hero].crouch).toBe(0);
  });
});

describe('pas de saut d’une image à l’autre', () => {
  /** Plus grand déplacement en une image de 8 ms, pour chacun. */
  const largestStep = (start: CombatStart, opening: BossAttackId[], drive: (combat: Combat, now: number) => void, ms = 9000) => {
    const combat = createCombat({ seed: 1, start, opening });
    const { rig, actors } = fakeRig();
    const director = createDirector(rig, combat, () => false);
    const before = Object.values(actors).map(a => a.root.position.clone());
    let worst = 0;
    for (let t = 0; t < ms; t += 8) {
      drive(combat, t);
      combat.advance(8);
      director.update(8);
      Object.values(actors).forEach((a, i) => {
        worst = Math.max(worst, Vector3.Distance(a.root.position, before[i]!));
        before[i]!.copyFrom(a.root.position);
      });
    }
    return { worst, actors, combat };
  };
  const attack = (combat: Combat) => void (combat.state.status === 'hero' && combat.command({ type: 'attack' }));

  test('coup fatal : l’attaquant rentre à sa place en glissant', () => {
    const { worst, actors, combat } = largestStep({ bossHp: 30 }, [], attack);
    expect(combat.state.status).toBe('victory');
    expect(worst).toBeLessThan(0.35);
    expect(Vector3.Distance(actors.duelist.root.position, HOMES.duelist)).toBeLessThan(1e-6);
  });
  test('coup fatal : la couronne du boss s’éteint, et le jour se lève', () => {
    const combat = createCombat({ seed: 1, start: { bossHp: 30 } });
    const { rig } = fakeRig();
    createDirector(rig, combat, () => false);
    combat.advance(0);
    combat.command({ type: 'attack' });
    combat.advance(2000);
    expect(rig.crown.snuff).toHaveBeenCalledTimes(1);
    expect(rig.setDawn).toHaveBeenCalledWith(1);
  });
  /** Ce qu'un corps peut faire en 8 ms sans qu'on voie un saut : mètres, radians, flexion. Une pirouette tourne vite. */
  const LIMITS = { x: 0.24, y: 0.24, z: 0.32, lean: 0.08, turn: 0.3, roll: 0.08, crouch: 0.12, twist: 0.13, arch: 0.13 };
  test.each(['average', 'expert', 'none'])('des combats entiers joués par « %s » : personne ne se téléporte ni ne se redresse d’un coup', profile => {
    const jumps: Record<string, number> = {};
    for (let seed = 1; seed <= 8; seed++) {
      const combat = createCombat({ seed });
      let last = '';
      combat.on(e => { last = e.type; });
      const { rig, actors } = fakeRig();
      const director = createDirector(rig, combat, () => false);
      const advance = createAutoplay(combat, profile, seed);
      const pose = (id: ActorId) => {
        const { root: { position, rotation }, crouch, twist, arch } = actors[id];
        return { x: position.x, y: position.y, z: position.z, lean: rotation.x, turn: rotation.y, roll: rotation.z, crouch, twist, arch };
      };
      const ids = Object.keys(actors) as ActorId[];
      const before = Object.fromEntries(ids.map(id => [id, pose(id)])) as Record<ActorId, ReturnType<typeof pose>>;
      for (let i = 0, over = 0; i < 40000 && over < 200; i++) {
        if (['victory', 'defeat'].includes(combat.state.status)) over += 1;
        else advance(8);
        director.update(8);
        for (const id of ids) {
          const now = pose(id);
          for (const key of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
            // Un tour complet ramène au même endroit.
            const step = key === 'turn' ? Math.abs(Math.asin(Math.sin((now.turn - before[id].turn) / 2))) * 2 : Math.abs(now[key] - before[id][key]);
            if (step > LIMITS[key]) jumps[`${id} ${key} après ${last}`] = Math.max(jumps[`${id} ${key} après ${last}`] ?? 0, step);
          }
          before[id] = now;
        }
      }
    }
    expect(jumps).toEqual({});
  });
  test.each([200, 330])('Fureur parée puis sautée %i ms avant l’onde : on contre-attaque sans tomber d’un coup', early => {
    const run = createCombat({ seed: 1, start: { actor: 'boss', enraged: true }, opening: ['fury'] });
    const { rig, actors } = fakeRig();
    const director = createDirector(rig, run, () => false);
    const { hits } = BOSS_ATTACKS.fury;
    const presses = hits.map(h => ({ at: h.at - (h.kind === 'wave' ? early : 40), kind: h.kind === 'wave' ? 'jump' as const : 'parry' as const }));
    let countered = false;
    let highest = 0;
    let worst = 0;
    run.on(e => { if (e.type === 'counter') countered = true; });
    const heights = () => HERO_IDS.map(id => actors[id].root.position.y);
    let before = heights();
    for (let t = 0; t < 8000; t += 8) {
      while (presses[0] && presses[0].at <= t) run.press(presses.shift()!.kind, run.now);
      run.advance(8);
      director.update(8);
      const now = heights();
      if (countered) highest = Math.max(highest, ...before);
      worst = Math.max(worst, ...now.map((y, i) => Math.abs(y - before[i]!)));
      before = now;
    }
    expect(countered).toBe(true);
    expect(highest).toBeGreaterThan(0.3);
    expect(worst).toBeLessThan(0.24);
  });
  test('défaite : le boss recule sans se téléporter', () => {
    const { worst, combat } = largestStep({ actor: 'boss', hp: { duelist: 10, colossus: 10, mage: 10 } }, ['sweep'], () => {});
    expect(combat.state.status).toBe('defeat');
    expect(worst).toBeLessThan(0.35);
  });
  test('brisé au contact : il s’effondre en revenant à sa place', () => {
    const { worst, actors } = largestStep({ actor: 'boss', rupture: 95 }, ['slash'], (combat, t) => t === 864 && combat.press('parry', combat.now), 3000);
    expect(worst).toBeLessThan(0.35);
    expect(Vector3.Distance(actors.boss.root.position, HOMES.boss)).toBeLessThan(0.01);
  });
});

test('brisé, puis en colère : il retombe à genoux après la scène', () => {
  const combat = createCombat({ seed: 1, start: { actor: 'mage', broken: true, bossHp: 1020 } });
  const { rig, actors } = fakeRig();
  const director = createDirector(rig, combat, () => false);
  combat.advance(0);
  combat.command({ type: 'attack' });
  for (let i = 0; i < 700; i++) {
    combat.advance(8);
    director.update(8);
  }
  expect(combat.state.boss).toMatchObject({ enraged: true, broken: true });
  expect(actors.boss.clip).toBe('Sit_Floor_Down');
  expect(actors.boss.crouch).toBeGreaterThan(0.5);
});
test('un héros tombé pendant une esquive ne reste pas de travers', () => {
  const combat = createCombat({ seed: 1, start: { actor: 'boss', hp: { duelist: 10, colossus: 10, mage: 10 } }, opening: ['chain'] });
  const { rig, actors } = fakeRig();
  const director = createDirector(rig, combat, () => false);
  for (let t = 0; t < 1500; t += 8) {
    if (t === 720) combat.press('dodge', combat.now);
    combat.advance(8);
    director.update(8);
  }
  for (const id of HERO_IDS) expect(actors[id].root.rotation.z).toBe(0);
});

describe('contre-attaque', () => {
  const counter = (attack: BossAttackId, at: number) => {
    const { combat } = bossTurn({ attack });
    const { rig, actors, camera } = fakeRig();
    const director = createDirector(rig, combat, () => false);
    const closest = Object.fromEntries(HERO_IDS.map(id => [id, Infinity])) as Record<HeroId, number>;
    let heroes: readonly HeroId[] = [];
    combat.on(e => { if (e.type === 'counter') heroes = e.heroes; });
    for (let t = 0; combat.state.status === 'boss' && t < 6000; t += 8) {
      if (t >= at && t < at + 8) combat.press('parry', combat.now);
      combat.advance(8);
      director.update(8);
      if (heroes.length) for (const id of HERO_IDS) closest[id] = Math.min(closest[id], Vector3.Distance(actors[id].root.position, actors.boss.root.position));
    }
    return { heroes, closest, camera, actors };
  };
  test('le héros va chercher le boss là où il est', () => {
    const { heroes, closest, camera } = counter('slash', 800);
    expect(heroes).toHaveLength(1);
    expect(closest[heroes[0]!]).toBeLessThan(3.4);
    expect(camera.blend.mock.calls.some(c => c[0] === 'counter')).toBe(true);
  });
  test('Fauche parée : les trois s’avancent, et chacun revient', () => {
    const { heroes, closest, actors, camera } = counter('sweep', 1296);
    expect(heroes).toHaveLength(3);
    // Bras tendu, sa rapière porte plus loin que la hache.
    expect(closest.duelist).toBeLessThan(3.8);
    expect(closest.colossus).toBeLessThan(3.6);
    expect(camera.blend.mock.calls.some(c => c[0] === 'together')).toBe(true);
    for (const id of HERO_IDS) expect(Vector3.Distance(actors[id].root.position, HOMES[id])).toBeLessThan(0.02);
  });
});

test('le boss encaisse dans le sens de la lame : d’un côté, puis de l’autre', () => {
  const combat = createCombat({ seed: 1, start: { actor: 'duelist' } });
  const { rig, actors } = fakeRig();
  const director = createDirector(rig, combat, () => false);
  combat.advance(0);
  combat.command({ type: 'attack' });
  const twists: number[] = [];
  for (let t = 0; t < 1100; t += 8) {
    combat.advance(8);
    director.update(8);
    twists.push(actors.boss.twist);
  }
  // Sa première entaille part vers sa gauche à elle : c'est la droite du boss, qui lui fait face.
  expect(Math.min(...twists.slice(70, 100))).toBeLessThan(-0.08);
  expect(Math.max(...twists.slice(100))).toBeGreaterThan(0.08);
});

test.each(['colossus', 'mage'] as const)('ultime de %s : le boss encaisse ce coup-là, pas le côté de l’attaque d’avant', id => {
  const peak = (first: boolean) => {
    const combat = createCombat({ seed: 1, start: { actor: id, ap: { [id]: 9 }, marks: 2 } });
    const { rig, actors } = fakeRig();
    const director = createDirector(rig, combat, () => false);
    const until = (done: () => boolean) => {
      let most = 0;
      for (let i = 0; i < 4000 && !done(); i++) {
        if (combat.state.status === 'hero' && combat.state.actor !== id) combat.command({ type: 'attack' });
        combat.advance(8);
        director.update(8);
        if (Math.abs(actors.boss.twist) > Math.abs(most)) most = actors.boss.twist;
      }
      return most;
    };
    const mine = () => combat.state.status === 'hero' && combat.state.actor === id;
    combat.advance(0);
    if (first) {
      combat.command({ type: 'attack' });
      until(() => combat.state.status !== 'acting');
      until(mine);
    }
    combat.command({ type: 'ultimate' });
    return until(() => combat.state.status !== 'acting');
  };
  expect(peak(true)).toBeCloseTo(peak(false), 1);
});

test('une parade renvoie le boss en arrière', () => {
  const push = (parry: boolean) => {
    const { combat } = bossTurn({ attack: 'slash', target: 'duelist' });
    const { rig, actors } = fakeRig();
    // Le directeur écoute avant l'attaque : on rejoue le tour depuis son début.
    const run = createCombat({ seed: 1, start: { actor: 'boss' }, opening: ['slash'] });
    const director = createDirector(rig, run, () => false);
    void combat;
    for (let t = 0; t < 990; t += 10) {
      if (parry && t === 830) run.press('parry', run.now);
      run.advance(10);
      director.update(8);
    }
    return actors.boss.root.position.z;
  };
  expect(push(true)).toBeLessThan(push(false) - 0.3);
});

test.each<[string, BossAttackId[]]>([
  ['expert', []], ['average', []], ['none', []],
  ['average', ['sweep', 'pierce', 'wave', 'chain', 'sweep', 'pierce']],
])('un combat entier joué par « %s » (ouverture %j) ne casse rien', (profile, opening) => {
  for (let seed = 1; seed <= 8; seed++) {
    const combat = createCombat({ seed, opening });
    const { rig, actors } = fakeRig();
    const director = createDirector(rig, combat, () => false);
    const advance = createAutoplay(combat, profile, seed);
    for (let i = 0; i < 40000 && !['victory', 'defeat'].includes(combat.state.status); i++) {
      advance(16);
      director.update(8);
      for (const { root } of Object.values(actors)) {
        if (!root.position.asArray().every(Number.isFinite)) throw new Error('position invalide');
        if (Math.abs(root.position.x) > 8 || root.position.y > 4 || root.position.y < -0.01) throw new Error(`hors du décor : ${root.position}`);
      }
    }
    expect(['victory', 'defeat']).toContain(combat.state.status);
  }
});

describe('regards', () => {
  const watch = (start: CombatStart, opening: BossAttackId[] = ['slash']) => {
    const combat = createCombat({ seed: 1, start, opening });
    const { rig, gaze } = fakeRig();
    createDirector(rig, combat, () => false);
    let targets: readonly HeroId[] = [];
    combat.on(e => { if (e.type === 'bossAttack') targets = e.targets; });
    combat.advance(0);
    return { combat, gaze, targets };
  };
  test('au tour d’un héros, le boss le surveille', () => {
    expect(watch({ actor: 'mage' }).gaze.boss).toBe('mage');
  });
  test('il fixe celui qu’il va frapper', () => {
    const { gaze, targets } = watch({ actor: 'boss' });
    expect(targets).toHaveLength(1);
    expect(gaze.boss).toBe(targets[0]);
  });
  test('un coup pour tous : il regarde devant lui', () => {
    expect(watch({ actor: 'boss' }, ['sweep']).gaze.boss).toBeNull();
  });
  test('brisé, il baisse la tête, puis reprend sa garde', () => {
    const { gaze, combat } = watch({ actor: 'boss', rupture: 95 });
    combat.advance(860);
    combat.press('parry', combat.now);
    while (!combat.state.boss.broken) combat.advance(10);
    expect(gaze.boss).toBeNull();
    for (let i = 0; i < 4000 && combat.state.boss.broken; i++) {
      if (combat.state.status === 'hero') combat.command({ type: 'attack' });
      combat.advance(10);
      if (combat.state.boss.broken) expect(gaze.boss).toBeNull();
    }
    expect(gaze.boss).not.toBeNull();
  });
  test('un héros à terre ne regarde plus rien, relevé il regarde le boss', () => {
    const { gaze, combat } = watch({ actor: 'boss', hp: { duelist: 10, colossus: 10, mage: 10 }, ap: { duelist: 9, colossus: 9, mage: 9 } });
    combat.advance(1500);
    const fallen = HERO_IDS.find(id => combat.state.heroes[id].hp === 0)!;
    expect(gaze[fallen]).toBeNull();
    while (combat.state.status !== 'hero') combat.advance(10);
    expect(combat.command({ type: 'revive', target: fallen })).toBe(true);
    for (let i = 0; i < 300; i++) combat.advance(10);
    expect(gaze[fallen]).toBe('boss');
  });
});

describe('aucun geste ne change d’instant sans fondu', () => {
  const cuts = (attack: BossAttackId, start: CombatStart, early: number) => {
    const { combat } = bossTurn({ attack, target: 'duelist' }, start);
    const { rig, actors } = fakeRig();
    const director = createDirector(rig, combat, () => false);
    const presses = BOSS_ATTACKS[attack].hits.map(({ at, kind }) => ({ at: at - early, kind: kind === 'wave' ? 'jump' : 'parry', done: false }) as const).map(p => ({ ...p, done: false }));
    for (let t = 0; t < 9000; t += 8) {
      for (const press of presses) if (!press.done && combat.now >= press.at) { press.done = true; combat.press(press.kind, combat.now); }
      combat.advance(8);
      director.update(8);
    }
    return Object.values(actors).flatMap(a => a.cuts);
  };
  test.each<[BossAttackId, CombatStart, number]>([['chain', {}, 140], ['fury', { enraged: true }, 40], ['fury', { enraged: true }, 140], ['sweep', {}, 40], ['slash', {}, 40]])('%s, tout paré', (attack, start, early) => {
    expect(cuts(attack, start, early)).toEqual([]);
  });
});

describe('la Duelliste, avec ses gestes à elle', () => {
  /** Dernier instant demandé pour ce geste. */
  const shown = (actor: { setClipTime: { mock: { calls: unknown[][] } } }, clip: string) => actor.setClipTime.mock.calls.filter(c => c[0] === clip).map(c => c[1] as number);

  test('ultime : la Danse suit l’horloge du jeu, et elle est face au boss à chaque coup', () => {
    const { combat } = setup({ actor: 'duelist', ap: { duelist: 6 } });
    const { rig, actors } = fakeRig();
    const director = createDirector(rig, combat, () => false);
    combat.advance(0);
    combat.command({ type: 'ultimate' });
    const { root } = actors.duelist;
    for (let t = 8; t <= 2400; t += 8) {
      combat.advance(8);
      director.update(8);
      expect(shown(actors.duelist, 'Danse').at(-1)).toBeCloseTo(t / 1000, 3);
      if (![904, 1304, 1704, 2352].includes(t)) continue;
      const toBoss = actors.boss.root.position.subtract(root.position);
      const off = root.rotation.y - Math.atan2(toBoss.x, toBoss.z);
      expect(Math.abs(Math.sin(off / 2))).toBeLessThan(0.15);
    }
    expect([actors.duelist.crouch, root.rotation.x, actors.duelist.twist]).toEqual([0, 0, 0]);
  });

  test('parade : la lame se met en travers, et n’encaisse qu’au moment du choc', () => {
    const { combat } = bossTurn({ attack: 'slash', target: 'duelist' });
    const { rig, actors } = fakeRig();
    const director = createDirector(rig, combat, () => false);
    const [hit] = BOSS_ATTACKS.slash.hits;
    let parriedAt = Infinity;
    combat.on(e => {
      if (e.type === 'hitResolved' && e.result.outcome === 'parried') parriedAt = combat.now;
    });
    const seen: [number, number][] = [];
    for (let t = 0; t < hit!.at + 200; t += 8) {
      if (t >= hit!.at - 100 && t < hit!.at - 92) combat.press('parry', combat.now);
      combat.advance(8);
      director.update(8);
      const last = shown(actors.duelist, 'Parade').at(-1);
      if (last !== undefined) seen.push([combat.now, last]);
    }
    expect(parriedAt).toBeLessThan(Infinity);
    const before = seen.filter(([at]) => at < parriedAt);
    expect(before.length).toBeGreaterThan(5);
    expect(before.every(([, seconds]) => seconds === 0)).toBe(true);
    expect(seen.find(([at]) => at >= parriedAt + 100)![1]).toBeGreaterThan(0.08);
  });
});
