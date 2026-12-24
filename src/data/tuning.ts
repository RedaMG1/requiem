/** Réglages du combat. Objet volontairement modifiable : le panneau de test écrit dedans en direct. */
export const tuning = {
  /** Durée pendant laquelle un appui raté bloque la défense. */
  lock: { parry: 300, dodge: 400, jump: 400 },
  /** Après un coup reçu, délai pendant lequel un appui est signalé « trop tard ». */
  lateNotice: 250,
  /** Écart maximal d'une parade parfaite avec l'impact. */
  perfectMs: 60,
  /** PA gagnés par une parade, et par une parade parfaite. */
  parryAp: 1,
  perfectAp: 2,
  /** Une frappe juste ajoute 30 % des dégâts de toute l'attaque, partagés entre ses cercles. */
  strikeBoost: 1.3,
  /** Un appui plus en avance que ça n'est pas une frappe ratée : il est ignoré. */
  strikeNotice: 420,
  /** Contre-attaque : pour un coup paré, puis pour chaque coup de plus. */
  counterDamage: 60,
  counterPerHit: 15,
  /** Contre à trois, pour chaque héros. */
  counterTogether: 40,
  counterPerfect: 1.5,
  elanStep: 0.25,
  elanMax: 4,
  apMax: 9,
  marksMax: 4,
  markDamage: 60,
  estocDamage: 120,
  ramDamage: 110,
  ramDelay: 1 / 3,
  ultimateCost: 6,
  danceDamage: 55,
  quakeDamage: 220,
  quakeDelay: 1 / 2,
  requiemDamage: 100,
  requiemPerMark: 60,
  requiemHeal: 30,
  guardCost: 1,
  /** Rupture : ce que chaque action ajoute à la jauge. À `max`, le boss est brisé. */
  rupture: { max: 100, parry: 10, perfect: 16, counter: 10, attack: 3, skill: 6, ram: 14, ultimate: 12, quake: 24, strike: 3 },
  /** Dégâts subis par le boss tant qu'il est brisé. */
  brokenBoost: 1.5,
  potions: 3,
  potionHeal: 60,
  reviveRatio: 0.4,
  enrageAt: 0.5,
  enrageSpeed: 1.15,
};

export type Tuning = typeof tuning;
