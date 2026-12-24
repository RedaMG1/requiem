import { describe, expect, test } from 'vitest';
import { DIFFICULTIES } from '../src/data/difficulty';
import { createCombat, type CombatEvent } from '../src/core/combat';
import type { BossAttackId } from '../src/data/boss';
import { ANSWERS, BOSS_ATTACKS } from '../src/data/boss';
import { bossTurn, defend, play, setup } from './helpers';

const types = (events: { type: string }[]) => events.map(e => e.type);

describe('difficulté', () => {
  test('Histoire : 30 % de dégâts en moins', () => {
    const { combat } = bossTurn({ attack: 'slash', target: 'colossus' }, {}, 'story');
    defend(combat);
    expect(combat.state.heroes.colossus.hp).toBe(125);
  });
  test('chaque niveau a sa fenêtre de parade', () => {
    const outcome = (level: 'story' | 'master') => {
      const { combat } = bossTurn({ attack: 'slash' }, {}, level);
      defend(combat, [[700, 'parry']]);
      return combat.state.stats.parried;
    };
    expect([outcome('story'), outcome('master')]).toEqual([1, 0]);
  });
  test('la partie garde le nom de son niveau', () => {
    expect(bossTurn({ attack: 'slash' }, {}, 'master').combat.difficulty).toBe('master');
  });
});

test('changer de niveau en pause vaut dès le coup suivant', () => {
  const { combat } = bossTurn({ attack: 'slash', target: 'colossus' }, {}, 'master');
  combat.advance(700);
  combat.setDifficulty('story');
  expect(combat.difficulty).toBe('story');
  combat.press('parry', 700);
  combat.advance(400);
  expect(combat.state.stats.parried).toBe(1);
});

describe('parade parfaite', () => {
  test('rapporte 2 PA au lieu d’un', () => {
    const { combat } = bossTurn({ attack: 'slash', target: 'mage' });
    defend(combat, [[870, 'parry']]);
    expect(combat.state.heroes.mage.ap).toBe(2);
    expect(combat.state.stats).toMatchObject({ parried: 1, perfect: 1 });
  });
  test('une parade ordinaire n’en rapporte qu’un', () => {
    const { combat } = bossTurn({ attack: 'slash', target: 'mage' });
    defend(combat, [[780, 'parry']]);
    expect(combat.state.heroes.mage.ap).toBe(1);
    expect(combat.state.stats.perfect).toBe(0);
  });
});

describe('fauche', () => {
  test('vise les trois héros, un seul appui, 1 PA à chacun', () => {
    const { combat, event } = bossTurn({ attack: 'sweep' });
    expect(event.targets).toHaveLength(3);
    defend(combat, [[1370, 'parry']]);
    expect(Object.values(combat.state.heroes).map(h => h.ap)).toEqual([1, 1, 1]);
    expect(combat.state.stats).toMatchObject({ parried: 1, hit: 0 });
    expect(combat.state.elan).toBe(1);
  });
  test('ratée : 35 dégâts à chacun', () => {
    const { combat } = bossTurn({ attack: 'sweep' });
    defend(combat);
    expect(Object.values(combat.state.heroes).map(h => h.hp)).toEqual([65, 125, 45]);
  });
  test('un saut ne protège pas', () => {
    const { combat } = bossTurn({ attack: 'sweep' });
    defend(combat, [[1300, 'jump']]);
    expect(combat.state.stats.hit).toBe(1);
  });
  test('le rempart ne la détourne pas', () => {
    const { combat, event } = bossTurn({ attack: 'sweep' }, { guarding: true });
    expect(event.redirected).toBe(false);
    defend(combat);
    expect(combat.state.guarding).toBe(true);
  });
});

test.each(['slash', 'chain', 'sweep', 'pierce', 'fury'] as const)('%s : chaque coup d’arme laisse le choix entre parer et esquiver', attack => {
  for (const { kind } of BOSS_ATTACKS[attack].hits) {
    if (kind !== 'wave') expect([...ANSWERS[kind]].sort()).toEqual(['dodge', 'parry']);
  }
});

