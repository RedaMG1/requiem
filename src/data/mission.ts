/**
 * Les missions. TOUS leurs textes sont ici : pour suivre l'histoire, on ne change que ce fichier. En ville, c'est le bouton « Mission » qui les rappelle.
 * Il ne dit que le but et l'étape en cours, jamais la suite.
 */

/** Ce que le jeu sait de la partie. */
export interface Progress {
  /** Il a trouvé la grille fermée. */
  readonly told: boolean;
  /** Les flammes qui ouvrent la grille, une par une. */
  readonly flames: readonly boolean[];
  /** La grille est ouverte. */
  readonly gate: boolean;
}

export interface Step {
  /** Ce qu'il faut faire maintenant. Doit se comprendre sans le but écrit au-dessus. */
  readonly text: string;
  /** Montre la liste des flammes, allumées ou non. */
  readonly flames?: true;
  /** L'étape est finie : on passe à la suivante. */
  done(progress: Progress): boolean;
}

/** Les deux premières, pendant le prologue (décidées par Reda le 26/12/2026). Elles restent écrites à l'écran. */
export const EARLY = { sword: 'Récupérer mon épée.', family: 'Retrouver maman et la petite.' } as const;

export const MISSION: { readonly goal: string; readonly steps: readonly Step[] } = {
  goal: 'Rejoins la cathédrale',
  steps: [
    { text: 'Va vers le nord, au bout de la ville. La rosace éclairée se voit de loin.', done: ({ told, flames, gate }) => told || gate || flames.includes(true) },
    { text: 'La grille, au nord de la place, s’ouvre quand toutes les flammes brûlent. Approche-toi d’elles pour les allumer.', flames: true, done: ({ gate }) => gate },
    { text: 'La grille est ouverte, au nord de la place. Monte le grand escalier et pousse les portes de la cathédrale.', done: () => false },
  ],
};

/** Le rang de l'étape en cours. La dernière ne finit jamais. */
export function currentStep(progress: Progress, { steps } = MISSION): number {
  const rank = steps.findIndex(step => !step.done(progress));
  return rank < 0 ? steps.length - 1 : rank;
}
