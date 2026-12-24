import type { PressResult } from '../core/defense';
import type { DefenseKind } from '../core/types';
import type { Difficulty } from '../data/difficulty';
import { tuning } from '../data/tuning';

/** Dernier appui de défense. `offsetMs` : écart avec l'impact, négatif en avance, en temps du jeu. */
export interface Press {
  kind: DefenseKind;
  result: Exclude<PressResult, 'locked' | 'idle'>;
  offsetMs: number;
}

export interface Timing {
  text: string;
  tone: 'perfect' | 'good' | 'bad';
  /** Place de l'appui sur la ligne, en %. */
  mark: number;
  /** Zones où l'appui est bon, puis parfait, en %. */
  zone: Span;
  perfect: Span | null;
}

interface Span {
  left: number;
  width: number;
}

/** Bornes de la ligne, autour de l'impact. */
export const TIMELINE = { from: -520, to: 180 };
/** Sous cet écart, un nombre n'apprend rien. */
const SMALL_MS = 5;

const place = (ms: number) => (100 * (Math.min(TIMELINE.to, Math.max(TIMELINE.from, ms)) - TIMELINE.from)) / (TIMELINE.to - TIMELINE.from);
const span = (from: number, to: number): Span => ({ left: place(from), width: place(to) - place(from) });

/** Ce que l'entraînement montre d'un appui : où il est tombé, et de combien il a manqué. */
export function timingOf({ kind, result, offsetMs }: Press, { window, lateGrace }: Pick<Difficulty, 'window' | 'lateGrace'>): Timing {
  const perfect = kind === 'parry' ? span(-tuning.perfectMs, Math.min(tuning.perfectMs, lateGrace)) : null;
  const verdict = (): Pick<Timing, 'text' | 'tone'> => {
    const off = (ms: number, word: string) => (ms < SMALL_MS ? `Un peu trop ${word}` : `Trop ${word} de ${Math.round(ms)} ms`);
    switch (result) {
      case 'early':
        return { tone: 'bad', text: off(-offsetMs - window[kind], 'tôt') };
      case 'late':
        return { tone: 'bad', text: off(offsetMs - lateGrace, 'tard') };
      case 'wrong':
        return { tone: 'bad', text: 'Ce coup demande une autre défense' };
      case 'armed':
        if (kind === 'parry' && Math.abs(offsetMs) <= tuning.perfectMs) return { tone: 'perfect', text: 'Parfait' };
        return { tone: 'good', text: `Bon, ${Math.round(Math.abs(offsetMs))} ms ${offsetMs > 0 ? 'après' : 'avant'} l’impact` };
    }
  };
  return { ...verdict(), mark: place(offsetMs), zone: span(-window[kind], lateGrace), perfect };
}
