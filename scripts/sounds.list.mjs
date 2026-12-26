// Ce qu'est chaque fichier de `public/audio`, en français : son dossier dans le pack, et ce qu'on entend.
// Un nouveau son : une ligne ici, sinon `tests/pack-sounds.test.ts` échoue. Les versions (`hit`, `hit-2`, `m-stone1`, `m-stone2`…) partagent la même ligne.

/** Les dossiers, dans l'ordre. */
export const FOLDERS = {
  pas: '01 Pas',
  gestes: '02 Gestes du frère',
  portes: '03 Veilleuses et portes',
  lieux: '04 Air des lieux (boucles)',
  loin: '05 Au loin',
  errants: '06 Veilleurs errants',
  combat: '07 Combat',
  annonces: '07 Combat/Annonces du Veilleur (ne changent pas)',
  menus: '08 Menus et fins de combat',
  musique: '09 Musique',
  prologue: '10 Prologue',
};

/** nom sans numéro de version : [dossier, ce qu'on entend] */
export const SOUNDS = {
  'm-stone': ['pas', 'pierre, il marche'], 'm-runStone': ['pas', 'pierre, il court'], 'm-pushStone': ['pas', 'pierre, la pointe pousse'],
  'm-wet': ['pas', 'quai mouillé, il marche'], 'm-runWet': ['pas', 'quai mouillé, il court'], 'm-pushWet': ['pas', 'quai mouillé, la pointe pousse'],
  'm-wood': ['pas', 'planches, il marche'], 'm-runWood': ['pas', 'planches, il court'], 'm-pushWood': ['pas', 'planches, la pointe pousse'],
  'm-grass': ['pas', 'herbe et feuilles, il marche'], 'm-runGrass': ['pas', 'herbe et feuilles, il court'], 'm-pushGrass': ['pas', 'herbe et feuilles, la pointe pousse'],
  'm-brake': ['pas', 'il freine ou tourne court'],

  'm-cloth': ['gestes', 'étoffe qui bouge'], 'm-cape': ['gestes', 'cape dans la course'], 'm-lantern': ['gestes', 'lanterne qui balance'], 'm-breath': ['gestes', 'essoufflé'],
  'm-kneel': ['gestes', 'il s’agenouille'], 'm-knee': ['gestes', 'genou sur la pierre'], 'm-wax': ['gestes', 'il ramasse la bougie'], 'm-wick': ['gestes', 'la mèche prend'], 'm-set': ['gestes', 'il repose la bougie'], 'm-drop': ['gestes', 'la bougie lui échappe'],
  'm-palm': ['gestes', 'paume sur la grande porte'], 'm-heave': ['gestes', 'effort pour pousser'],

  'm-windows': ['portes', 'les fenêtres de la rue s’allument'], 'm-altar': ['portes', 'un autel prend feu'], 'm-locked': ['portes', 'grille fermée, il la secoue'], 'm-gate': ['portes', 'la grille s’ouvre'], 'm-doors': ['portes', 'les portes de la cathédrale s’ouvrent'],

  'm-sea': ['lieux', 'mer contre le port'], 'm-canal': ['lieux', 'canal'], 'm-halls': ['lieux', 'halles vides'], 'm-wind': ['lieux', 'vent de nuit'], 'm-crickets': ['lieux', 'grillons'], 'm-leaves': ['lieux', 'feuilles du verger'], 'm-ruins': ['lieux', 'vent dans les ruines'], 'm-nave': ['lieux', 'orgue derrière les portes'],

  'm-rope': ['loin', 'cordage qui se tend'], 'm-hull': ['loin', 'coque contre le quai'], 'm-plop': ['loin', 'quelque chose tombe à l’eau'], 'm-drip': ['loin', 'goutte'], 'm-beam': ['loin', 'charpente qui craque'], 'm-owl': ['loin', 'chouette'], 'm-crow': ['loin', 'corbeau'], 'm-gull': ['loin', 'mouettes'], 'm-rubble': ['loin', 'pierres qui roulent'], 'm-sign': ['loin', 'enseigne qui grince'], 'm-rustle': ['loin', 'bouffée dans les feuilles'], 'm-shutter': ['loin', 'volet qui bat'], 'm-choir': ['loin', 'chœur lointain'], 'm-buoy': ['loin', 'cloche d’une bouée'],

  'm-watcher': ['errants', 'il approche (boucle)'], 'm-hunt': ['errants', 'il l’a vue, poursuite (boucle)'], 'm-noticed': ['errants', 'il la remarque'], 'm-lost': ['errants', 'il renonce'], 'm-melt': ['errants', 'vaincu, il fond'], 'm-first': ['errants', 'elle frappe la première'], 'm-caught': ['errants', 'il l’a surprise'],

  parry: ['combat', 'parade'], perfect: ['combat', 'parade parfaite'], dodge: ['combat', 'esquive'], jump: ['combat', 'saut'], hit: ['combat', 'coup reçu'], down: ['combat', 'à terre'], snuff: ['combat', 'une bougie s’éteint'],
  swing: ['combat', 'lame dans l’air'], swingHeavy: ['combat', 'grande lame dans l’air'], slam: ['combat', 'coup sur les dalles'], crack: ['combat', 'la pierre craque'], quake: ['combat', 'le sol tremble'], enrage: ['combat', 'le Veilleur s’enrage'],
  slash: ['combat', 'entaille'], stab: ['combat', 'pointe'], cleave: ['combat', 'grand coup'], ram: ['combat', 'charge'], strike: ['combat', 'frappe juste'], cast: ['combat', 'sort'], castBig: ['combat', 'grand sort'], spark: ['combat', 'étincelle'], shatter: ['combat', 'éclats'], broken: ['combat', 'garde rompue'], guard: ['combat', 'il se met en garde'], heal: ['combat', 'soin'], revive: ['combat', 'il se relève'], counterStart: ['combat', 'contre-attaque, départ'], counter: ['combat', 'contre-attaque, coup'], ultimate: ['combat', 'attaque ultime'], requiem: ['combat', 'requiem'], ready: ['combat', 'jauge pleine'],
  'p-mail': ['combat', 'armure qui bouge'], 'p-wince': ['combat', 'douleur'], 'p-robe': ['combat', 'grande robe du Veilleur'], 'p-scrape': ['combat', 'lame qui racle la pierre'], 'p-wax': ['combat', 'goutte de cire'],

  windupSlash: ['annonces', 'il va trancher'], windupChain: ['annonces', 'il va enchaîner'], windupWave: ['annonces', 'il va lancer une onde'], windupFury: ['annonces', 'il va se déchaîner'], windupSweep: ['annonces', 'il va balayer'], windupPierce: ['annonces', 'il va transpercer'],

  move: ['menus', 'changer de choix'], confirm: ['menus', 'valider'], refuse: ['menus', 'impossible'], victory: ['menus', 'victoire'], defeat: ['menus', 'défaite'],

  music0: ['musique', 'Le Veilleur, calme'], music1: ['musique', 'Le Veilleur, combat'], music2: ['musique', 'Le Veilleur, colère'], 't-quays': ['musique', 'Les quais, fond'], 't-quays-song': ['musique', 'Les quais, chant'], 't-city': ['musique', 'La ville, fond'], 't-city-song': ['musique', 'La ville, chant'], 't-gardens': ['musique', 'Les jardins, fond'], 't-gardens-song': ['musique', 'Les jardins, chant'], 't-blades': ['musique', 'Combat en ville, base'], 't-blades-high': ['musique', 'Combat en ville, montée'], 't-waltz': ['musique', 'Combat parmi les tombes, base'], 't-waltz-high': ['musique', 'Combat parmi les tombes, montée'],

  'p-humGirl': ['prologue', 'la petite fredonne'], 'p-humBrother': ['prologue', 'le frère fredonne'], 'p-day': ['prologue', 'guitare du matin'], 'p-evening': ['prologue', 'guitare du soir'], 'p-dawn': ['prologue', 'musique de l’aube'], 'p-title': ['prologue', 'cloche du titre'],
  'p-birds': ['prologue', 'oiseaux'], 'p-crickets': ['prologue', 'grillons'], 'p-hearth': ['prologue', 'cheminée'], 'p-wind': ['prologue', 'vent'],
  'p-stick': ['prologue', 'bâton contre bâton'], 'p-tap': ['prologue', 'petit coup de bâton'], 'p-perfect': ['prologue', 'belle parade au bâton'], 'p-whip': ['prologue', 'bâton dans l’air'], 'p-stepGrass': ['prologue', 'pas dans l’herbe'], 'p-stone': ['prologue', 'pas sur la pierre'], 'p-earth': ['prologue', 'pas sur la terre'], 'p-step': ['prologue', 'pas lourd du Veilleur'], 'p-cloth': ['prologue', 'étoffe'], 'p-heave': ['prologue', 'effort'],
  'p-shutter': ['prologue', 'volet'], 'p-light': ['prologue', 'bougie qu’on allume'], 'p-chair': ['prologue', 'chaise'], 'p-table': ['prologue', 'bols et cuillères'], 'p-creak': ['prologue', 'plancher qui grince'], 'p-roof': ['prologue', 'le toit arraché'], 'p-break': ['prologue', 'bois qui casse'], 'p-grab': ['prologue', 'la main qui saisit'], 'p-fall': ['prologue', 'chute'], 'p-hush': ['prologue', 'le son est aspiré'], 'p-heart': ['prologue', 'cœur'], 'p-whisper': ['prologue', 'voix sous les mots du Veilleur'], 'p-slip': ['prologue', 'ses doigts glissent'],
  'p-sigh': ['prologue', 'soupir'], 'p-gasp': ['prologue', 'sursaut'], 'p-panting': ['prologue', 'il halète'], 'p-draw': ['prologue', 'il tire l’épée'], 'p-pick': ['prologue', 'il ramasse le bâton'], 'p-crown': ['prologue', 'bougies de la couronne'], 'p-ember': ['prologue', 'braise'], 'p-leaves': ['prologue', 'feuilles'],
};

/** Retrouve la ligne d'un fichier et le numéro de sa version, 0 s'il n'en a qu'une. */
export function describe(name) {
  const [, base = name, version = 0] = SOUNDS[name] ? [] : (/^(.*?)-?(\d+)$/.exec(name) ?? []);
  const line = SOUNDS[base];
  return line ? { folder: line[0], label: line[1], version: Number(version) } : null;
}
