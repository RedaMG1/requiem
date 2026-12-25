import { describe, expect, test, vi } from 'vitest';
import type { Effects } from '../src/scene/effects';
import { createSpectacle } from '../src/scene/spectacle';
import type { Audio } from '../src/audio/audio';
import { createCombat, type CombatStart } from '../src/core/combat';
import { BOSS_ATTACKS, type BossAttackId } from '../src/data/boss';
import { WANDERERS } from '../src/data/foes';
import { bossTurn, defend, play, setup } from './helpers';

function watch(run: ReturnType<typeof setup>, reduced = false) {
  const effects = {
    sparks: vi.fn(), flash: vi.fn(), gust: vi.fn(), motes: vi.fn(), burst: vi.fn(), bolt: vi.fn(),
    charge: vi.fn(), wave: vi.fn(), setMarks: vi.fn(), trail: vi.fn(), quake: vi.fn(), heat: vi.fn(), clash: vi.fn(), requiem: vi.fn(), aura: vi.fn(), rehearse: vi.fn(),
    ring: { show: vi.fn(), update: vi.fn(), clear: vi.fn() }, update: vi.fn(), clear: vi.fn(),
  } satisfies Effects;
  const audio = { ready: Promise.resolve(), unlock: vi.fn(), play: vi.fn(), foley: vi.fn(), music: vi.fn(), theme: vi.fn(), keep: vi.fn(), ground: vi.fn(), muffle: vi.fn(), setMuted: vi.fn(), muted: false, sleep: vi.fn(), dispose: vi.fn() } satisfies Audio;
  const tempo = { hitStop: vi.fn(), slowMo: vi.fn(), focus: vi.fn(), update: vi.fn(), reset: vi.fn() };
  const camera = { shake: vi.fn(), punch: vi.fn(), dim: vi.fn() };
  const haptics = { pulse: vi.fn() };
  const spectacle = createSpectacle({ combat: run.combat, effects, audio, tempo, camera, haptics, reduced: () => reduced });
  return { ...run, haptics, effects, audio, tempo, camera, spectacle, sounds: () => audio.play.mock.calls.map(c => c[0] as string) };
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
    defend(run.combat, [[820, 'parry']]);
    expect(run.tempo.hitStop).toHaveBeenCalledWith(80);
    expect(run.effects.sparks).toHaveBeenCalledWith('mage');
    expect(run.sounds().filter(s => s === 'parry')).toHaveLength(1);
  });
  test('les effets ne déplacent pas les impacts dans le temps du jeu', () => {
    const plain = bossTurn({ attack: 'chain', target: 'colossus' });
    const shown = watch(bossTurn({ attack: 'chain', target: 'colossus' }));
    for (const { combat } of [plain, shown]) defend(combat, [[720, 'parry'], [1220, 'parry'], [2120, 'parry']]);
    expect(shown.combat.now).toBe(plain.combat.now);
    expect(shown.combat.state).toEqual(plain.combat.state);
  });
});

