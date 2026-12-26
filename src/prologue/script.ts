/**
 * TOUTES LES RÉPLIQUES DU PROLOGUE. C'est le seul fichier à toucher pour changer un texte.
 *
 * - Une réplique : `line('sister', 'Il remarche !')`. Qui parle, puis ce qui est dit.
 * - On peut en ajouter, en retirer ou les changer d'ordre dans une liste : la scène suit toute seule.
 * - En plus, si l'on veut : `feel`, la tête qu'il fait ; `wait`, un silence avant, en millièmes de seconde ; `to`, à qui il parle.
 * - Entre guillemets simples, l'apostrophe s'écrit ’.
 *
 * Le texte vient de `docs/SCENES-DU-DEBUT.md`, écrit avec Reda le 26/12/2026. `// Claude` : une réplique ajoutée pour remplir un creux
 * de l'histoire, à la demande de Reda, et qu'il n'a pas encore validée. Les creux sont dans `docs/TROUS.md`.
 */

import { BROTHER } from '../data/heroes';
import type { HumanId } from './types';

export type Speaker = HumanId;
interface Cue {
  feel?: 'calm' | 'smile' | 'fear' | 'anger' | 'grief';
  wait?: number;
  to?: Speaker;
}
export interface Line extends Cue {
  who: Speaker;
  text: string;
}

export const SPEAKERS: Record<Speaker, string> = { brother: BROTHER, sister: 'Lisa', mother: 'La mère', stranger: 'L’inconnu' };

/** Sous la vieille cathédrale : qui il a portée dehors. L'autre choix se fait en marchant. */
export type Saved = 'mother' | 'sister';

const line = (who: Speaker, text: string, cue: Cue = {}): Line => ({ who, text, ...cue });
type Talk = readonly Line[];

// ───────────────────────────── 1. LA PATTE DU CHEVAL ─────────────────────────────
export const HORSE = {
  /** Elle dort. Il pose le cheval contre elle. */
  asleep: [
    line('sister', 'Il a mal ?', { wait: 500 }),
    line('brother', 'Plus maintenant.', { feel: 'smile', wait: 500 }),
  ],
} as const satisfies Record<string, Talk>;

// ───────────────────────────── 2. LE MATIN ─────────────────────────────
export const MORNING = {
  /** Quelque chose galope sur son bras. */
  miracle: [
    line('sister', 'Il remarche !', { feel: 'smile' }),
    line('brother', 'Qui ça ?', { feel: 'calm', wait: 300 }),
    line('sister', 'Sa patte a guéri. Toute seule.'),
    line('brother', 'Toute seule ?'),
    line('sister', 'J’ai dormi contre lui toute la nuit. C’est comme ça qu’on guérit.', { feel: 'calm' }),
    line('brother', 'Il a eu de la chance, alors.', { feel: 'smile', wait: 500 }),
  ],
  /** Le trou de ses bottes est recousu, avec du fil rouge. */
  boots: [
    line('brother', 'Maman. Mes bottes.'),
    line('mother', 'Qu’est-ce qu’elles ont ?', { wait: 300 }),
    line('brother', 'Hier, elles étaient trouées.'),
    line('mother', 'Elles ont dû guérir.', { wait: 500 }),
    line('sister', 'Elles ont dormi contre quelqu’un ?', { to: 'mother' }),
    line('mother', 'Sûrement.', { feel: 'smile' }),
  ],
  /** La petite est partie jouer plus loin. */
  truth: [
    line('mother', 'Un jour, il faudra lui dire.', { feel: 'calm', to: 'brother' }),
    line('brother', 'Lui dire quoi ?', { to: 'mother' }),
    line('mother', 'Que ce qui est cassé guérit pas tout seul.'),
    line('brother', 'Pas aujourd’hui.', { wait: 700, to: 'mother' }),
  ],
  notToday: [
    line('mother', 'Non. Pas aujourd’hui.', { feel: 'smile', to: 'brother' }),
  ],
  /** Debout sur une chaise. */
  spider: [
    line('sister', 'Tue-la !', { feel: 'fear' }),
    line('brother', 'Elle t’a fait quoi ?', { feel: 'smile' }),
    line('sister', 'Elle m’a regardée.', { feel: 'anger' }),
  ],
  /** Elle est sous le bol. */
  trapped: [
    line('sister', 'T’as pas peur qu’elle te morde ?', { feel: 'calm' }),
    line('brother', 'Si.'),
    line('sister', 'Alors pourquoi tu l’écrases pas ?'),
    line('mother', 'Écraser, tout le monde sait faire.', { wait: 600, to: 'sister' }),
  ],
  /** Il la porte dehors. Elle suit, trois pas derrière. */
  outside: [
    line('sister', 'Et si elle revient ?', { wait: 900 }),
    line('brother', 'Je la ressors.'),
    line('sister', 'Et si c’était un loup ?'),
    line('brother', 'Faudrait un plus grand bol.', { feel: 'smile' }),
  ],
  hands: [
    line('sister', 'T’as les mains de maman.', { feel: 'smile', wait: 700 }),
  ],
  chest: [
    line('mother', 'Arthas, tu peux nettoyer le coffre ?', { feel: 'calm', to: 'brother' }),
    line('brother', 'Comme d’habitude.', { feel: 'smile', to: 'mother' }),
  ],
  /** Le bois est propre. Il passe aux ferrures. Il y a une serrure, et pas de clé. */
  father: [
    line('brother', 'Un jour, faut que tu me dises ce qu’il y a dedans.', { feel: 'calm', to: 'mother' }),
    line('mother', 'Je sais pas. Ton père l’a laissé là avant de nous abandonner.', { wait: 700, feel: 'calm' }),
  ],
  dust: [
    line('brother', 'Alors pourquoi on le nettoie ?', { to: 'mother' }),
    line('mother', 'Parce qu’il prend la poussière.', { wait: 800 }),
  ],
} as const satisfies Record<string, Talk>;