describe('saignée', () => {
  test('subie : 55 dégâts et 2 PA perdus', () => {
    const { combat, events } = bossTurn({ attack: 'pierce', target: 'colossus' }, { ap: { colossus: 5 } });
    defend(combat);
    expect(combat.state.heroes.colossus).toMatchObject({ hp: 105, ap: 3 });
    expect(events).toContainEqual({ type: 'drained', hero: 'colossus', amount: 2 });
  });
  test('ne retire pas plus de PA qu’il n’y en a', () => {
    const { combat, events } = bossTurn({ attack: 'pierce', target: 'mage' }, { ap: { mage: 1 } });
    defend(combat);
    expect(combat.state.heroes.mage.ap).toBe(0);
    expect(events).toContainEqual({ type: 'drained', hero: 'mage', amount: 1 });
  });
  test('se pare aussi : aucun PA perdu, et une contre-attaque', () => {
    const { combat, events } = bossTurn({ attack: 'pierce', target: 'duelist' }, { ap: { duelist: 3 } });
    defend(combat, [[1240, 'parry']]);
    expect(combat.state.heroes.duelist).toMatchObject({ hp: 100, ap: 4 });
    expect(types(events)).toContain('counter');
  });
  test('s’esquive', () => {
    const { combat } = bossTurn({ attack: 'pierce', target: 'duelist' });
    defend(combat, [[1200, 'dodge']]);
    expect(combat.state.heroes.duelist.hp).toBe(100);
    expect(combat.state.stats.dodged).toBe(1);
  });
  test('le rempart la prend à la place d’un allié', () => {
    expect(bossTurn({ attack: 'pierce', redirected: true }, { guarding: true }).event.targets).toEqual(['colossus']);
  });
});

describe('frappe juste', () => {
  // La Marque n'a qu'un coup : 25 dégâts à 860 ms.
  const cast = () => {
    const run = setup({ actor: 'mage' });
    run.combat.command({ type: 'attack' });
    return run;
  };
  test('appui juste avant l’impact : 30 % de dégâts en plus', () => {
    const { combat, events } = cast();
    combat.advance(760);
    combat.strike(760);
    combat.advance(100);
    expect(events).toContainEqual({ type: 'strike', hero: 'mage', result: 'armed' });
    expect(events).toContainEqual({ type: 'bossDamaged', amount: 33, by: 'mage', counter: false, timed: true, last: true });
    expect(combat.state.stats.strikes).toBe(1);
  });
  test('appui trop tôt : dégâts normaux, et plus de seconde chance', () => {
    const { combat, events } = cast();
    combat.advance(560);
    combat.strike(560);
    combat.advance(250);
    combat.strike(810);
    combat.advance(50);
    expect(combat.state.boss.hp).toBe(1975);
    expect(events).toContainEqual({ type: 'strike', hero: 'mage', result: 'early' });
  });
  test('l’appui qui vient de lancer l’ordre ne gâche rien', () => {
    const { combat, events } = cast();
    combat.advance(50);
    combat.strike(50);
    combat.advance(740);
    combat.strike(790);
    combat.advance(100);
    expect(combat.state.boss.hp).toBe(1967);
    expect(events.filter(e => e.type === 'strike')).toHaveLength(1);
  });
  test('sans effet sur un soin', () => {
    const { combat, events } = setup({ hp: { mage: 10 } });
    combat.command({ type: 'heal', target: 'mage' });
    combat.advance(550);
    combat.strike(550);
    combat.advance(1000);
    expect(types(events)).not.toContain('strike');
  });
  test('chaque coup d’un ultime a sa propre chance', () => {
    const { combat } = setup({ ap: { duelist: 6 } });
    combat.command({ type: 'ultimate' });
    const [first, second] = combat.swing!.impactsMs;
    combat.advance(first! - 50);
    combat.strike(combat.now);
    combat.advance(second! - first!);
    combat.strike(combat.now);
    for (let i = 0; i < 400 && combat.state.status === 'acting'; i++) combat.advance(10);
    expect(combat.state.stats.strikes).toBe(2);
    // 4 × 55, et 30 % de plus sur deux coups : le total exact, sans arrondi coup par coup.
    expect(combat.state.boss.hp).toBe(2000 - 253);
  });
});

