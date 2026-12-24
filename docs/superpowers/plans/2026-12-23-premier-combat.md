# Requiem, premier combat : plan de développement

> Gardé pour mémoire. L'état actuel du jeu est décrit dans `docs/GAMEPLAY.md` et les documents cités par le `README.md`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** un combat complet, 3 héros contre 1 boss, jouable de l'écran titre au bilan dans un navigateur PC.

**Architecture:** un moteur de combat en TypeScript pur décide de tout (tours, dégâts, fenêtres de défense) et émet des événements. La scène 3D, l'interface et le son ne font qu'écouter ces événements. Une horloge de jeu unique permet le ralenti sans fausser le timing.

**Tech Stack:** TypeScript 7.1.2, Vite 8.4.5, React 19.3.1, `@babylonjs/core` et `@babylonjs/loaders` 9.40.0, Vitest 5.1.2, Playwright 1.66.1, `@gltf-transform/cli` 4.5.1.

**Spec:** « Conception du premier combat », https://claude.ai/artifact/AKBJ4HreUQ9kEtvnRcQcM5 (validée le 23/12/2026). À exporter en Markdown dans `docs/superpowers/specs/2026-12-23-premier-combat-design.md` à la tâche 1.

## Global Constraints

- Nom affiché du jeu : **Requiem**. Textes du jeu en français, code en anglais.
- `src/core` et `src/data` n'importent ni Babylon, ni React, ni le DOM.
- Aucun `Math.random`, `Date.now` ou `setTimeout` dans `src/core` : hasard par graine, temps reçu par `advance(dtMs)`.
- Toutes les durées sont en millisecondes de jeu, jamais en nombre d'images.
- PC uniquement : clavier, souris, manette. WebGL2 suffit pour ce combat.
- Premier chargement sous 15 Mo ; 60 images/s sur un portable sans carte graphique dédiée.
- Modèles externes en CC0 seulement, polices en SIL OFL 1.1, tous listés dans `CREDITS.md`.
- Versions exactes dans `package.json` (pas de `^`).

## Écarts avec la conception

- **Modèles :** packs KayKit (CC0) au lieu de l'Universal Animation Library. Vérifié dans les fichiers : `Block`, `Dodge_Backward`, `Jump_Full_Short`, `Hit_A` et `Death_A` y sont, sur le même squelette pour les héros et le boss. Leur style est mignon, donc ils restent provisoires. Le point de contrôle 1 sert à en décider.
- **Textures :** WebP au lieu de KTX2. Il n'y a qu'une texture 1024² par personnage, le gain serait nul. KTX2 viendra avec la map.

## Review Focus

