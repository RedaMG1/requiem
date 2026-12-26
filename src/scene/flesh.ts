import type { Material } from '@babylonjs/core/Materials/material';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { calmSheen } from './sheen';

/** Part de reflet gardée, par matière. Une laine et un cheveu renvoient peu, surtout en lumière rasante ; l'acier, lui, n'est pas concerné. */
const SHINE: Readonly<Record<string, number>> = { Corps: 0.3, Cheveux: 0.22 };

/** Règle les matières des trois humains pour les lumières du jeu. Sans effet sur les autres modèles. */
export function dressHuman(meshes: readonly AbstractMesh[]): void {
  if (!meshes.some(mesh => mesh.name === 'Corps')) return;
  const seen = new Set<Material>();
  for (const mesh of meshes) {
    // Le rouge des points dit combien le tissu peut se balancer : ce n'est pas une couleur à montrer.
    if (mesh.name !== 'Cheveux') mesh.useVertexColors = false;
    const { material } = mesh;
    if (!(material instanceof PBRMaterial) || seen.has(material)) continue;
    seen.add(material);
    material.maxSimultaneousLights = 6;
    material.metallicF0Factor = SHINE[material.name] ?? 1;
    calmSheen(material);
    if (material.name === 'Cheveux') {
      // Les mèches gardent la lumière du volume qu'elles couvrent, vues des deux côtés.
      material.backFaceCulling = false;
      material.twoSidedLighting = false;
    }
  }
}
