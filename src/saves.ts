import { betterRecord, RANKS, type Best } from './core/rank';
import { DIFFICULTY_IDS, type DifficultyId } from './data/difficulty';
import { MEAL_ORDER, type MealAnswer, type NightChoice } from './prologue/script';

export interface Options {
  sound: boolean;
  /** Coupe secousses, flashs, arrêts sur image et ralentis d'ambiance. */
  reduced: boolean;
  difficulty: DifficultyId;
  /** Multiplie la lumière de toute l'image. */
  brightness: number;
}

export const BRIGHTNESS = { min: 0.7, max: 1.6, step: 0.1 };

export interface Saves {
  /** `reduced` : ce que demande le système du joueur, tant qu'il n'a rien choisi. */
  options(reduced: boolean): Options;
  keepOptions(options: Options): void;
  best(level: DifficultyId): Best | undefined;
  /** Garde ce combat s'il bat le record. Rend vrai dans ce cas. */
  keepBest(level: DifficultyId, fight: Best): boolean;
  /** Ce que le joueur a répondu dans le prologue, s'il l'a fini : sa sœur s'en souviendra. */
  story(): Story | null;
  keepStory(story: Story): void;
}

export interface Story {
  meal: MealAnswer;
  night: NightChoice;
}

const OPTIONS_KEY = 'requiem.options';
const RECORDS_KEY = 'requiem.records';
const STORY_KEY = 'requiem.story';

type Fields = Partial<{ [key: string]: unknown }>;
const isObject = (value: unknown): value is Fields => typeof value === 'object' && value !== null;

/** Réglages et records, gardés dans le navigateur quand il le permet. Sinon, ils valent pour cette partie. */
export function createSaves(store: Pick<Storage, 'getItem' | 'setItem'>): Saves {
  const read = (key: string): Fields => {
    try {
      const value: unknown = JSON.parse(store.getItem(key) ?? '{}');
      return isObject(value) ? value : {};
    } catch {
      return {};
    }
  };
  const write = (key: string, value: unknown) => {
    try {
      store.setItem(key, JSON.stringify(value));
    } catch {
      // Navigation privée ou stockage plein.
    }
  };

  const saved = read(RECORDS_KEY);
  const records: Partial<Record<DifficultyId, Best>> = {};
  for (const level of DIFFICULTY_IDS) {
    const entry = saved[level];
    if (!isObject(entry)) continue;
    const rank = RANKS.find(r => r === entry.rank);
    if (rank && typeof entry.ms === 'number') records[level] = { rank, ms: entry.ms };
  }

  return {
    options(reduced) {
      const kept = read(OPTIONS_KEY);
      const { brightness } = kept;
      return {
        sound: typeof kept.sound === 'boolean' ? kept.sound : true,
        reduced: typeof kept.reduced === 'boolean' ? kept.reduced : reduced,
        difficulty: DIFFICULTY_IDS.find(id => id === kept.difficulty) ?? 'normal',
        brightness: typeof brightness === 'number' && brightness >= BRIGHTNESS.min && brightness <= BRIGHTNESS.max ? brightness : 1,
      };
    },
    keepOptions: options => write(OPTIONS_KEY, options),
    best: level => records[level],
    keepBest(level, fight) {
      if (!betterRecord(records[level], fight)) return false;
      records[level] = fight;
      write(RECORDS_KEY, records);
      return true;
    },
    story() {
      const kept = read(STORY_KEY);
      const meal = MEAL_ORDER.find(id => id === kept.meal);
      const { night } = kept;
      return meal && (night === 'mother' || night === 'sister') ? { meal, night } : null;
    },
    keepStory: story => write(STORY_KEY, story),
  };
}