describe('ultimes', () => {
  test('refusé à 5 PA, possible à 6, et consomme 6 PA', () => {
    expect(setup({ ap: { duelist: 5 } }).combat.can({ type: 'ultimate' })).toBe(false);
    const { combat } = setup({ ap: { duelist: 8 } });
    expect(play(combat, { type: 'ultimate' })).toBe(true);
    expect(combat.state.heroes.duelist.ap).toBe(2);
  });
  test('Danse des lames : quatre coups, l’Élan compte pour tous', () => {
    const { combat, events } = setup({ ap: { duelist: 6 }, elan: 4 });
    play(combat, { type: 'ultimate' });
    expect(events.filter(e => e.type === 'bossDamaged').map(e => e.type === 'bossDamaged' && e.amount)).toEqual([110, 110, 110, 110]);
    expect(combat.state.elan).toBe(0);
  });
  test('Séisme : 220 dégâts et le boss recule dans l’ordre', () => {
    const { combat } = setup({ actor: 'colossus', ap: { colossus: 6 } });
    const before = combat.state.order.indexOf('boss');
    play(combat, { type: 'ultimate' });
    expect(combat.state.boss.hp).toBe(1780);
    const later = setup({ actor: 'colossus', ap: { colossus: 6 } }).combat;
    later.command({ type: 'ultimate' });
    later.advance(later.swing!.impactsMs[0]!);
    expect(later.state.order.indexOf('boss')).toBeGreaterThan(before);
  });
  test('Requiem : 100 dégâts, 60 par marque, et 30 PV à chaque héros debout', () => {
    const { combat, events } = setup({ actor: 'mage', ap: { mage: 6 }, marks: 3, hp: { duelist: 40, colossus: 0, mage: 70 } });
    play(combat, { type: 'ultimate' });
    expect(combat.state.boss).toMatchObject({ hp: 1720, marks: 0 });
    expect(combat.state.heroes).toMatchObject({ duelist: { hp: 70 }, colossus: { hp: 0 }, mage: { hp: 80 } });
    expect(events.filter(e => e.type === 'healed')).toHaveLength(2);
  });
  test('boss tué au deuxième coup de la Danse : victoire, les coups suivants n’existent pas', () => {
    const { combat, events } = setup({ ap: { duelist: 6 }, bossHp: 100 });
    play(combat, { type: 'ultimate' });
    expect(combat.state.status).toBe('victory');
    expect(events.filter(e => e.type === 'bossDamaged')).toHaveLength(2);
  });
});

describe('rupture', () => {
  test('chaque action remplit la jauge', () => {
    const { combat } = setup();
    play(combat, { type: 'attack' });
    expect(combat.state.boss.rupture).toBe(3);
  });
  test('une parade remplit, une parade parfaite remplit plus', () => {
    const fill = (at: number) => {
      const { combat } = bossTurn({ attack: 'slash' });
      defend(combat, [[at, 'parry']]);
      return combat.state.boss.rupture;
    };
    // Une Taillade parée donne aussi son contre : + 10.
    expect([fill(780), fill(880)]).toEqual([20, 26]);
  });
  test('pleine : le boss est brisé à la fin de l’action, et perd un tour', () => {
    const { combat, events } = setup({ rupture: 98 });
    const before = combat.state.order;
    expect(before[1]).toBe('boss');
    play(combat, { type: 'attack' });
    expect(events.at(-1)).toMatchObject({ type: 'broken' });
    expect(combat.state.status).toBe('broken');
    expect(combat.state.boss).toMatchObject({ broken: true, rupture: 0 });
    combat.advance(3000);
    expect(combat.state.actor).toBe('mage');
  });
  test('brisé : × 1,5 dégâts, et la jauge ne monte plus', () => {
    const { combat } = setup({ broken: true });
    play(combat, { type: 'attack' });
    expect(combat.state.boss.hp).toBe(1940);
    expect(combat.state.boss.rupture).toBe(0);
  });
  test('il se relève à son tour suivant', () => {
    const { combat, events } = setup({ broken: true });
    for (let i = 0; i < 6 && combat.state.status !== 'boss'; i++) {
      play(combat, { type: 'attack' });
      combat.advance(1);
    }
    expect(combat.state.boss.broken).toBe(false);
    expect(types(events)).toContain('recovered');
  });
  test('la colère passe avant la rupture, et les deux ont lieu', () => {
    const { combat, events } = setup({ bossHp: 1010, rupture: 99 });
    play(combat, { type: 'attack' });
    combat.advance(6000);
    const order = types(events);
    expect(order.indexOf('enrage')).toBeLessThan(order.indexOf('broken'));
  });
  test('l’élan de la jauge s’arrête à 100', () => {
    const { combat } = bossTurn({ attack: 'chain', target: 'colossus' }, { rupture: 95 });
    combat.advance(780);
    combat.press('parry', combat.now);
    combat.advance(100);
    expect(combat.state.boss.rupture).toBe(100);
  });
});

describe('ouverture imposée', () => {
  test('les premières attaques suivent la liste, puis le tirage reprend', () => {
    const { combat, events } = setup({ actor: 'boss' }, 3, 'normal', ['pierce', 'sweep']);
    for (let i = 0; i < 20 && events.filter(e => e.type === 'bossAttack').length < 3; i++) {
      defend(combat);
      play(combat, { type: 'attack' });
    }
    expect(events.filter(e => e.type === 'bossAttack').slice(0, 2).map(e => e.type === 'bossAttack' && e.attack)).toEqual(['pierce', 'sweep']);
  });
});

