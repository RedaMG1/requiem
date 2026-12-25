import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { HERO_IDS } from '../src/core/types';
import { actionTiming, counterTiming } from '../src/data/actions';
import { BOSS, BOSS_ATTACKS, PIERCE_DRAIN } from '../src/data/boss';
import { DIFFICULTIES, DIFFICULTY_IDS } from '../src/data/difficulty';
import { HEROES } from '../src/data/heroes';
import { tuning } from '../src/data/tuning';
import { SHORTCUTS } from '../src/input/input';

const read = (name: string) => readFileSync(`docs/${name}.md`, 'utf8');
const gameplay = read('GAMEPLAY');
/** Cases de la ligne d'un tableau qui commence par ce titre. */
const row = (text: string, ...start: string[]) => {
  const line = text.split('\n').find(l => l.startsWith(`| ${start.join(' | ')} |`));
  if (!line) throw new Error(`pas de ligne « ${start.join(' | ')} »`);
  return line.split('|').slice(1, -1).map(cell => cell.trim());
};
const french = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');

describe('docs/GAMEPLAY.md dit la même chose que le code', () => {
  test('niveaux', () => {
    const levels = DIFFICULTY_IDS.map(id => DIFFICULTIES[id]);
    expect(row(gameplay, 'Fenêtre de parade').slice(1)).toEqual(levels.map(l => `${l.window.parry} ms`));
    expect(row(gameplay, 'Fenêtre d\'esquive').slice(1)).toEqual(levels.map(l => `${l.window.dodge} ms`));
    expect(row(gameplay, 'Fenêtre de saut').slice(1)).toEqual(levels.map(l => `${l.window.jump} ms`));
    expect(row(gameplay, 'Retard toléré').slice(1)).toEqual(levels.map(l => `${l.lateGrace} ms`));
    expect(row(gameplay, 'Vitesse du temps avant l\'impact').slice(1)).toEqual(levels.map(l => `× ${french(l.focus)}`));
    expect(row(gameplay, 'Dégâts reçus').slice(1)).toEqual(levels.map(l => `× ${french(l.damage)}`));
  });
  test.each(HERO_IDS)('héros : %s', id => {
    const { name, maxHp, speed, attackName, attackDamage, skillName, ultimateName } = HEROES[id];
    const [, hp, pace, attack, skill, ultimate] = row(gameplay, name);
    expect([hp, pace]).toEqual([String(maxHp), String(speed)]);
    expect(attack).toContain(`${attackName} : ${attackDamage}`);
    const skills = { duelist: tuning.estocDamage, colossus: tuning.ramDamage, mage: tuning.markDamage };
    expect(skill).toContain(`${skillName} : ${skills[id]}`);
    const ultimates = { duelist: `4 × ${tuning.danceDamage}`, colossus: `${tuning.quakeDamage}`, mage: `${tuning.requiemDamage}, + ${tuning.requiemPerMark} par marque` };
    expect(ultimate).toContain(`${ultimateName} : ${ultimates[id]}`);
  });
  test.each(Object.values(BOSS_ATTACKS))('boss : $name', ({ name, hits }) => {
    const [, , damage, impacts] = row(gameplay, name);
    expect(impacts).toBe(`${hits.map(h => french(h.at / 1000)).join(' · ')} s`);
    for (const value of new Set(hits.map(h => h.damage))) expect(damage).toContain(String(value));
  });
  test.each([['Attaque', 'attack'], ['Compétence', 'skill'], ['Ultime', 'ultimate'], ['Soin', 'heal'], ['Rempart (Colosse)', 'guard'], ['Relever', 'revive']] as const)('touche : %s', (label, shortcut) => {
    const section = gameplay.slice(gameplay.indexOf('### Touches à son tour'));
    const { code, pad } = SHORTCUTS[shortcut];
    expect(row(section, label).slice(2)).toEqual([code.replace('Key', ''), pad]);
  });
  test('Rupture', () => {
    const { rupture } = tuning;
    expect(row(gameplay, 'Parade parfaite', String(rupture.perfect))).toBeTruthy();
    expect(row(gameplay, 'Parade', String(rupture.parry))).toBeTruthy();
    expect(row(gameplay, 'Contre-attaque', String(rupture.counter))).toBeTruthy();
    expect(row(gameplay, 'Attaque', String(rupture.attack))).toBeTruthy();
    expect(row(gameplay, 'Compétence', `${rupture.skill} (bélier : ${rupture.ram})`)).toBeTruthy();
    expect(row(gameplay, 'Ultime', `${rupture.ultimate} (Séisme : ${rupture.quake})`)).toBeTruthy();
  });
  test.each([
    `${tuning.counterDamage} dégâts, + ${tuning.counterPerHit} par coup de plus`,
    `dégâts × ${french(tuning.counterPerfect)}`,
    `pour ${tuning.counterTogether} chacun`,
    `${tuning.lock.parry} ms pour la parade, ${tuning.lock.dodge} ms pour l'esquive et le saut`,
    `à ${tuning.perfectMs} ms de l'impact ou moins`,
    `${tuning.potions} fioles pour l'équipe, ${tuning.potionHeal} PV chacune`,
    `${BOSS.maxHp.toLocaleString('fr-FR').replace(/\s/g, ' ')} PV, vitesse ${BOSS.speed}`,
    `${PIERCE_DRAIN} PA perdus`,
    `ajoute ${Math.round((tuning.strikeBoost - 1) * 100)} % des dégâts`,
  ])('« %s »', phrase => expect(gameplay).toContain(phrase));
});

describe('docs/ANIMATIONS.md donne les vrais instants des coups', () => {
  const animations = read('ANIMATIONS');
  const plain = (cell: string) => cell.replaceAll('*', '');
  test.each(HERO_IDS.flatMap(id => (['attack', 'skill', 'ultimate'] as const).map(type => [id, type] as const)))('%s %s', (id, type) => {
    const { name, attackName, skillName, ultimateName } = HEROES[id];
    const { impacts, end } = actionTiming(id, type);
    const [, , cell, last] = row(animations, name, { attack: attackName, skill: skillName, ultimate: ultimateName }[type]);
    expect(plain(cell!).startsWith(impacts.join(' · '))).toBe(true);
    expect(last!.startsWith(String(end))).toBe(true);
  });
  test.each(HERO_IDS)('contre de %s', id => {
    const { impacts, end } = counterTiming([id]);
    const [, , cell, last] = row(animations, HEROES[id].name, 'Contre');
    expect([plain(cell!), last]).toEqual([impacts.join(' · '), String(end)]);
  });
});

test('chaque document cité dans le README existe', () => {
  const links = [...readFileSync('README.md', 'utf8').matchAll(/\]\((docs\/[^)]+)\)/g)].map(m => m[1]!);
  expect(links.length).toBeGreaterThanOrEqual(7);
  for (const link of links) expect(existsSync(link), link).toBe(true);
});
