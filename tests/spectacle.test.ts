import { describe, expect, test, vi } from 'vitest';
import type { Effects } from '../src/scene/effects';
import { createSpectacle } from '../src/scene/spectacle';
import type { Audio } from '../src/audio/audio';
import type { CombatStart } from '../src/core/combat';
import type { BossAttackId } from '../src/data/boss';
import { bossTurn, defend, play, setup } from './helpers';

function watch(run: ReturnType<typeof setup>, reduced = false) {
  const effects = {
    sparks: vi.fn(), flash: vi.fn(), gust: vi.fn(), motes: vi.fn(), burst: vi.fn(), bolt: vi.fn(),
    charge: vi.fn(), wave: vi.fn(), setMarks: vi.fn(), update: vi.fn(), clear: vi.fn(),
  } satisfies Effects;
  const audio = { unlock: vi.fn(), play: vi.fn(), music: vi.fn(), setMuted: vi.fn(), muted: false, dispose: vi.fn() } satisfies Audio;
  const tempo = { hitStop: vi.fn(), slowMo: vi.fn(), update: vi.fn(), reset: vi.fn() };
  const camera = { shake: vi.fn() };
  const spectacle = createSpectacle({ combat: run.combat, effects, audio, tempo, camera, reduced: () => reduced });
  return { ...run, effects, audio, tempo, camera, spectacle, sounds: () => audio.play.mock.calls.map(c => c[0] as string) };
}
/** L'attaque du boss est annoncée avant qu'on puisse écouter : on rejoue depuis le tour précédent. */
function beforeBoss(attack: BossAttackId, start: CombatStart = {}) {
  for (let seed = 1; seed < 500; seed++) {
    const probe = setup(start, seed);
    play(probe.combat, { type: 'attack' });
    if (!probe.events.some(e => e.type === 'bossAttack' && e.attack === attack)) continue;
    const run = watch(setup(start, seed));
    play(run.combat, { type: 'attack' });
    return run;
  }
  throw new Error('aucune graine');
}

describe('parade', () => {
  test('arrêt de 80 ms, étincelles et un seul son net', () => {
    const run = watch(bossTurn({ attack: 'slash', target: 'mage' }));
    defend(run.combat, [[850, 'parry']]);
    expect(run.tempo.hitStop).toHaveBeenCalledWith(80);
    expect(run.effects.sparks).toHaveBeenCalledWith('mage');
    expect(run.sounds().filter(s => s === 'parry')).toHaveLength(1);
  });
  test('les effets ne déplacent pas les impacts dans le temps du jeu', () => {
    const plain = bossTurn({ attack: 'chain', target: 'colossus' });
    const shown = watch(bossTurn({ attack: 'chain', target: 'colossus' }));
    for (const { combat } of [plain, shown]) defend(combat, [[750, 'parry'], [1250, 'parry'], [2150, 'parry']]);
    expect(shown.combat.now).toBe(plain.combat.now);
    expect(shown.combat.state).toEqual(plain.combat.state);
  });
});

test('coup reçu : secousse et choc sourd', () => {
  const run = watch(bossTurn({ attack: 'slash', target: 'mage' }));
  defend(run.combat);
  expect(run.camera.shake).toHaveBeenCalled();
  expect(run.sounds()).toContain('hit');
});
test('onde ratée par trois héros : un seul choc', () => {
  const run = watch(bossTurn({ attack: 'wave' }));
  defend(run.combat);
  expect(run.sounds().filter(s => s === 'hit')).toHaveLength(1);
});
test('« Réduire les effets » coupe secousses, flashs, arrêts et ralentis, pas les sons', () => {
  const run = watch(bossTurn({ attack: 'chain', target: 'mage' }), true);
  defend(run.combat, [[750, 'parry'], [1250, 'parry']]);
  expect(run.camera.shake).not.toHaveBeenCalled();
  expect(run.effects.flash).not.toHaveBeenCalled();
  expect(run.tempo.hitStop).not.toHaveBeenCalled();
  expect(run.sounds()).toContain('parry');
});

describe('préparation des coups du boss', () => {
  test.each([['slash', 'windupSlash'], ['chain', 'windupChain'], ['wave', 'windupWave']] as [BossAttackId, string][])('%s a son propre bruit', (attack, sound) => {
    expect(beforeBoss(attack).sounds()).toContain(sound);
  });
  test('l’onde fait rougeoyer le sol, puis part quand la lame frappe', () => {
    const run = beforeBoss('wave');
    expect(run.effects.charge).toHaveBeenCalledTimes(1);
    expect(run.effects.wave).not.toHaveBeenCalled();
    const start = run.combat.now;
    while (run.combat.now < start + 890) { run.combat.advance(10); run.spectacle.update(); }
    expect(run.effects.wave).toHaveBeenCalledTimes(1);
    expect(run.sounds()).toContain('slam');
  });
});

test('contre-attaque : ralenti à 0,35 pendant 600 ms', () => {
  const run = watch(bossTurn({ attack: 'chain', target: 'colossus' }));
  defend(run.combat, [[750, 'parry'], [1250, 'parry'], [2150, 'parry']]);
  expect(run.tempo.slowMo).toHaveBeenCalledWith(0.35, 600);
});
test('marques de la mage affichées sur le boss', () => {
  const run = watch(setup({ actor: 'mage', marks: 1 }));
  play(run.combat, { type: 'attack' });
  expect(run.effects.setMarks).toHaveBeenLastCalledWith(2);
});
test('la musique monte dans la seconde moitié et change à la fin', () => {
  const run = watch(setup({ bossHp: 720 }));
  expect(run.audio.music).toHaveBeenLastCalledWith(1);
  play(run.combat, { type: 'attack' });
  expect(run.audio.music).toHaveBeenLastCalledWith(2);
});
test('dispose arrête tout', () => {
  const run = watch(setup());
  run.spectacle.dispose();
  play(run.combat, { type: 'attack' });
  expect(run.audio.play).not.toHaveBeenCalled();
});
