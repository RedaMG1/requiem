/** Les mots du prologue, écrits par Reda. Le texte complet est dans `docs/PROLOGUE.md`. */

export type Speaker = 'brother' | 'sister' | 'mother' | 'watcher';
export interface Line {
  who: Speaker;
  text: string;
}

export const SPEAKERS: Record<Speaker, string> = { brother: 'Le frère', sister: 'La petite', mother: 'La mère', watcher: 'Le Veilleur' };

/** À table : qui il sauverait. */
export type MealAnswer = 'sister' | 'mother' | 'both' | 'unsure';
/** Cette nuit : qui il a sauvé. */
export type NightChoice = 'mother' | 'sister';

const line = (who: Speaker, text: string): Line => ({ who, text });

export const DAY = {
  tooSlow: line('sister', 'Trop lent !'),
  after: [
    line('brother', 'Pourquoi tu veux apprendre à te battre ?'),
    line('sister', 'Pour te protéger.'),
    line('brother', 'C’est moi, le grand.'),
    line('sister', 'Justement. Toi, personne te protège.'),
  ],
} as const;

export const EVENING = {
  why: line('sister', 'Pourquoi tu fais ça tous les soirs ?'),
  eat: line('mother', 'Mange, ça va refroidir.'),
  question: line('sister', 'Si un monstre attaque, tu sauves qui, maman ou moi ?'),
  promise: [line('mother', 'Tu veilleras sur elle ?'), line('brother', 'Toujours.')],
} as const;

/** Ses quatre réponses possibles, dans l'ordre où elles sont proposées. */
export const MEAL: Record<MealAnswer, { label: string; reply: Line; quoted: string }> = {
  sister: { label: 'Toi.', quoted: 'toi', reply: line('mother', 'Merci, mon fils. Ça fait plaisir.') },
  mother: { label: 'Maman.', quoted: 'maman', reply: line('sister', 'Traître !') },
  both: { label: 'Les deux.', quoted: 'les deux', reply: line('sister', 'Tricheur.') },
  unsure: { label: 'Je sais pas.', quoted: 'je sais pas', reply: line('sister', 'Moi, je sais. Je vous sauve tous les deux.') },
};
export const MEAL_ORDER = ['sister', 'mother', 'both', 'unsure'] as const satisfies readonly MealAnswer[];

export const NIGHT = {
  mother: line('mother', 'Prends ta sœur !'),
  sister: line('sister', 'Sauve maman !'),
  choices: { mother: 'Ta mère', sister: 'Ta sœur' } satisfies Record<NightChoice, string>,
  asked: line('sister', 'C’est bien. C’est ce que j’avais dit.'),
  held: line('sister', 'Me lâche pas !'),
} as const;

/** Il a tout entendu, à table. */
export const question = (meal: MealAnswer): Line[] => [
  line('watcher', 'Tu connais cette question.'),
  line('watcher', `Tout à l’heure, tu as répondu « ${MEAL[meal].quoted} ».`),
  line('watcher', 'Réponds-moi encore.'),
];

/** Le mot de la fin du Veilleur : il compare la réponse de la nuit à celle du repas. */
export function verdict(meal: MealAnswer, night: NightChoice): Line {
  if (meal === 'both' || meal === 'unsure') return line('watcher', 'Tu vois. Tu avais une réponse.');
  return line('watcher', meal === night ? 'Tu ne mentais pas.' : 'Tu mentais.');
}

export const DAWN = { bring: line('mother', 'Ramène-la.') } as const;

/** Temps d'affichage d'une réplique, en ms : celui de la lire, sans traîner. */
export const readingMs = (text: string): number => Math.max(1500, 850 + text.length * 52);
