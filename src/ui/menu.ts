import type { Combat, Command } from '../core/combat';
import { HERO_IDS, type HeroId } from '../core/types';
import { heroName, HEROES, type Lead } from '../data/heroes';
import { tuning } from '../data/tuning';
import type { Shortcut } from '../input/input';

export interface MenuItem {
  label: string;
  cost: string;
  detail: string;
  /** `null` si l'ordre est possible. */
  reason: string | null;
  /** Touche directe de cette ligne. */
  shortcut: Shortcut;
}

export interface MenuView {
  hero: HeroId;
  /** Question posée au joueur, ou `null` sur la liste des actions. */
  question: string | null;
  items: MenuItem[];
  index: number;
}

export interface Menu {
  view(): MenuView | null;
  handle(action: 'up' | 'down' | 'confirm' | 'back'): void;
  /** Sélectionne et valide, pour la souris. */
  choose(index: number): void;
  hover(index: number): void;
  /** Touche directe : sélectionne et valide sans parcourir le menu. */
  quick(shortcut: Shortcut): void;
}

interface Entry extends MenuItem {
  run(): void;
}

type Targeted = 'heal' | 'revive';

/** Devant « Soigner qui ? », trois touches côte à côte, dans l'ordre des alliés. */
const TARGET_SHORTCUTS: readonly Shortcut[] = ['ultimate', 'heal', 'skill'];

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

export function createMenu(combat: Combat, lead: Lead = 'duelist'): Menu {
  let index = 0;
  let asking: Targeted | null = null;

  combat.on(event => {
    if (event.type !== 'turn') return;
    index = 0;
    asking = null;
  });

  const targets = (type: Targeted) => HERO_IDS.filter(target => combat.can({ type, target }));
  const order = (command: Command) => () => void combat.command(command);
  const ask = (type: Targeted) => () => {
    const options = targets(type);
    if (options.length === 1) return order({ type, target: options[0]! })();
    asking = type;
    index = 0;
  };

  const skillReason = (id: HeroId): string | null => {
    if (combat.can({ type: 'skill' })) return null;
    const { skillCost } = HEROES[id];
    return combat.state.heroes[id].ap < skillCost ? `${skillCost} PA requis` : 'Aucune marque posée';
  };
  const guardReason = (): string | null => {
    if (combat.can({ type: 'guard' })) return null;
    return combat.state.guarding ? 'Déjà levé' : `${tuning.guardCost} PA requis`;
  };
  const healReason = (): string | null => {
    if (targets('heal').length > 0) return null;
    return combat.state.potions === 0 ? 'Plus de fiole' : 'Personne n’est blessé';
  };

  const attackDetail = (id: HeroId) => {
    const { attackDamage } = HEROES[id];
    if (id === 'mage') return `${attackDamage} dégâts et pose une marque`;
    if (id === 'duelist' && combat.state.elan > 0) {
      return `${Math.round(attackDamage * (1 + combat.state.elan * tuning.elanStep))} dégâts avec ton Élan`;
    }
    return `${attackDamage} dégâts`;
  };
  const skillDetail = (id: HeroId) => {
    if (id === 'colossus') return `${tuning.ramDamage} dégâts, retarde le boss`;
    if (id === 'mage') return `${tuning.markDamage} dégâts par marque, soit ${tuning.markDamage * combat.state.boss.marks}`;
    return `${Math.round(tuning.estocDamage * (1 + combat.state.elan * tuning.elanStep))} dégâts, dépense l’Élan`;
  };

  const ultimateDetail = (id: HeroId) => {
    if (id === 'colossus') return `${tuning.quakeDamage} dégâts, retarde beaucoup le boss`;
    if (id === 'mage') return `${tuning.requiemDamage + tuning.requiemPerMark * combat.state.boss.marks} dégâts, rend ${tuning.requiemHeal} PV à l’équipe`;
    return `4 coups de ${Math.round(tuning.danceDamage * (1 + combat.state.elan * tuning.elanStep))}, dépense l’Élan`;
  };

  const actions = (id: HeroId): Entry[] => {
    const { potions } = combat.state;
    const entries: Entry[] = [
      { shortcut: 'attack', label: HEROES[id].attackName, cost: '+1 PA', detail: attackDetail(id), reason: null, run: order({ type: 'attack' }) },
      { shortcut: 'skill', label: HEROES[id].skillName, cost: `${HEROES[id].skillCost} PA`, detail: skillDetail(id), reason: skillReason(id), run: order({ type: 'skill' }) },
      {
        shortcut: 'ultimate', label: HEROES[id].ultimateName, cost: `${tuning.ultimateCost} PA`, detail: ultimateDetail(id),
        reason: combat.can({ type: 'ultimate' }) ? null : `${tuning.ultimateCost} PA requis`, run: order({ type: 'ultimate' }),
      },
    ];
    if (id === 'colossus') {
      entries.push({ shortcut: 'guard', label: 'Rempart', cost: `${tuning.guardCost} PA`, detail: 'Défend à la place du prochain allié visé', reason: guardReason(), run: order({ type: 'guard' }) });
    }
    entries.push(
      { shortcut: 'heal', label: 'Soin', cost: plural(potions, 'fiole'), detail: `Rend ${tuning.potionHeal} PV à un allié`, reason: healReason(), run: ask('heal') },
      { shortcut: 'revive', label: 'Relever', cost: '', detail: `Ramène un allié à ${Math.round(tuning.reviveRatio * 100)} % de sa vie`, reason: targets('revive').length > 0 ? null : 'Personne n’est à terre', run: ask('revive') },
    );
    return entries;
  };

  const choices = (type: Targeted): Entry[] =>
    targets(type).map((target, i) => {
      const { hp, maxHp } = combat.state.heroes[target];
      return { shortcut: TARGET_SHORTCUTS[i]!, label: heroName(target, lead), cost: `${hp} / ${maxHp}`, detail: '', reason: null, run: order({ type, target }) };
    });

  const entries = (): Entry[] => {
    const { status, actor } = combat.state;
    if (status !== 'hero' || actor === 'boss') return [];
    return asking ? choices(asking) : actions(actor);
  };

  const confirm = () => {
    const entry = entries()[index];
    if (entry && entry.reason === null) entry.run();
  };
  const choose = (at: number) => {
    if (at < 0 || at >= entries().length) return;
    index = at;
    confirm();
  };

  return {
    view() {
      const { actor } = combat.state;
      const list = entries();
      if (list.length === 0 || actor === 'boss') return null;
      return {
        hero: actor,
        question: asking && (asking === 'heal' ? 'Soigner qui ?' : 'Relever qui ?'),
        items: list.map(({ label, cost, detail, reason, shortcut }) => ({ label, cost, detail, reason, shortcut })),
        index,
      };
    },
    handle(action) {
      const { length } = entries();
      if (length === 0) return;
      if (action === 'up') index = (index + length - 1) % length;
      else if (action === 'down') index = (index + 1) % length;
      else if (action === 'confirm') confirm();
      else if (asking) {
        asking = null;
        index = 0;
      }
    },
    choose,
    quick(shortcut) {
      if (asking && shortcut === 'attack') return confirm();
      choose(entries().findIndex(entry => entry.shortcut === shortcut));
    },
    hover(at) {
      if (at >= 0 && at < entries().length) index = at;
    },
  };
}
