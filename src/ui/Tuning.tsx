import { useState } from 'react';
import { releaseSlider } from './screens';
import { DIFFICULTIES, resetDifficulty, type Difficulty, type DifficultyId } from '../data/difficulty';

interface Row {
  label: string;
  min: number;
  max: number;
  step: number;
  read(d: Difficulty): number;
  write(d: Difficulty, value: number): void;
}

const ROWS: readonly Row[] = [
  { label: 'Parade (ms)', min: 60, max: 400, step: 10, read: d => d.window.parry, write: (d, v) => { d.window.parry = v; } },
  { label: 'Esquive (ms)', min: 100, max: 500, step: 10, read: d => d.window.dodge, write: (d, v) => { d.window.dodge = v; } },
  { label: 'Saut (ms)', min: 100, max: 500, step: 10, read: d => d.window.jump, write: (d, v) => { d.window.jump = v; } },
  { label: 'Retard toléré (ms)', min: 0, max: 150, step: 10, read: d => d.lateGrace, write: (d, v) => { d.lateGrace = v; } },
  { label: 'Vitesse du ralenti', min: 0.2, max: 1, step: 0.05, read: d => d.focus, write: (d, v) => { d.focus = v; } },
  { label: 'Dégâts reçus', min: 0, max: 2, step: 0.1, read: d => d.damage, write: (d, v) => { d.damage = v; } },
];

/** Panneau d'essai (touche T) : change le niveau en cours, tout de suite, jusqu'au prochain rechargement. */
export function Tuning({ level, machine }: { level: DifficultyId; machine: { fps: number; quality: string } }) {
  const [, refresh] = useState(0);
  const [copied, setCopied] = useState(false);
  const rules = DIFFICULTIES[level];
  const change = (act: () => void) => {
    act();
    setCopied(false);
    refresh(n => n + 1);
  };
  const copy = () => {
    const { window, lateGrace, focus, damage } = rules;
    void navigator.clipboard.writeText(JSON.stringify({ level, window, lateGrace, focus, damage })).then(() => setCopied(true), () => setCopied(false));
  };
  return (
    <aside className="tuning board" data-menu aria-label="Réglages d’essai">
      <h2>Réglages, niveau {rules.name}</h2>
      <p>{machine.fps} images par seconde, qualité {machine.quality}</p>
      {ROWS.map(({ label, min, max, step, read, write }) => (
        <label key={label}>
          {label} <b>{read(rules)}</b>
          <input type="range" min={min} max={max} step={step} value={read(rules)} onChange={event => change(() => write(rules, Number(event.target.value)))} onPointerUp={releaseSlider} />
        </label>
      ))}
      <div className="row">
        <button type="button" className="beam lit" onClick={copy}>{copied ? 'Copié' : 'Copier'}</button>
        <button type="button" className="beam" onClick={() => change(() => resetDifficulty(level))}>Remettre</button>
      </div>
    </aside>
  );
}