// ───────────────────────────── 3. LA CLÔTURE ─────────────────────────────
export const FENCE = {
  /** Dans la rue, avec Lisa devant. */
  stones: [
    line('sister', 'Un pavé sur deux. Si tu touches l’autre, t’es mort.', { feel: 'smile', wait: 900 }), // Claude
    line('brother', 'Et si je tombe ?', { feel: 'smile' }), // Claude
    line('sister', 'Je te tire.'), // Claude
  ],
  /** La vieille cathédrale, au bout de la rue. */
  closed: [
    line('sister', 'Pourquoi elle est fermée, la vieille cathédrale ?', { feel: 'calm', wait: 500 }), // Claude
    line('brother', 'Elle a toujours été fermée.', { feel: 'calm' }), // Claude
  ],
  /** Le vieux voisin a regardé par sa fenêtre, puis plus rien. */
  thanks: [
    line('sister', 'Il t’a même pas dit merci.', { feel: 'anger' }),
    line('brother', 'Il a mal au dos.', { feel: 'smile' }),
    line('sister', 'À la bouche aussi ?', { feel: 'calm' }),
  ],
} as const satisfies Record<string, Talk>;

// ───────────────────────────── 4. L'INCONNU ─────────────────────────────
export const STRANGER = {
  call: [
    line('sister', 'Arthas !', { feel: 'fear' }), // Claude
  ],
  kneel: [
    line('stranger', 'Vas-y.', { feel: 'grief', wait: 900 }),
  ],
  /** L'épée est levée. Elle ne descend pas. */
  hungry: [
    line('brother', 'T’as faim ?', { feel: 'calm', wait: 1200 }),
  ],
  keep: [
    line('brother', 'Garde-le.', { feel: 'smile', wait: 1300 }),
  ],
  after: [
    line('sister', 'Il nous a volés.', { feel: 'anger' }),
    line('brother', 'Il avait faim. C’est pas bien, d’avoir faim.', { feel: 'calm' }),
    line('sister', 'Tu l’aurais tué ?', { feel: 'calm', wait: 900 }),
    line('brother', 'Non.'),
    line('sister', 'Tant mieux.', { wait: 400 }),
  ],
} as const satisfies Record<string, Talk>;

