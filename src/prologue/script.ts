/**
 * TOUTES LES RÉPLIQUES DU PROLOGUE. C'est le seul fichier à toucher pour changer un texte.
 *
 * - Une réplique : `line('sister', 'Trop lent !')`. Qui parle, puis ce qui est dit.
 * - On peut en ajouter, en retirer ou les changer d'ordre dans une liste : la scène suit toute seule.
 * - En plus, si l'on veut : `feel`, la tête qu'il fait ; `wait`, un silence avant, en millièmes de seconde ; `to`, à qui il parle.
 * - Entre guillemets simples, l'apostrophe s'écrit ’.
 *
 * `// Reda` : écrite par Reda, mot pour mot. Le reste est une version PROVISOIRE, que Reda va retravailler (25/12/2026).
 * Deux idées de cette version ne sont pas décidées : le frère vérifie la porte chaque nuit, et la mère s'inquiète de la bougie
 * avant même de voir le Veilleur.
 */

import { BROTHER } from '../data/heroes';

export type Speaker = 'brother' | 'sister' | 'mother' | 'watcher';
type Someone = Exclude<Speaker, 'watcher'>;
interface Cue {
  feel?: 'calm' | 'smile' | 'fear' | 'anger' | 'grief';
  wait?: number;
  to?: Someone;
}
export interface Line extends Cue {
  who: Speaker;
  text: string;
}

export const SPEAKERS: Record<Speaker, string> = { brother: BROTHER, sister: 'La petite', mother: 'La mère', watcher: 'Le Veilleur' };

/** À table : qui il sauverait. */
export type MealAnswer = 'sister' | 'mother' | 'both' | 'unsure';
/** Cette nuit : qui il a sauvé. */
export type NightChoice = 'mother' | 'sister';

const line = (who: Speaker, text: string, cue: Cue = {}): Line => ({ who, text, ...cue });
type Talk = readonly Line[];

// ───────────────────────────── 1. LA COUR ─────────────────────────────
export const DAY = {
  /** Le premier coup, qui porte toujours. */
  tooSlow: [
    line('sister', 'Trop lent !'), // Reda
  ],
  /** Après ta première parade. */
  parried: [
    line('sister', 'T’as fermé les yeux.'),
    line('brother', 'N’importe quoi.'),
    line('sister', 'Si. Juste avant que ça tape. Moi, je les ferme jamais.'),
  ],
  /** La leçon est finie. Ils reprennent leur souffle. */
  after: [
    line('brother', 'Pourquoi tu veux apprendre à te battre ?'), // Reda
    line('sister', 'Pour te protéger.'), // Reda
    line('brother', 'C’est moi, le grand.', { feel: 'smile' }), // Reda
    line('sister', 'Justement. Toi, personne te protège.', { feel: 'calm', wait: 280 }), // Reda
  ],
  /** Elle part vers la maison, tu marches derrière elle. */
  walk: [
    line('brother', 'J’ai besoin de personne.', { feel: 'calm', wait: 700 }),
    line('sister', 'Alors pourquoi tu te lèves la nuit ?'),
    line('brother', 'J’ai soif.', { wait: 300 }),
    line('sister', 'L’eau, elle est de l’autre côté. Toi, tu vas à la porte.'),
  ],
  /** Il ne répond pas. Elle se met à fredonner. */
  hum: [
    line('brother', 'C’est quoi, cet air ?', { wait: 2600 }),
    line('sister', 'C’est pour avoir moins peur. Ça marche, mais faut pas s’arrêter au milieu.', { feel: 'smile' }),
  ],
} as const satisfies Record<string, Talk>;

// ───────────────────────────── 2. LA MAISON ─────────────────────────────
export const EVENING = {
  /** La mère a fermé les volets et allumé une bougie. */
  why: [
    line('sister', 'Pourquoi tu fais ça tous les soirs ?', { to: 'mother' }), // Reda
  ],
  /** Un silence, puis elle change de sujet. */
  eat: [
    line('mother', 'Mange, ça va refroidir.', { feel: 'calm' }), // Reda
    line('sister', 'Tu dis toujours ça.', { to: 'mother' }),
    line('mother', 'Et tu manges toujours froid.', { feel: 'smile', to: 'sister' }),
  ],
  /** L'air de rien. */
  question: [
    line('sister', 'Si un monstre attaque, tu sauves qui, maman ou moi ?', { feel: 'smile', wait: 500 }), // Reda
    line('mother', 'Pas à table.', { feel: 'calm', to: 'sister' }),
    line('sister', 'C’est pour jouer.'),
  ],
  /** Elle dort dans tes bras. Ses yeux sont fermés. */
  carried: [
    line('sister', 'Je dors pas. J’ai les yeux ouverts.', { wait: 900 }),
    line('brother', 'Je vois ça.', { feel: 'smile', to: 'sister' }),
  ],
  /** Au bord du lit, tout bas. */
  bedside: [
    line('mother', 'Tout à l’heure, sa question…', { feel: 'grief' }),
    line('brother', 'C’était pour jouer.', { feel: 'calm', to: 'mother' }),
    line('mother', 'Pas pour elle.'),
    line('mother', 'Et toi, qui veille sur toi ?', { wait: 1100 }),
    line('brother', 'Elle.', { wait: 500, to: 'sister' }),
    line('mother', 'Tu veilleras sur elle ?', { wait: 500 }), // Reda
    line('brother', 'Toujours.', { wait: 700, to: 'sister' }), // Reda
  ],
} as const satisfies Record<string, Talk>;