1. L'onglet perd le focus pendant une attaque : le jeu se met en pause et aucun coup ne part en l'absence du joueur. (tâche 5)
2. Une touche reste enfoncée : un seul appui compte. (tâche 5)
3. Le joueur martèle les trois touches : la première compte, les autres sont bloquées, jamais trois défenses à la fois. (tâche 2)
4. Quelqu'un meurt au milieu d'une action (cible à terre pendant l'enchaînement, boss tué par une contre-attaque) : la suite s'annule proprement. (tâche 4)
5. WebGL absent ou modèle introuvable : un message clair, pas un écran noir. (tâche 6)

## Structure des fichiers

```
src/core/      types.ts  rng.ts  timeline.ts  defense.ts  combat.ts  bossAi.ts
src/data/      heroes.ts  boss.ts  tuning.ts
src/input/     clock.ts  input.ts
src/scene/     engine.ts  arena.ts  candles.ts  actor.ts  clipSync.ts  camera.ts  effects.ts  director.ts  quality.ts
src/audio/     audio.ts
src/ui/        App.tsx  Title.tsx  Hud.tsx  ActionMenu.tsx  Feedback.tsx  Summary.tsx  TuningPanel.tsx  useCombat.ts  ui.css
src/dev/       bot.ts
src/game.ts    relie horloge, commandes, moteur, scène, son
scripts/       assets.sh  make-sounds.mjs  size.mjs
tests/         un fichier par module ; e2e/ pour Playwright
```

---

### Task 1: Projet, données et ordre des tours

**Files:** Create `package.json`, `vite.config.ts`, `tsconfig.json`, `src/core/types.ts`, `src/core/rng.ts`, `src/core/timeline.ts`, `src/data/{heroes,boss,tuning}.ts` · Test `tests/timeline.test.ts`

**Interfaces (Produces):**

```ts
type HeroId = 'duelist' | 'colossus' | 'mage';
type ActorId = HeroId | 'boss';
type DefenseKind = 'parry' | 'dodge' | 'jump';
createRng(seed: number): { next(): number; pick<T>(items: T[], weights: number[]): T };
createTimeline(speeds: Record<ActorId, number>): Timeline;
interface Timeline {
  next(isActive: (a: ActorId) => boolean): ActorId;            // avance et consomme le tour
  preview(count: number, isActive: (a: ActorId) => boolean): ActorId[];
  delay(actor: ActorId, fraction: number): void;               // fraction de son intervalle
  setSpeed(actor: ActorId, speed: number): void;               // vaut pour les intervalles suivants
  reset(actor: ActorId): void;                                 // après un relèvement
}
```

**Valeurs :**

| | PV | Vitesse | Attaque | Compétence (3 PA) |
| --- | --- | --- | --- | --- |
| duelist | 100 | 12 | 40 | 120 |
| colossus | 160 | 7 | 50 | 110, `delay('boss', 1/3)` |
| mage | 80 | 9 | 25 et 1 marque (max 4) | 60 × marques |
| boss | 1400 | 16 | | |

`tuning.ts` exporte un objet modifiable en direct :

```ts
export const tuning = {
  window: { parry: 130, dodge: 260, jump: 300 }, lateGrace: 40,
  lock: { parry: 300, dodge: 400, jump: 400 }, lateNotice: 250,
  counterDamage: 80, elanStep: 0.25, elanMax: 4, apMax: 9,
  potions: 3, potionHeal: 60, reviveRatio: 0.4, enrageAt: 0.5, enrageSpeed: 1.15,
};
```

**Règle :** chaque acteur joue tous les `100 / vitesse`. Le premier tour du boss arrive à 1,5 intervalle, pour qu'un héros ouvre toujours le combat. Égalité : duelist, mage, colossus, boss.

- [ ] **Step 1:** créer le projet Vite (React + TypeScript strict), Vitest, `git init`, et exporter la conception dans `docs/superpowers/specs/`.
- [ ] **Step 2: tests qui échouent**

```ts
const all = () => true;
test('un héros ouvre, puis le boss', () =>
  expect(createTimeline(SPEEDS).preview(6, all)).toEqual(['duelist','boss','mage','colossus','boss','duelist']));
test('le bélier retarde le boss derrière la mage', () => {
  const t = createTimeline(SPEEDS); t.delay('boss', 1 / 3);
  expect(t.preview(4, all)).toEqual(['duelist','mage','boss','colossus']); });
test('un héros à terre est sauté', () =>
  expect(createTimeline(SPEEDS).preview(3, a => a !== 'duelist')).toEqual(['boss','mage','colossus']));
test('preview ne consomme rien', () => {
  const t = createTimeline(SPEEDS); t.preview(6, all); expect(t.next(all)).toBe('duelist'); });
test('même graine, même tirage', () => {
  const a = createRng(7), b = createRng(7); expect([a.next(), a.next()]).toEqual([b.next(), b.next()]); });
```

- [ ] **Step 3:** `npx vitest run tests/timeline.test.ts` → FAIL, modules absents.
- [ ] **Step 4:** implémenter `createRng` (mulberry32) et `createTimeline`.
- [ ] **Step 5:** même commande → 5 PASS. `npx tsc --noEmit` → aucune erreur.
- [ ] **Step 6:** commit `feat: project, data and turn order`.

---

### Task 2: Fenêtres de défense

**Files:** Create `src/core/defense.ts` · Test `tests/defense.test.ts`

**Interfaces**
- Consumes: `tuning`, `DefenseKind`
- Produces:

```ts
type PressResult = 'armed' | 'early' | 'late' | 'wrong' | 'locked' | 'idle';
interface IncomingHit { id: number; impactAt: number; accepts: DefenseKind[] }
interface HitResult { id: number; outcome: 'parried' | 'dodged' | 'jumped' | 'hit';
  offsetMs: number | null; parryable: boolean; miss: 'early' | 'wrong' | 'none' | null }
createDefense(): { queue(h: IncomingHit): void; press(kind: DefenseKind, at: number): PressResult;
  resolve(now: number): HitResult[]; clear(): void };
```

**Algorithme de `press` :**
1. Si `at < lockedUntil` ou si une défense est déjà armée : `locked`.
2. Prendre le premier coup non résolu. Aucun : `late` si un coup raté date de moins de `lateNotice`, sinon `idle`.
3. Type non accepté : `wrong`, verrou.
4. `impactAt - at > window[kind]` : `early`, verrou.
5. Sinon `armed`. `parryable` vaut vrai pour une esquive arrivée dans la fenêtre de parade.

Le verrou dure `at + lock[kind]`. Un coup se résout quand `now > impactAt + lateGrace`, et une défense réussie lève le verrou.

- [ ] **Step 1: tests qui échouent** (coup d'arme à `impactAt: 1000`)

```ts
test.each([[870,'armed'],[869,'early'],[1040,'armed']])('parade à %i → %s', (at, r) => expect(withHit().press('parry', at)).toBe(r));
test.each([[740,'armed'],[739,'early']])('esquive à %i → %s', (at, r) => expect(withHit().press('dodge', at)).toBe(r));
test('saut contre une lame', () => expect(withHit().press('jump', 900)).toBe('wrong'));
test('parade contre une onde', () => expect(withWave().press('parry', 950)).toBe('wrong'));
test('saut contre une onde', () => expect(withWave().press('jump', 700)).toBe('armed'));
test('martelage : appui raté à 700, bloqué à 900, coup reçu', () => {
  const d = withHit(); d.press('parry', 700);
  expect(d.press('parry', 900)).toBe('locked');
  expect(d.resolve(1041)[0]).toMatchObject({ outcome: 'hit', miss: 'early' }); });
test('trois touches ensemble : une seule défense', () => {
  const d = withHit();
  expect(['parry','dodge','jump'].map(k => d.press(k, 950))).toEqual(['armed','locked','locked']); });
test('trop tard', () => { const d = withHit(); d.resolve(1041); expect(d.press('parry', 1100)).toBe('late'); });
test('esquive parable', () => { const d = withHit(); d.press('dodge', 900);
  expect(d.resolve(1041)[0]).toMatchObject({ outcome: 'dodged', parryable: true, offsetMs: -100 }); });
test('deux parades à 500 ms d’écart', () => { const d = withHits(1000, 1500);
  d.press('parry', 950); d.resolve(1041); expect(d.press('parry', 1450)).toBe('armed'); });
```

- [ ] **Step 2:** `npx vitest run tests/defense.test.ts` → FAIL.
- [ ] **Step 3:** implémenter `createDefense`.
- [ ] **Step 4:** même commande → tout PASS.
- [ ] **Step 5:** commit `feat: defense windows`.

---

### Task 3: Moteur, tours des héros

**Files:** Create `src/core/combat.ts` · Test `tests/combat-heroes.test.ts`

**Interfaces**
- Consumes: `createTimeline`, `createDefense`, `createRng`, données
- Produces:

```ts
type Command = { type: 'attack' } | { type: 'skill' } | { type: 'guard' }
  | { type: 'heal' | 'revive'; target: HeroId };
interface CombatState {
  status: 'hero' | 'acting' | 'boss' | 'enrage' | 'victory' | 'defeat';
  actor: ActorId; order: ActorId[];                       // 6 prochains tours
  heroes: Record<HeroId, { hp: number; maxHp: number; ap: number }>;
  boss: { hp: number; maxHp: number; marks: number; enraged: boolean };
  elan: number; guarding: boolean; potions: number;
  stats: { parried: number; dodged: number; jumped: number; hit: number; elapsedMs: number };
}
type CombatEvent =
  | { type: 'turn'; actor: ActorId }
  | { type: 'heroAction'; hero: HeroId; command: Command; impactMs: number; endMs: number }
  | { type: 'bossAttack'; attack: BossAttackId; targets: HeroId[]; redirected: boolean; impactsMs: number[] }
  | { type: 'press'; hero: HeroId; kind: DefenseKind; result: PressResult }
  | { type: 'hitResolved'; hero: HeroId; result: HitResult; damage: number }
  | { type: 'bossDamaged'; amount: number; by: HeroId; counter: boolean }
  | { type: 'healed' | 'revived' | 'down'; hero: HeroId }
  | { type: 'counter'; hero: HeroId; impactMs: number; endMs: number }
  | { type: 'enrage'; endMs: number } | { type: 'victory' } | { type: 'defeat' };
createCombat(opts: { seed: number }): Combat;
interface Combat { readonly state: CombatState; can(c: Command): boolean; command(c: Command): boolean;
  press(kind: DefenseKind, at: number): void; advance(dtMs: number): void; readonly now: number;
  on(fn: (e: CombatEvent) => void): () => void }
```

**Durées (impact / fin, ms) :** attaque 600/1300 · compétence 900/1900 · soin 600/1200 · relever 900/1600 · rempart 400/900 · contre-attaque 500/1200. Les effets s'appliquent à l'impact.

**Refusé (`can` renvoie faux) :** compétence sous 3 PA ; Éclat sans marque ; rempart sous 1 PA ou par un autre que le colosse ; soin sans fiole, sur un héros à terre ou déjà au maximum ; relever un héros debout ; tout ordre hors de son tour.

- [ ] **Step 1: tests qui échouent.** `play(combat, command)` envoie l'ordre puis avance jusqu'à la fin ; `setup(partial)` part d'un état donné.

```ts
test('attaque : 40 dégâts, +1 PA', …)            // boss 1360, duelist.ap 1
test('Élan ×2 : 60 dégâts, puis Élan à 0', …)     // elan 2 → boss 1340, elan 0
test('Estocade à Élan 4 : 240 dégâts, −3 PA', …)
test('mage : 5 attaques, 4 marques au plus', …)
test('Éclat à 3 marques : 180 dégâts, 0 marque', …)
test('Éclat sans marque : refusé', …)
test('bélier : 110 dégâts et boss retardé dans order', …)
test('soin plafonné : 80 PV → 100, 2 fioles restantes', …)
test('relever : duelist 40, colossus 64, mage 32', …)
test('PA plafonnés à 9', …)
test('double clic sur Attaque : un seul ordre accepté', …)
```

- [ ] **Step 2:** `npx vitest run tests/combat-heroes.test.ts` → FAIL.
- [ ] **Step 3:** implémenter la partie héros. Les effets futurs vivent dans une file triée `{ at, run }` vidée par `advance`.
- [ ] **Step 4:** même commande → tout PASS.
- [ ] **Step 5:** commit `feat: hero turns`.

---

### Task 4: Moteur, boss, seconde moitié et équilibre

**Files:** Create `src/core/bossAi.ts`, `src/dev/bot.ts` · Modify `src/core/combat.ts`, `package.json` (script `balance`) · Test `tests/combat-boss.test.ts`, `tests/balance.test.ts`

**Interfaces**
- Produces: `chooseAttack(rng, history: BossAttackId[], enraged: boolean): BossAttackId`, `BossAttackId = 'slash' | 'chain' | 'wave' | 'fury'`, `runFight(seed: number, profile: { parry: number; dodge: number; jump: number }): { won: boolean; ms: number }`

| Attaque | Impacts (ms) | Dégâts | Cible | Poids |
| --- | --- | --- | --- | --- |
| slash | 900 | 50 | 1 héros | 4 |
| chain | 800, 1300, 2200 | 30 chacun | 1 héros | 4, avant 50 % |
| fury | 700, 1150, 2000, 2450, 3250, puis onde à 4350 | 30 chacun, onde 35 | 1 héros, puis tous | 4, après 50 % |
| wave | 1200 | 45 | tous | 3 |

Le tour du boss finit 700 ms après le dernier coup. Jamais trois fois de suite la même attaque. Cible au hasard parmi les héros debout. La scène de colère dure 3000 ms et n'arrive qu'une fois, à la fin de l'action en cours.

- [ ] **Step 1: tests qui échouent**

```ts
test('parade : 0 dégât, +1 PA, +1 Élan pour la duelliste', …)
test('enchaînement tout paré : contre-attaque de 80', …)
test('deux parades sur trois : pas de contre-attaque', …)
test('onde sautée : personne n’est touché, un seul appui', …)
test('onde ratée : 45 dégâts à chacun', …)
test('rempart : le colosse prend le coup visant la mage, une seule fois', …)
test('rempart annulé si le colosse tombe', …)
test('cible à terre au 2e coup : le 3e est annulé, le tour se termine', …)
test('fury : cible à terre, l’onde part quand même', …)
test('boss tué par une contre-attaque : victoire, plus aucun tour', …)
test('trois héros à terre : defeat, ordres refusés', …)
test('colère à 700 PV, une seule fois, vitesse 18,4', …)
test('jamais trois fois la même attaque sur 1000 tirages', …)
```

- [ ] **Step 2:** `npx vitest run tests/combat-boss.test.ts` → FAIL.
- [ ] **Step 3:** implémenter `chooseAttack` et le tour du boss.
- [ ] **Step 4:** même commande → tout PASS. Commit `feat: boss turns and enrage`.
- [ ] **Step 5:** écrire `runFight` : le bot relève d'abord un allié, soigne sous 35 % de vie, utilise la compétence dès 3 PA (Éclat à partir de 2 marques), sinon attaque. Il défend au taux du profil.
- [ ] **Step 6: test d'équilibre**, 500 combats par profil

```ts
expect(winRate({ parry: .15, dodge: .45, jump: .50 })).toBeWithin(.02, .30);   // débutant
expect(winRate({ parry: .40, dodge: .60, jump: .75 })).toBeWithin(.65, .92);   // moyen
expect(winRate({ parry: .65, dodge: .75, jump: .90 })).toBeGreaterThan(.95);   // bon
```

- [ ] **Step 7:** `npm run balance` → PASS et tableau des victoires et durées. Hors plage : ajuster les dégâts du boss dans `boss.ts`, puis reporter les valeurs dans la conception.
- [ ] **Step 8:** commit `test: fight balance`.

---

### Task 5: Horloge et commandes

**Files:** Create `src/input/clock.ts`, `src/input/input.ts` · Test `tests/clock.test.ts`, `tests/input.test.ts`

**Interfaces (Produces):**

```ts
createClock(): { tick(realNow: number): number; toGame(realMs: number): number; readonly now: number;
  setScale(s: number): void; pause(): void; resume(realNow: number): void; readonly paused: boolean };
type GameAction = DefenseKind | 'up' | 'down' | 'confirm' | 'back' | 'pause';
createInput(target: Window): { drain(): { action: GameAction; realMs: number }[]; dispose(): void };
```

- Clavier par `event.code` : `KeyF` parade, `KeyD` esquive, `Space` saut, flèches, `Enter`, `Escape`. `event.repeat` ignoré. Date de l'appui : `event.timeStamp`.
- Manette standard : bouton 5 (RB) parade, 1 (B) esquive, 0 (A) saut et validation, croix pour les menus. Lecture à chaque image, seul le front montant compte.
- Ordre dans la boucle de `game.ts` : vider les appuis, `combat.press(kind, clock.toGame(realMs))`, puis `combat.advance(clock.tick(now))`.

- [ ] **Step 1: tests qui échouent**

```ts
test('un trou de 5 s ne compte que 100 ms', …)
test('ralenti 0,5 : 100 ms réelles = 50 ms de jeu', …)
test('appui 12 ms après la dernière image, ralenti 0,5 : now + 6', …)
test('pause : tick renvoie 0, puis reprise sans saut', …)
test('touche maintenue : une seule action', …)
test('bouton de manette maintenu : une seule action', …)
test('visibilitychange et blur : action pause', …)
```

- [ ] **Step 2:** `npx vitest run tests/clock.test.ts tests/input.test.ts` → FAIL.
- [ ] **Step 3:** implémenter les deux modules.
- [ ] **Step 4:** même commande → tout PASS. Commit `feat: game clock and input`.

---

### Task 6: Arène et personnages

**Files:** Create `scripts/assets.sh`, `CREDITS.md`, `src/scene/{engine,arena,candles,actor,camera}.ts`, `src/game.ts`, `src/main.tsx` · Test `tests/candles.test.ts`, `e2e/scene.spec.ts`

**Interfaces (Produces):**

```ts
createScene(canvas: HTMLCanvasElement): Promise<SceneRig>;            // rejette avec un message lisible
candlesLit(teamHp: number, teamMax: number): number;                  // 0 à 100
interface ActorView { play(clip: ClipName, opts?: { loop?: boolean }): void;
  setClipTime(clip: ClipName, seconds: number): void; root: TransformNode; head: TransformNode }
type Shot = 'title' | 'heroMenu' | 'heroAttack' | 'bossTurn' | 'counter' | 'enrage' | 'end';
interface CameraRig { cut(shot: Shot, focus: ActorId): void; blend(shot: Shot, focus: ActorId, ms: number): void; shake(power: number): void }
```

**Fichiers sources (GitHub, `KayKit-Game-Assets`, CC0) :**

| Rôle | Modèle | Arme |
| --- | --- | --- |
| duelist | `Rogue.glb` | `sword_1handed` |
| colossus | `Barbarian.glb` | `axe_2handed` |
| mage | `Mage.glb` | `staff` |
| boss | `Skeleton_Warrior.glb`, échelle 2,6, casque et yeux masqués, masque blanc ajouté sur l'os `head` | `sword_2handed` |
| décor | `candle_thin`, `pillar_decorated`, `column`, `floor_tile_large_rocks`, `wall_broken` | |

`assets.sh` : cloner les trois dépôts dans un dossier temporaire, ne garder que les animations de la table ci-dessous, textures en WebP, compression Meshopt. Le décodeur Meshopt est servi par le jeu, pas par un CDN.

| Action | Clip |
| --- | --- |
| attente | `Idle`, colosse `2H_Melee_Idle`, boss `Idle_Combat` |
| attaque / compétence | duelist `1H_Melee_Attack_Slice_Diagonal` / `1H_Melee_Attack_Stab` ; colossus `2H_Melee_Attack_Slice` / `2H_Melee_Attack_Chop` ; mage `Spellcast_Shoot` / `Spellcast_Long` |
| parade, esquive, saut | `Block_Hit`, `Dodge_Backward`, `Jump_Full_Short` |
| touché, à terre, relevé, soin, rempart | `Hit_A`, `Death_A`, `Lie_StandUp`, `Use_Item`, `Blocking` |
| boss, colère et mort | `Taunt_Longer`, `Death_C_Skeletons` |

**Image :** ruine presque noire, brouillard, lumière chaude venant des bougies, contre-jour froid et faible derrière le boss. Une seule lumière à ombres. 100 bougies en instances (un dessin pour les cires, un pour les flammes). Pour durcir le style : couleurs désaturées et assombries, os `head` des héros à 0,75.

- [ ] **Step 1:** test `candlesLit` : `(340,340)→100`, `(170,340)→50`, `(1,340)→1`, `(0,340)→0` → FAIL, puis implémenter → PASS.
- [ ] **Step 2:** écrire `assets.sh`, le lancer. Attendu : moins de 6 Mo au total dans `public/assets`.
- [ ] **Step 3:** construire la scène, les acteurs et les plans de caméra. `game.ts` branche la boucle.
- [ ] **Step 4:** e2e : la page affiche la scène sans erreur console ; WebGL désactivé → « Ton navigateur ne peut pas afficher la 3D » ; modèle en 404 → « Un fichier du jeu n'a pas pu être chargé » et un bouton Réessayer.
- [ ] **Step 5:** captures des plans `title`, `heroMenu` et `bossTurn`, relues à l'œil : silhouettes lisibles, boss dominant, aucun modèle en pose T.
- [ ] **Step 6:** commit `feat: arena and characters`.

**POINT DE CONTRÔLE 1 : Reda regarde l'image et décide du style des personnages. On s'arrête jusqu'à sa réponse.**

---

### Task 7: Interface et premier combat jouable

**Files:** Create `src/ui/*`, `src/scene/clipSync.ts`, `src/scene/director.ts` · Test `tests/clipSync.test.ts`, `e2e/fight.spec.ts`

**Interfaces**
- Consumes: `Combat`, `CombatEvent`, `ActorView`, `CameraRig`
- Produces: `clipTimeAt(tMs, impactMs, contactSec, strikeMs = 250): number`, `createDirector(rig, combat, clock): { update(): void; dispose(): void }`, `useCombat(combat): CombatState`

**Synchronisation, le cœur du ressenti :** l'animation est pilotée par l'horloge du jeu, pas lancée puis oubliée. De 0 à `impact - 250 ms`, le geste s'arme lentement ; les 250 dernières ms se jouent à vitesse réelle, et la lame touche exactement à l'impact. Un coup retardé garde donc le bras levé plus longtemps.

Contact mesuré dans les fichiers (à ±0,05 s, à confirmer image par image) :

| Coup du boss | Clip | Contact |
| --- | --- | --- |
| slash | `2H_Melee_Attack_Slice` | 0,43 s |
| chain et fury, coups impairs | `1H_Melee_Attack_Slice_Diagonal` | 0,40 s |
| chain et fury, coups pairs | `1H_Melee_Attack_Slice_Horizontal` | 0,27 s |
| chain et fury, dernier coup | `2H_Melee_Attack_Chop` | 0,83 s |
| wave | `1H_Melee_Attack_Jump_Chop` | 0,82 s |

**Interface :** ordre des 6 prochains tours en haut, vie du boss, menu à gauche, équipe (PV, PA) à droite, Élan et marques visibles. Un ordre impossible est grisé avec sa raison (« 3 PA requis »). Messages de défense : « Parade », « Esquive », « Saut », « Parable ! », « Trop tôt », « Trop tard », « Mauvaise défense ». Rappel des touches pendant les deux premiers tours du boss. Bilan : parades, esquives, sauts, coups reçus, durée, bouton Recommencer.

- [ ] **Step 1: test `clipTimeAt`**

```ts
expect(clipTimeAt(0, 900, .43)).toBe(0);
expect(clipTimeAt(650, 900, .43)).toBeCloseTo(.18);    // fin de l'armement
expect(clipTimeAt(900, 900, .43)).toBeCloseTo(.43);    // contact
expect(clipTimeAt(1000, 900, .43)).toBeCloseTo(.53);   // suite du geste
```

- [ ] **Step 2:** `npx vitest run tests/clipSync.test.ts` → FAIL, implémenter → PASS.
- [ ] **Step 3:** écrire `director.ts` (événements vers animations et caméra) et l'interface.
- [ ] **Step 4:** e2e avec `?seed=1&bot=expert&speed=8` (mode développement seulement) : titre → combat → « Victoire » → Recommencer → 1400 PV et 3 fioles. Même parcours avec `bot=none` → « Défaite » → Recommencer.
- [ ] **Step 5:** e2e clavier : au tour d'un héros, flèche bas puis Entrée change bien l'action ; Échap met en pause et rien n'avance.
- [ ] **Step 6:** `npx vitest run && npx playwright test` → tout PASS. Commit `feat: playable fight`.

---

### Task 8: Sensations et son

**Files:** Create `src/scene/effects.ts`, `scripts/make-sounds.mjs`, `src/audio/audio.ts` · Modify `src/scene/director.ts`, `src/scene/candles.ts` · Test `tests/director.test.ts`

**Interfaces (Produces):** `createEffects(rig, clock): { hitStop(ms: number): void; slowMo(scale: number, ms: number): void; sparks(at: Vector3): void; groundGlow(ms: number): void; crackMask(): void }`, `createAudio(): { unlock(): Promise<void>; play(id: SoundId, opts?: { pan?: number }): void; music(intensity: 0 | 1 | 2): void; mute(on: boolean): void }`

| Événement | Effet |
| --- | --- |
| parade | arrêt de 80 ms, étincelles, son métallique net, recul du boss |
| esquive / saut | souffle d'air, léger flou latéral |
| contre-attaque | temps à 0,35 pendant 600 ms, caméra `counter` |
| coup reçu | choc sourd, secousse, bougies soufflées une à une |
| onde | le sol rougeoie pendant toute la préparation |
| colère | plan `enrage`, masque fissuré, musique au niveau 2 |

`make-sounds.mjs` synthétise les sons et la boucle musicale en fichiers audio, donc aucune licence et un remplacement facile plus tard. Chaque attaque du boss a son propre bruit de préparation. Le son démarre au clic sur Jouer.

L'option « Réduire les effets » coupe secousses, flashs et flou. Elle est activée d'office avec `prefers-reduced-motion`.

- [ ] **Step 1: tests qui échouent** avec des effets espions : une parade appelle `hitStop(80)` et `play('parry')` une fois ; « Réduire les effets » n'appelle jamais `shake` ; l'arrêt sur image ne change pas `impactsMs` ; soigner rallume les bougies.
- [ ] **Step 2:** `npx vitest run tests/director.test.ts` → FAIL, implémenter → PASS.
- [ ] **Step 3:** captures au moment d'une parade, d'une onde et de la colère, relues à l'œil.
- [ ] **Step 4:** commit `feat: impact, sound and music`.

**POINT DE CONTRÔLE 2 : Reda joue et juge le timing. On règle les fenêtres avec lui.**

---

### Task 9: Réglages, performance et livraison

**Files:** Create `src/ui/TuningPanel.tsx`, `src/scene/quality.ts`, `scripts/size.mjs`, `README.md` · Test `tests/quality.test.ts`

**Interfaces (Produces):** `nextScale(current: number, avgFps: number, stableMs: number): number`

- Panneau de réglage (touche `T`) : fenêtres, tolérance, verrous, dégâts du boss, vitesse du jeu, bouton Copier les valeurs. Il écrit dans `tuning`, sans relancer le combat.
- Qualité : sous 50 images/s pendant 2 s, l'échelle de rendu passe à ×1,25, 2 au maximum. Au-dessus de 58 pendant 10 s, elle redescend d'un cran, 1 au minimum.

- [ ] **Step 1: tests** `nextScale(1, 45, 2000)→1.25`, `(2, 30, 2000)→2`, `(1.25, 60, 10000)→1`, `(1, 45, 500)→1` → FAIL, implémenter → PASS.
- [ ] **Step 2:** écrire le panneau de réglage.
- [ ] **Step 3:** `npm run build && node scripts/size.mjs` → total sous 15 Mo, sinon échec de la commande.
- [ ] **Step 4:** mesurer les images par seconde sur le PC de Reda pendant un tour `fury`. Attendu : 60 en moyenne. À mesurer sur une vraie machine, l'espace de travail n'a pas de carte graphique.
- [ ] **Step 5:** essai à la manette et au clavier AZERTY par Reda.
- [ ] **Step 6:** passer la liste « Le combat est complet quand » point par point, avec une preuve pour chacun.
- [ ] **Step 7:** README (lancer, tester, remplacer un modèle). Commit `feat: tuning, quality and docs`.
- [ ] **Step 8:** mise en ligne sur Vercel, seulement après l'accord de Reda.

**POINT DE CONTRÔLE 3 : Reda dit « c'est bon ». L'exploration et l'histoire ne commencent qu'après.**