// ───────────────────────────── 5. LE DÎNER, LE COUCHER ─────────────────────────────
export const SUPPER = {
  bread: [
    line('mother', 'Où est passé le pain ?', { feel: 'calm', wait: 500 }),
    line('brother', 'Quelqu’un avait plus faim que nous.', { feel: 'calm', wait: 900, to: 'mother' }),
  ],
  bowl: [
    line('sister', 'C’est pas celui de l’araignée, au moins, mon bol ?', { to: 'brother' }),
  ],
  /** Il n'a pas répondu assez vite. */
  laugh: [
    line('sister', 'Arthas !', { feel: 'anger', wait: 1300, to: 'brother' }),
  ],
  question: [
    line('sister', 'Si un monstre attaque, tu sauves qui, maman ou moi ?', { feel: 'smile', wait: 500, to: 'brother' }),
    line('brother', 'Les deux.', { feel: 'smile', wait: 300, to: 'sister' }),
    line('sister', 'Tricheur.', { to: 'brother' }),
    line('brother', 'J’ai deux bras.', { to: 'sister' }),
    line('sister', 'Et ton épée, tu la tiens avec quoi ?', { feel: 'calm', wait: 300, to: 'brother' }),
  ],
  /** Il a vu l'inconnu s'enfuir. Il a fermé la porte. */
  wind: [
    line('mother', 'C’était quoi ?', { feel: 'calm', to: 'brother' }), // Claude
    line('brother', 'Rien. Le vent.', { feel: 'calm', wait: 700, to: 'mother' }), // Claude
  ],
  /** La bougie brûle encore, au bord de la fenêtre. */
  candle: [
    line('brother', 'Je souffle la bougie ?', { to: 'mother' }), // Claude
    line('mother', 'Laisse.', { wait: 300 }), // Claude
    line('brother', 'Tu l’attends encore ?', { wait: 700, to: 'mother' }), // Claude
    line('mother', 'J’attends personne.', { wait: 900 }), // Claude
  ],
  cut: [
    line('sister', 'Montre.', { feel: 'calm' }),
    line('brother', 'C’est rien.'),
    line('sister', 'Ça saigne, rien ?'),
  ],
  stay: [
    line('sister', 'Faut que tu restes toute la nuit. Sinon ça marche pas.', { wait: 900 }),
    line('brother', 'Je reste.', { feel: 'smile', wait: 400 }),
  ],
} as const satisfies Record<string, Talk>;

// ───────────────────────────── 6. LE FEU ─────────────────────────────
export const FIRE = {
  mother: [
    line('brother', 'Maman !', { feel: 'fear' }),
  ],
  anyone: [
    line('brother', 'Y a quelqu’un ?', { feel: 'fear' }),
  ],
  /** Au puits, un seau à ses pieds. Le feu passe sur le toit d'à côté. */
  well: [
    line('brother', 'Tant pis.', { feel: 'anger', wait: 700 }), // Claude
  ],
} as const satisfies Record<string, Talk>;

// ───────────────────────────── 7. LES CENDRES ─────────────────────────────
export const ASHES = {
  hand: [
    line('brother', 'C’est rien.', { feel: 'calm', wait: 900 }),
  ],
} as const satisfies Record<string, Talk>;

// ───────────────────────────── 8. LA VIEILLE CATHÉDRALE ─────────────────────────────
export const CHURCH = {
  call: [
    line('brother', 'Maman ?', { feel: 'fear', wait: 300 }),
  ],
  answer: [
    line('sister', 'Arthas ?', { feel: 'fear', wait: 1500 }),
  ],
  attack: [
    line('stranger', 'Fallait pas venir.', { feel: 'grief' }),
  ],
  where: [
    line('brother', 'Elles sont où ?', { feel: 'anger', wait: 700 }),
    line('stranger', 'Il m’a promis à manger.', { feel: 'grief', wait: 700 }),
    line('brother', 'Elles sont où ?'),
    line('stranger', 'J’avais faim.', { wait: 500 }),
    line('stranger', 'Toi, tu frappes pas. C’est pour ça que je suis venu chez vous en premier.', { wait: 900 }), // Claude
  ],
  goOn: [
    line('stranger', 'Vas-y.', { feel: 'grief', wait: 900 }),
  ],
  spared: [
    line('stranger', 'Pourquoi ?', { feel: 'fear', wait: 900 }),
    line('brother', 'C’est pas pour toi.', { feel: 'calm', wait: 500 }),
  ],
  /** Les bougies se sont éteintes au-dessus de lui. Il se réveille. */
  awake: [
    line('stranger', 'C’est moi qui ai fait ça ?', { feel: 'fear', wait: 900 }),
    line('stranger', 'Le pain. C’est toi, le pain.', { feel: 'calm', wait: 1500 }),
    line('brother', 'Elles sont où ?', { feel: 'anger' }),
  ],
  below: [
    line('stranger', 'La petite m’a demandé si j’avais encore faim.', { feel: 'grief', wait: 1000 }),
    line('brother', 'Où ?', { wait: 600 }),
    line('stranger', 'Plus bas.'),
  ],
} as const satisfies Record<string, Talk>;

