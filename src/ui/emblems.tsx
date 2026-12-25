import type { ReactNode } from 'react';
import type { ActorId } from '../core/types';
import type { Lead } from '../data/heroes';

const HALO = Array.from({ length: 7 }, (_, i) => {
  const angle = ((i - 3) / 3) * 1.75;
  return { x: 20 + Math.sin(angle) * 14.5, y: 19 - Math.cos(angle) * 14.5 };
});

const SHAPES: Record<ActorId, ReactNode> = {
  duelist: (
    <>
      <path d="M20 5c9 4 12 13 12 24l-6 6H14l-6-6C8 18 11 9 20 5z" fill="#8e1f22" />
      <path d="M20 13c5 1 7 6 6 12-1 5-3 8-6 8s-5-3-6-8c-1-6 1-11 6-12z" fill="#1a0c0c" />
      <path d="M20 17c3 0 4.6 3 4.2 7-.3 4-2 7-4.2 7s-3.9-3-4.2-7c-.4-4 1.2-7 4.2-7z" fill="#cbb79a" />
    </>
  ),
  colossus: (
    <>
      <path d="M20 5c7 1 10 6 10 13v13l-10 5-10-5V18C10 11 13 6 20 5z" fill="#8c847c" />
      <path d="M20 5c7 1 10 6 10 13v13l-10 5z" fill="#5c554f" />
      <path d="M12 19.5h16" stroke="#120d0b" strokeWidth="2.6" />
      <path d="M20 7v28" stroke="#b9afa4" strokeWidth="1.4" />
    </>
  ),
  mage: (
    <>
      <path d="M13 21h14l2 14H11z" fill="#19161d" />
      <path d="M12.5 19l1-9c2-2 11-2 13 0l1 9z" fill="#4b4552" />
      <ellipse cx="20" cy="20" rx="17" ry="3.8" fill="#6a6273" />
      <circle cx="20" cy="16.5" r="1.8" fill="#e6944a" />
    </>
  ),
  boss: (
    <>
      {HALO.map(({ x, y }) => (
        <circle key={x} cx={x} cy={y} r="1.7" fill="#f0a552" />
      ))}
      <path d="M20 9c6 0 8 5 8 12 0 8-4 14-8 14s-8-6-8-14c0-7 2-12 8-12z" fill="#d3bd9d" />
      <path d="M13.8 20.5q2.4 1.8 4.7 0M21.5 20.5q2.4 1.8 4.7 0" stroke="#1b1210" strokeWidth="1.3" fill="none" />
      <path d="M16 22v6M24 22v8" stroke="#d98936" strokeWidth="1.5" strokeLinecap="round" />
    </>
  ),
};

/** Le frère se reconnaît à sa lanterne. */
const LANTERN = (
  <>
    <path d="M13.5 12c0-9 13-9 13 0" stroke="#2b2422" strokeWidth="2" fill="none" />
    <path d="M12 14.5 20 9l8 5.5z" fill="#3a302c" />
    <path d="M13 15h14v17H13z" fill="#ffcf7a" />
    <path d="M20 18.5c2.6 3.2 3.6 5 3.6 7.3a3.6 3.6 0 0 1-7.2 0c0-2.3 1-4.1 3.6-7.3z" fill="#fff6dc" />
    <path d="M13 15v17M17.7 15v17M22.3 15v17M27 15v17" stroke="#2b2422" strokeWidth="1.3" />
    <path d="M11.5 31.5h17V35h-17z" fill="#3a302c" />
  </>
);

export function Emblem({ actor, lead }: { actor: ActorId; lead: Lead }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      {actor === 'duelist' && lead === 'brother' ? LANTERN : SHAPES[actor]}
    </svg>
  );
}

export function Flame({ lit }: { lit: boolean }) {
  return (
    <svg viewBox="0 0 12 18" className={lit ? 'flame lit' : 'flame'} aria-hidden="true">
      <path d="M6 1c3 4 5 6.5 5 10a5 5 0 0 1-10 0c0-3.5 2-6 5-10z" />
    </svg>
  );
}
