import type { Engine } from '@babylonjs/core/Engines/engine';
import type { Scene } from '@babylonjs/core/scene';
import { createRoot } from 'react-dom/client';
import { WANDERERS, WATCHER, type Foe } from '../data/foes';
import type { Audio } from '../audio/audio';
import { createGame, type Encounter, type Game, type Host } from '../game';
import type { Stage } from '../scene/engine';
import type { Masonry } from '../scene/nave';
import { Interface } from '../ui/App';
import { PLACES, surfaceAt } from './ambience';
import { FOES, GROUNDS, type Ground } from './plan';
import '../ui/ui.css';

/** Comment le combat commence : elle a frappé la première, dans le dos ou de face, ou c'est elle qu'on a surprise. */
export type Opening = 'ambush' | 'first' | 'caught';

/** Ce que l'ouverture change. Frapper dans le dos entame sa garde ; se faire surprendre lui laisse le premier coup. */
const STARTS: Record<Opening, Encounter['start']> = {
  ambush: { actor: 'duelist', rupture: 45, ap: { duelist: 3, colossus: 1, mage: 1 } },
  first: { actor: 'duelist', rupture: 15, ap: { duelist: 1, colossus: 1, mage: 1 } },
  caught: { actor: 'boss' },
};

export interface Fight {
  /** Un veilleur errant, par son rang, là où on l'a croisé. */
  wanderer(index: number, opening: Opening): void;
  /** Le Veilleur, dans la nef. */
  watcher(): void;
  frame(realNow: number): void;
  sleep(on: boolean): void;
  setSound(on: boolean): void;
  /** Un bruit du combat, joué sur la carte. */
  play: Audio['play'];
  readonly foe: Foe;
  readonly game: Game;
}

/** Prépare le combat pendant le chargement de la carte, sur le même moteur, pour qu'il n'y ait plus rien à attendre ensuite. */
export async function createFight(canvas: HTMLCanvasElement, engine: Engine, town: Masonry, place: HTMLElement, stagesFor: (scene: Scene) => Record<Ground, Stage>, onLeave: Host['leave']): Promise<Fight> {
  const root = createRoot(place);
  const game = await createGame(canvas, {
    engine,
    lead: 'brother',
    town,
    leave(outcome) {
      root.render(null);
      onLeave(outcome);
    },
  });
  const { rig } = game;
  const stages = stagesFor(rig.scene);
  // Une image de chaque décor, avec son adversaire : les programmes sont prêts avant le premier combat.
  for (const stage of [...Object.values(stages), null]) {
    rig.setStage(stage);
    rig.setOpponent(stage !== null);
    rig.update(16, 0);
    rig.render();
    await rig.scene.whenReadyAsync();
    rig.render();
  }
  const begin = (encounter: Encounter, ground: Ground | null) => {
    const stage = ground && stages[ground];
    rig.setStage(stage);
    rig.setOpponent(encounter.foe !== WATCHER);
    game.score.ground(ground ? surfaceAt(GROUNDS[ground].x, GROUNDS[ground].z) : 'stone');
    // Contre le Veilleur, la musique du parvis monte sans coupure.
    if (ground) game.score.theme(PLACES[ground].battle, { fresh: true });
    else game.score.theme('watcher');
    game.fight(encounter);
    root.render(<Interface game={game} />);
  };
  return {
    wanderer(index, opening) {
      const foe = WANDERERS[index]!;
      begin({ foe, start: STARTS[opening]!, opening: foe.attacks.slice(0, 1) }, FOES[index]!.ground);
    },
    watcher() {
      begin({ foe: WATCHER, intro: true, summary: true }, null);
    },
    frame: game.frame,
    sleep: game.sleep,
    play: game.play,
    game,
    setSound(on) {
      if (game.view().options.sound !== on) game.toggle('sound');
    },
    get foe() {
      return game.view().foe;
    },
  };
}
