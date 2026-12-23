/** Réglages du combat. Objet volontairement modifiable : le panneau de test écrit dedans en direct. */
export const tuning = {
  /** Avance maximale de l'appui sur l'impact, en ms de jeu. */
  window: { parry: 130, dodge: 260, jump: 300 },
  /** Retard toléré après l'impact, en ms de jeu. */
  lateGrace: 40,
  /** Durée pendant laquelle un appui raté bloque la défense. */
  lock: { parry: 300, dodge: 400, jump: 400 },
  /** Après un coup reçu, délai pendant lequel un appui est signalé « trop tard ». */
  lateNotice: 250,
  counterDamage: 80,
  elanStep: 0.25,
  elanMax: 4,
  apMax: 9,
  marksMax: 4,
  markDamage: 60,
  estocDamage: 120,
  ramDamage: 110,
  ramDelay: 1 / 3,
  guardCost: 1,
  potions: 3,
  potionHeal: 60,
  reviveRatio: 0.4,
  enrageAt: 0.5,
  enrageSpeed: 1.15,
};

export type Tuning = typeof tuning;
