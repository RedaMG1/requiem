/** Ce que le monde entier partage : le nom des zones, leurs matières, et la forme sous laquelle un décor voyage. */

export const ZONE_IDS = ['orchard', 'hollow', 'shore', 'jetty', 'alley', 'square', 'cloister', 'graveyard', 'forecourt', 'minster', 'town'] as const;
export type ZoneId = (typeof ZONE_IDS)[number];

/**
 * Toutes les matières du monde. Une zone n'en ajoute jamais : elle puise ici.
 * C'est ce qui permet d'en avoir des dizaines sans une image ni un programme graphique de plus.
 */
export const MATTERS = ['wall', 'wood', 'thatch', 'ashlar', 'tile', 'slab', 'ground', 'props', 'foliage', 'glow', 'mist', 'brook'] as const;
export type MatterId = (typeof MATTERS)[number];

/** Quand une pièce se montre pendant un combat. */
export type InFight = 'always' | 'never';

/** Un morceau de décor : une matière, un dessin. Les nombres sont rangés serré, prêts pour la carte graphique. */
export interface PartData {
  readonly name: string;
  readonly matter: MatterId;
  /** Il projette une ombre. */
  readonly casts: boolean;
  readonly fight: InFight;
  readonly positions: Float32Array;
  /** Quatre octets par point : la direction, et rien. */
  readonly normals: Int8Array;
  readonly uvs: Float32Array;
  /** Teinte divisée par deux, puis prise au vent. */
  readonly colors: Uint8Array;
  readonly indices: Uint16Array | Uint32Array;
  readonly low: readonly [number, number, number];
  readonly high: readonly [number, number, number];
}

/** Une bougie du décor. `dead` : elle ne se rallumera pas. */
export interface Wick {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly size: number;
  readonly kind: 'path' | 'lit' | 'altar' | 'dead';
  /** Hauteur de la lueur au sol, si elle n'est pas au pied de la bougie. */
  readonly pool?: number;
}

/** Une zone fabriquée, telle qu'elle revient de l'atelier. */
export interface ZoneData {
  readonly parts: readonly PartData[];
  readonly wicks: readonly Wick[];
}
