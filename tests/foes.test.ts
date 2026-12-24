import { expect, test } from 'vitest';
import { chooseAttack } from '../src/core/bossAi';
import { createCombat, type CombatEvent } from '../src/core/combat';
import { createRng } from '../src/core/rng';
import { BOSS_ATTACKS } from '../src/data/boss';
import { WANDERERS, WATCHER } from '../src/data/foes';
import { runFight } from '../src/dev/bot';

const [alley, cloister] = WANDERERS;

test('sans adversaire précisé, c’est le Veilleur', () => {
  const combat = createCombat({ seed: 1 });
  expect(combat.state.boss).toMatchObject({ hp: WATCHER.maxHp, maxHp: 2000 });
});

test('un veilleur errant a sa propre vie', () => {
  const combat = createCombat({ seed: 1, foe: alley });
  expect(combat.state.boss).toMatchObject({ hp: alley.maxHp, maxHp: alley.maxHp });
  expect(alley.maxHp).toBeLessThan(WATCHER.maxHp / 2);
});

test('il n’utilise que les attaques qu’il connaît', () => {
  for (const foe of WANDERERS) {
    const rng = createRng(3), history: Parameters<typeof chooseAttack>[1][number][] = [];
    for (let i = 0; i < 200; i++) history.push(chooseAttack(rng, history, false, foe.attacks));
    expect(new Set(history)).toEqual(new Set(foe.attacks));
  }
});

test('il ne se met jamais en colère', () => {
  const combat = createCombat({ seed: 1, foe: cloister, start: { bossHp: 60, actor: 'duelist' } });
  const events: CombatEvent[] = [];
  combat.on(e => events.push(e));
  combat.advance(0);
  combat.command({ type: 'attack' });
  for (let i = 0; i < 600; i++) combat.advance(10);
  expect(events.some(e => e.type === 'enrage')).toBe(false);
  expect(combat.state.boss.enraged).toBe(false);
});

test('ses coups portent moins que ceux du Veilleur', () => {
  const combat = createCombat({ seed: 1, foe: alley, opening: ['slash'], start: { actor: 'boss' } });
  const damages: number[] = [];
  combat.on(e => e.type === 'hitResolved' && damages.push(e.damage));
  for (let i = 0; i < 200; i++) combat.advance(10);
  expect(damages).toEqual([Math.round(BOSS_ATTACKS.slash.hits[0]!.damage * alley.might)]);
});

const NOVICE = { parry: 0.2, perfect: 0.1, dodge: 0.45, jump: 0.5, strike: 0.2 };

test('un débutant gagne presque toujours, même surpris, et vite', () => {
  for (const foe of WANDERERS) {
    const runs = Array.from({ length: 200 }, (_, seed) => runFight(seed + 1, NOVICE, 'normal', { foe, start: { actor: 'boss' } }));
    expect(runs.filter(r => r.won).length / runs.length).toBeGreaterThan(0.9);
    const minutes = runs.map(r => r.ms / 60000).sort((a, b) => a - b);
    expect(minutes[100]).toBeLessThan(1.6);
  }
}, 60000);
