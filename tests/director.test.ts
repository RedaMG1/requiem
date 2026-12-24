import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { describe, expect, test, vi } from 'vitest';
import { createCombat, type Combat, type CombatStart } from '../src/core/combat';
import { HERO_IDS, type ActorId } from '../src/core/types';
import type { BossAttackId } from '../src/data/boss';
import { createAutoplay } from '../src/dev/autoplay';
import { createDirector } from '../src/scene/director';
import type { SceneRig } from '../src/scene/engine';
import { bossTurn, defend, setup } from './helpers';

const HOMES: Record<ActorId, Vector3> = { duelist: new Vector3(0, 0, 4), colossus: new Vector3(3.5, 0, 4.5), mage: new Vector3(-3, 0, 5.1), boss: new Vector3(0, 0, -3.4) };

/** Scène sans image : des positions, et la liste de ce qu'on lui demande. */
function fakeRig() {
  const actor = (id: ActorId) => {
    let clip = 'Idle';
    return {
      root: { position: HOMES[id].clone(), rotation: new Vector3(0, id === 'boss' ? 0 : Math.PI, 0) },
      crouch: 0,
      get clip() { return clip; },
      has: () => true,
      play: vi.fn((name: string) => { clip = name; }),
      setClipTime: vi.fn((name: string, seconds: number) => {
        if (!Number.isFinite(seconds) || seconds < 0) throw new Error(`temps invalide ${seconds} pour ${name}`);
        clip = name;
      }),
    };
  };
  const actors = { duelist: actor('duelist'), colossus: actor('colossus'), mage: actor('mage'), boss: actor('boss') };
  const camera = { blend: vi.fn(), cut: vi.fn(), shake: vi.fn(), punch: vi.fn(), focus: vi.fn(), update: vi.fn() };
  const rig = { actors, homes: HOMES, facing: (id: ActorId) => (id === 'boss' ? 0 : Math.PI), camera, candles: { setLit: vi.fn() }, costumes: { boss: { setCracks: vi.fn() } } };
  return { rig: rig as unknown as SceneRig, actors, camera };
}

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