test('l’appui s’entend tout de suite, avant l’impact', () => {
  const run = watch(bossTurn({ attack: 'slash', target: 'mage' }));
  run.combat.advance(820);
  run.combat.press('parry', 820);
  expect(run.sounds()).toEqual(['ready']);
});
test('un appui en retard s’entend aussi', () => {
  const run = watch(bossTurn({ attack: 'slash', target: 'mage' }));
  run.combat.advance(1000);
  run.combat.press('parry', 1000);
  expect(run.sounds().filter(s => s === 'refuse')).toHaveLength(1);
});
test('parade parfaite : arrêt plus long, son à elle, coup de cadre', () => {
  const run = watch(bossTurn({ attack: 'slash', target: 'mage' }));
  defend(run.combat, [[870, 'parry']]);
  expect(run.tempo.hitStop).toHaveBeenCalledWith(130);
  expect(run.sounds()).toContain('perfect');
  expect(run.camera.punch).toHaveBeenCalledWith(1);
});
test('fauche parée : étincelles sur les trois, mais un seul choc', () => {
  const run = watch(bossTurn({ attack: 'sweep' }));
  defend(run.combat, [[1300, 'parry']]);
  expect(run.effects.sparks.mock.calls.filter(([on]) => on !== 'boss')).toHaveLength(3);
  expect(run.sounds().filter(s => s === 'parry')).toHaveLength(1);
  // Puis un choc par héros, pour le contre à trois.
  expect(run.tempo.hitStop).toHaveBeenCalledTimes(1 + 3);
});
test('chaque coup laisse une traînée de la couleur de sa réponse', () => {
  const color = (attack: BossAttackId) => {
    const run = beforeBoss(attack);
    for (let i = 0; i < 200 && run.effects.trail.mock.calls.filter(c => c[0] === 'boss').length === 0; i++) { run.combat.advance(10); run.spectacle.update(); }
    const { r, g, b } = run.effects.trail.mock.calls.find(c => c[0] === 'boss')![2];
    return b > r ? 'bleu' : g > 0.5 ? 'or' : 'rouge';
  };
  expect([color('slash'), color('pierce'), color('wave')]).toEqual(['or', 'bleu', 'rouge']);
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
  defend(run.combat, [[720, 'parry'], [1220, 'parry']]);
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
  defend(run.combat, [[720, 'parry'], [1220, 'parry'], [2120, 'parry']]);
  expect(run.tempo.slowMo).toHaveBeenCalledWith(0.35, 600);
  expect(run.camera.dim).not.toHaveBeenCalled();
});
test('contre parfait : ralenti plus fort, et l’image s’assombrit autour des lames', () => {
  const run = watch(bossTurn({ attack: 'slash', target: 'duelist' }));
  defend(run.combat, [[880, 'parry']]);
  expect(run.tempo.slowMo).toHaveBeenCalledWith(0.25, 800);
  expect(run.camera.dim).toHaveBeenCalledTimes(1);
});
test('chaque coup d’une attaque a son bruit de lame, et seul le dernier est le plus fort', () => {
  const run = watch(setup({ actor: 'duelist' }));
  run.combat.command({ type: 'attack' });
  while (run.combat.state.status === 'acting') { run.combat.advance(10); run.spectacle.update(); }
  expect(run.sounds().filter(s => s === 'swing')).toHaveLength(3);
  expect(run.sounds().filter(s => s === 'slash')).toHaveLength(3);
  const stops = run.tempo.hitStop.mock.calls.map(c => c[0] as number);
  expect(stops.at(-1)).toBeGreaterThan(stops[0]!);
  expect(run.effects.gust.mock.calls.length).toBeGreaterThan(2);
});
test('contre à trois : trois traînées au moins et trois chocs', () => {
  const run = watch(bossTurn({ attack: 'sweep' }));
  run.combat.advance(1290);
  run.combat.press('parry', 1290);
  while (run.combat.state.status === 'boss') { run.combat.advance(10); run.spectacle.update(); }
  expect(run.sounds().filter(s => s === 'counter')).toHaveLength(3);
  expect(new Set(run.effects.trail.mock.calls.map(c => c[0]))).toEqual(new Set(['duelist', 'colossus']));
  expect(run.effects.bolt).toHaveBeenCalledTimes(1);
});
test('marques de la mage affichées sur le boss', () => {
  const run = watch(setup({ actor: 'mage', marks: 1 }));
  play(run.combat, { type: 'attack' });
  expect(run.effects.setMarks).toHaveBeenLastCalledWith(2);
});
test('la musique monte dans la seconde moitié et change à la fin', () => {
  const run = watch(setup({ bossHp: 1020 }));
  expect(run.audio.music).toHaveBeenLastCalledWith(1);
  play(run.combat, { type: 'attack' });
  expect(run.audio.music).toHaveBeenLastCalledWith(2);
});
test('dispose arrête tout', () => {
  const run = watch(setup());
  run.spectacle.dispose();
  play(run.combat, { type: 'attack' });
  expect(run.audio.play).not.toHaveBeenCalled();
  // Recommencer pendant un contre parfait ne laisse pas l'image sombre.
  expect(run.camera.dim).toHaveBeenLastCalledWith(0);
});