// ───────────────────────────── 9. LES DEUX ─────────────────────────────
export const CHOICE = {
  found: [
    line('sister', 'T’as mis longtemps.', { feel: 'fear', wait: 300, to: 'brother' }), // Claude
  ],
  alive: [
    line('mother', 'T’es vivant.', { feel: 'grief', wait: 700, to: 'brother' }), // Claude
  ],
  /** Elle le lui avoue. Il n'a pas le temps de répondre. */
  candle: [
    line('mother', 'La bougie est tombée. Je l’ai vue.', { wait: 1100, to: 'brother' }), // Claude
    line('brother', 'Quoi ?', { feel: 'calm', wait: 300, to: 'mother' }), // Claude
    line('mother', 'Il avait son couteau sur elle. J’ai continué à marcher.', { wait: 500, to: 'brother' }), // Claude
    line('mother', 'Je savais que tu dormais.', { wait: 1100, to: 'brother' }), // Claude
  ],
  /** L'escalier brûle. Elles sont pieds nus. Il a ses bottes, et son épée. */
  both: [
    line('sister', 'Les deux. T’as dit les deux.', { feel: 'fear', wait: 500, to: 'brother' }), // Claude
    line('sister', 'T’as deux bras.', { wait: 800, to: 'brother' }), // Claude
  ],

  /** S'IL PREND LISA. Sa main à elle ne lâche pas sa manche. */
  behind: [
    line('mother', 'Vas-y. Je suis juste derrière.', { feel: 'calm', wait: 500, to: 'brother' }), // Claude
  ],
  /** Du haut de l'escalier, dans le noir. */
  calls: [
    line('mother', 'Arthas ?', { wait: 300 }), // Claude
    line('mother', 'Arthas !', { wait: 1500 }), // Claude
  ],
  heard: [
    line('sister', 'Elle t’a appelé.', { feel: 'grief', wait: 900 }), // Claude
    line('brother', 'J’ai rien entendu.', { feel: 'calm', wait: 900 }), // Claude
    line('sister', 'Moi, si.', { wait: 700 }), // Claude
  ],

  /** S'IL PREND SA MÈRE. Elle le mord, redescend pieds nus, et remonte Lisa. Lui a les bottes. Il n'a pas bougé. */
  back: [
    line('mother', 'Lâche-moi.', { feel: 'anger', wait: 300 }), // Claude
  ],
  nothingSeen: [
    line('mother', 'Elle a rien vu.', { feel: 'calm', wait: 1200, to: 'brother' }), // Claude
    line('mother', 'Dis-lui que c’est toi.', { wait: 1100, to: 'brother' }), // Claude
  ],
  itWasYou: [
    line('sister', 'C’est toi qui es venu ?', { feel: 'calm', wait: 700 }), // Claude
    line('brother', '… Oui.', { wait: 1500 }), // Claude
    line('sister', 'Je savais.', { wait: 500 }), // Claude
  ],

  /** Dans les deux cas. Il ne répond pas. */
  door: [
    line('sister', 'C’est moi qui ai ouvert la porte.', { feel: 'grief', wait: 1700 }), // Claude
    line('sister', 'Il avait encore faim.', { wait: 700 }), // Claude
  ],
  /** Couchée contre leur mère. */
  allNight: [
    line('sister', 'Faut qu’on reste toute la nuit. Sinon ça marche pas.', { feel: 'calm', wait: 900 }),
  ],
} as const satisfies Record<string, Talk>;
/** Ce qui s'écrit de chaque côté de l'écran quand il faut aller vers l'une ou l'autre. */
export const SIDES: Record<Saved, string> = { mother: 'Maman', sister: 'Lisa' };

/** Ce qui se voit et que personne ne dit. */
export const NOTES = {
  fingers: 'Le bout de ses doigts est piqué. Elle aussi a veillé cette nuit, de l’autre côté du mur.',
  neighbour: 'Le vieux voisin te regarde par sa fenêtre. Puis le rideau retombe.',
  /** Dans le noir, pendant qu'il dort. */
  knock: 'Trois petits coups, très doucement.',
  chest: 'Le coffre n’est plus là.',
  door: 'Tu l’avais fermée.',
  soup: 'La soupe fume encore.',
  candlestick: 'La bougie de la fenêtre.',
  thread: 'C’est le même fil que sur tes bottes.',
  ajar: 'Elle a toujours été fermée.',
  pews: 'Une bougie éteinte à chaque place.',
  hers: 'Deux petits pieds nus, serrés contre le mur.',
  boots: 'Elles sont pieds nus.',
} as const;

/** Temps d'affichage d'une réplique, en ms : celui de la lire, sans traîner. */
export const readingMs = (text: string): number => Math.max(1500, 850 + text.length * 52);