/** Tes quatre réponses possibles à table. `quoted` : comment le Veilleur la répète, la nuit. */
export const MEAL: Record<MealAnswer, { label: string; quoted: string; reply: Talk }> = {
  sister: {
    label: 'Toi.', quoted: 'toi',
    reply: [
      line('mother', 'Merci, mon fils. Ça fait plaisir.', { feel: 'smile' }), // Reda
      line('sister', 'T’as vu, maman ? Il a même pas réfléchi.', { feel: 'smile', to: 'mother' }),
      line('mother', 'J’ai vu.', { feel: 'calm', wait: 400, to: 'brother' }),
    ],
  },
  mother: {
    label: 'Maman.', quoted: 'maman',
    reply: [
      line('sister', 'Traître !', { feel: 'anger' }), // Reda
      line('sister', 'C’est pas grave. Moi, je cours vite.', { feel: 'calm', wait: 700 }),
    ],
  },
  both: {
    label: 'Les deux.', quoted: 'les deux',
    reply: [
      line('sister', 'Tricheur.', { feel: 'smile' }), // Reda
      line('brother', 'J’ai deux bras.', { feel: 'smile' }),
      line('sister', 'Et ton épée, tu la tiens avec quoi ?', { feel: 'calm' }),
    ],
  },
  unsure: {
    label: 'Je sais pas.', quoted: 'je sais pas',
    reply: [
      line('sister', 'Moi, je sais. Je vous sauve tous les deux.', { feel: 'smile' }), // Reda
      line('brother', 'Et toi, qui te sauve ?'),
      line('sister', 'Ben, toi.', { feel: 'calm', wait: 300 }),
    ],
  },
};
export const MEAL_ORDER = ['sister', 'mother', 'both', 'unsure'] as const satisfies readonly MealAnswer[];

// ───────────────────────────── 3. LA NUIT ─────────────────────────────
export const NIGHT = {
  /** Tu te lèves dans le noir. Elle ne dort pas. */
  awake: [
    line('sister', 'C’est toi ?', { wait: 700 }),
    line('brother', 'Dors. Je vérifie la porte.', { to: 'sister' }),
  ],
  /** La main sur la porte. */
  door: [
    line('brother', 'Elle est fermée.'),
  ],
  /** Un pas, puis un autre. Ça ne vient pas de la porte. */
  candle: [
    line('mother', 'La bougie. Qui a éteint la bougie ?', { feel: 'fear' }),
  ],
  /** Pendant le combat, elle te crie : */
  fight: [
    line('sister', 'Ferme pas les yeux !', { feel: 'fear' }),
  ],
} as const satisfies Record<string, Talk>;

// ───────────────────────────── 4. LE CHOIX ─────────────────────────────
export const CHOICE = {
  /** Le Veilleur lève un bras sur chacune. */
  mother: [
    line('mother', 'Prends ta sœur !'), // Reda
  ],
  sister: [
    line('sister', 'Sauve maman !'), // Reda
  ],
  /** Seulement si tu hésites longtemps. */
  slow: [
    line('watcher', 'Elles attendent.'),
  ],

  /** SI TU SAUVES TA MÈRE. Tu pares le coup. */
  notMe: [
    line('mother', 'Non. Pas moi.', { feel: 'grief' }),
  ],
  /** Le géant tient déjà la petite. Sa voix tremble. */
  asked: [
    line('sister', 'C’est bien. C’est ce que j’avais dit.'), // Reda
  ],

  /** SI TU SAUVES TA SŒUR. Tu la serres contre toi. */
  eyes: [
    line('brother', 'Ferme les yeux.'),
    line('sister', 'Non.'),
  ],
  /** On n'a rien vu. On a entendu. */
  silent: [
    line('sister', 'Pourquoi maman dit plus rien ?', { feel: 'fear' }),
  ],
  /** Une main énorme se referme sur elle. */
  held: [
    line('sister', 'Me lâche pas !'), // Reda
    line('brother', 'Je te tiens.'),
  ],
} as const satisfies Record<string, Talk>;
/** Ce qui s'écrit de chaque côté de l'écran quand il faut courir vers l'une ou l'autre. */
export const SIDES: Record<NightChoice, string> = { mother: 'Ta mère', sister: 'Ta sœur' };

/** Il a tout entendu, à table. (Reda) */
export const question = (meal: MealAnswer): Talk => [
  line('watcher', 'Tu connais cette question.'),
  line('watcher', `Tout à l’heure, tu as répondu « ${MEAL[meal].quoted} ».`),
  line('watcher', 'Réponds-moi encore.'),
];

/** Le mot de la fin du Veilleur : il compare ta réponse de la nuit à celle du repas. (Reda) */
export function verdict(meal: MealAnswer, night: NightChoice): Line {
  if (meal === 'both' || meal === 'unsure') return line('watcher', 'Tu vois. Tu avais une réponse.');
  return line('watcher', meal === night ? 'Tu ne mentais pas.' : 'Tu mentais.');
}

// ───────────────────────────── 5. L'AUBE ─────────────────────────────
export const DAWN = {
  /** SI TA MÈRE EST VIVANTE. Elle tient la bougie éteinte, sans te regarder. */
  bring: [
    line('mother', 'Elle va avoir froid.'),
    line('brother', 'Maman, je…', { wait: 900 }),
    line('mother', 'Ramène-la.', { wait: 300 }), // Reda
  ],
  /** SI TA MÈRE EST MORTE. Devant sa tombe. */
  grave: [
    line('brother', 'J’avais dit toujours.'),
  ],
} as const satisfies Record<string, Talk>;

/** Temps d'affichage d'une réplique, en ms : celui de la lire, sans traîner. */
export const readingMs = (text: string): number => Math.max(1500, 850 + text.length * 52);
