import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mark, MarkId } from '../types';
import { SPOTS } from './layout';

/** Les places de l'histoire, prêtes à servir. */
export const createMarks = () => Object.fromEntries(Object.entries(SPOTS).map(([id, { x, z, facing }]) => [id, { position: new Vector3(x, 0, z), facing }])) as Record<MarkId, Mark>;