describe('braises de la colère', () => {
  test('elles montent dès la scène de colère, et se taisent à sa chute', () => {
    const run = watch(setup({ actor: 'duelist', bossHp: 1010 }));
    expect(run.effects.aura).toHaveBeenLastCalledWith(false);
    play(run.combat, { type: 'attack' });
    run.combat.advance(3000);
    expect(run.effects.aura).toHaveBeenLastCalledWith(true);
  });
  test('un combat repris en colère les a tout de suite', () => {
    expect(watch(setup({ enraged: true })).effects.aura).toHaveBeenLastCalledWith(true);
  });
  test('victoire : plus rien', () => {
    const run = watch(setup({ actor: 'duelist', enraged: true, bossHp: 10 }));
    play(run.combat, { type: 'attack' });
    expect(run.combat.state.status).toBe('victory');
    expect(run.effects.aura).toHaveBeenLastCalledWith(false);
  });
});

describe('vibrations', () => {
  const strongest = (run: ReturnType<typeof watch>) => Math.max(0, ...run.haptics.pulse.mock.calls.map(c => c[0] as number));
  test('une parade se sent, une parade parfaite et un coup reçu encore plus', () => {
    const at = (press: number | null) => {
      const run = watch(bossTurn({ attack: 'slash', target: 'mage' }));
      defend(run.combat, press === null ? [] : [[press, 'parry']]);
      return strongest(run);
    };
    const [parry, perfect, hit] = [at(780), at(890), at(null)];
    expect(parry).toBeGreaterThan(0);
    expect(perfect).toBeGreaterThan(parry);
    expect(hit).toBeGreaterThan(parry);
  });
  test('un coup sur toute l’équipe ne vibre qu’une fois', () => {
    const run = watch(bossTurn({ attack: 'sweep' }));
    defend(run.combat, []);
    expect(run.haptics.pulse).toHaveBeenCalledTimes(1);
  });
  test('« Réduire les effets » coupe les vibrations', () => {
    const run = watch(bossTurn({ attack: 'slash', target: 'mage' }), true);
    defend(run.combat, [[820, 'parry']]);
    expect(run.haptics.pulse).not.toHaveBeenCalled();
  });
});

describe('petits sons des corps', () => {
  const small = (run: ReturnType<typeof watch>) => run.audio.foley.mock.calls.map(c => c[0] as string);
  test('le Veilleur fait bruire sa robe quand il attaque', () => expect(small(beforeBoss('slash'))).toContain('robe'));
  test('un saut : le tissu tout de suite, les pieds en retombant', () => {
    const run = watch(bossTurn({ attack: 'wave', target: 'duelist' }));
    const at = BOSS_ATTACKS.wave.hits.at(-1)!.at - 20;
    run.combat.advance(at - run.combat.now);
    run.combat.press('jump', at);
    expect(small(run)).toEqual(['cloth']);
    for (let i = 0; i < 65; i++) { run.combat.advance(10); run.spectacle.update(); }
    expect(small(run)).toContain('step');
  });
  test('un coup reçu se souffle une seule fois, même quand il touche les trois', () => {
    const run = watch(bossTurn({ attack: 'wave' }));
    defend(run.combat, []);
    expect(small(run).filter(s => s === 'wince')).toHaveLength(1);
  });
});

test('un veilleur errant qui faiblit fait monter la musique, et sa chute la fait taire', () => {
  const wounded = (bossHp: number) => {
    const combat = createCombat({ seed: 1, foe: WANDERERS[0], start: { actor: 'duelist', bossHp } });
    combat.advance(0);
    const run = watch({ combat, events: [] });
    play(run.combat, { type: 'attack' });
    return run.audio.music.mock.calls.map(c => c[0]);
  };
  expect(wounded(WANDERERS[0].maxHp)).toEqual([1]);
  expect(wounded(WANDERERS[0].maxHp * 0.46)).toContain(2);
  expect(wounded(1).at(-1)).toBe(0);
});