describe('repère pour l’affichage', () => {
  test('pendant une attaque du boss : le prochain impact et ses réponses', () => {
    const { combat } = bossTurn({ attack: 'chain', target: 'mage' });
    expect(combat.cue).toMatchObject({ side: 'defend', on: ['mage'], impactAt: 800, windowMs: DIFFICULTIES.normal.window.parry, accepts: ['parry', 'dodge'], armed: false });
    combat.advance(780);
    combat.press('parry', 780);
    expect(combat.cue).toMatchObject({ armed: true });
    combat.advance(30);
    expect(combat.cue).toMatchObject({ impactAt: 1300, armed: false });
  });
  test('la saignée laisse le choix, l’onde n’a qu’une réponse', () => {
    expect(bossTurn({ attack: 'pierce' }).combat.cue).toMatchObject({ accepts: ['dodge', 'parry'], windowMs: 290, windows: { dodge: 290, parry: 170 } });
    expect(bossTurn({ attack: 'wave' }).combat.cue).toMatchObject({ accepts: ['jump'], windowMs: 330, windows: { jump: 330 }, on: ['duelist', 'colossus', 'mage'] });
  });
  test('pendant l’attaque d’un héros : le moment de la frappe', () => {
    const { combat } = setup();
    expect(combat.cue).toBeNull();
    combat.command({ type: 'attack' });
    expect(combat.cue).toMatchObject({ side: 'strike', on: ['boss'], impactAt: 1240, armed: false });
    combat.advance(1300);
    expect(combat.cue).toBeNull();
  });
  test('une frappe manquée n’a plus de repère', () => {
    const { combat } = setup();
    combat.command({ type: 'attack' });
    combat.advance(1000);
    combat.strike(1000);
    expect(combat.cue).toBeNull();
  });
});

describe('entraînement', () => {
  const drill = (...attacks: BossAttackId[]) => {
    let i = 0;
    const combat = createCombat({ seed: 1, drill: () => attacks[i++ % attacks.length]! });
    const events: CombatEvent[] = [];
    combat.on(e => events.push(e));
    combat.advance(0);
    return { combat, events, attacks: () => events.flatMap(e => (e.type === 'bossAttack' ? [e.attack] : [])) };
  };
  test('le boss attaque sans fin, avec les coups demandés', () => {
    const { combat, attacks } = drill('slash', 'wave');
    for (let i = 0; i < 1500; i++) combat.advance(10);
    expect(attacks().length).toBeGreaterThan(4);
    expect(attacks().slice(0, 4)).toEqual(['slash', 'wave', 'slash', 'wave']);
  });
  test('personne ne tombe, et la vie revient après chaque attaque', () => {
    const { combat, events } = drill('fury', 'sweep');
    for (let i = 0; i < 4000; i++) combat.advance(10);
    expect(types(events)).not.toContain('down');
    expect(types(events)).not.toContain('defeat');
    const { combat: fresh } = drill('slash');
    fresh.advance(1000);
    expect(Object.values(fresh.state.heroes).some(h => h.hp < h.maxHp)).toBe(true);
    fresh.advance(1200);
    expect(Object.values(fresh.state.heroes).every(h => h.hp === h.maxHp)).toBe(true);
  });
  test('une contre-attaque n’y fait pas gagner le combat', () => {
    const { combat, events } = drill('chain');
    for (let i = 0; i < 40; i++) {
      const start = combat.now;
      while (combat.cue === null && combat.now < start + 5000) combat.advance(5);
      const { cue } = combat;
      if (!cue) break;
      combat.advance(cue.impactAt - 40 - combat.now);
      combat.press('parry', combat.now);
      combat.advance(60);
    }
    expect(types(events)).toContain('counter');
    expect(types(events)).not.toContain('enrage');
    expect(combat.state.boss.hp).toBeGreaterThan(1800);
  });
  test('la série compte les défenses réussies à la suite', () => {
    const { combat } = drill('slash');
    combat.advance(870);
    combat.press('parry', 870);
    combat.advance(100);
    expect(combat.state.stats.streak).toBe(1);
    while (combat.state.stats.hit === 0) combat.advance(20);
    expect(combat.state.stats).toMatchObject({ streak: 0, best: 1 });
  });
});
