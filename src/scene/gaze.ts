import type { Vector3 } from '@babylonjs/core/Maths/math.vector';

const degrees = (value: number) => (value * Math.PI) / 180;

/** Ce qu'un cou permet, en radians. */
export const GAZE_MAX = { yaw: degrees(32), down: degrees(24), up: degrees(16) };
/** Temps pour faire les deux tiers du chemin vers une nouvelle cible. */
const EASE_MS = 150;

export interface Gaze {
  yaw: number;
  /** Positif quand la tête se penche. */
  pitch: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Rotation de la tête vers une cible donnée dans son propre repère, où elle regarde vers +Z. */
export function gazeTo(target: Pick<Vector3, 'x' | 'y' | 'z'> | null): Gaze {
  if (!target || target.z <= 0) return { yaw: 0, pitch: 0 };
  const { x, y, z } = target;
  return {
    yaw: clamp(Math.atan2(x, z), -GAZE_MAX.yaw, GAZE_MAX.yaw),
    pitch: clamp(y === 0 ? 0 : Math.atan2(-y, Math.hypot(x, z)), -GAZE_MAX.up, GAZE_MAX.down),
  };
}

export const easeGaze = (from: number, to: number, dtMs: number) => from + (to - from) * (1 - Math.exp(-dtMs / EASE_MS));
