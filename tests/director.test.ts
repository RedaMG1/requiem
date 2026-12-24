import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { describe, expect, test, vi } from 'vitest';
import { createCombat, type CombatStart } from '../src/core/combat';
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
      director.update();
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
      director.update();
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
      director.update();
      for (const { root } of Object.values(actors)) {
        if (!root.position.asArray().every(Number.isFinite)) throw new Error('position invalide');
        if (Math.abs(root.position.x) > 8 || root.position.y > 4 || root.position.y < -0.01) throw new Error(`hors du décor : ${root.position}`);
      }
    }
    expect(['victory', 'defeat']).toContain(combat.state.status);
  }
});
