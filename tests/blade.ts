import { readFileSync } from 'node:fs';
import { MeshoptDecoder } from 'meshoptimizer';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { NodeIO, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

export interface Tip { t: number; x: number; y: number; z: number; speed: number }

/** Trajet de la pointe de l'arme pendant un geste, vu depuis le personnage : x vers sa gauche, z devant lui. */
export async function bladePath(model: string, reach: number) {
  const at = await rigPath(model);
  return (clip: string): Tip[] => at(clip, 'handslot.r', reach);
}

/** Ce que le jeu ajoute à un modèle : des os plus longs, une échelle, un corps rehaussé. */
export interface Fit { stretch?: Record<string, number>; scales?: Record<string, number>; lift?: number }
export const fitOf = ({ reach, armScale, lift }: { reach: number; armScale: number; lift: number }): Fit => ({
  stretch: Object.fromEntries(['lowerarm.l', 'lowerarm.r', 'wrist.l', 'wrist.r'].map(bone => [bone, reach])),
  scales: { 'upperarm.l': armScale, 'upperarm.r': armScale }, lift,
});

/** Un modèle du jeu, tel qu'il est dans son fichier. */
export async function openModel(model: string) {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  return (await io.readBinary(new Uint8Array(readFileSync(`public/assets/${model}.glb`)))).getRoot();
}

/** Trajet d'un os, ou d'un point à `reach` de lui. */
export async function rigPath(model: string, { stretch = {}, scales = {}, lift = 0 }: Fit = {}) {
  const root = await openModel(model);
  return (clip: string, bone: string, reach = 0): Tip[] => {
    const chain: Node[] = [];
    for (let n: Node | null = root.listNodes().find(node => node.getName() === bone)!; n; n = n.getParentNode()) chain.unshift(n);
    const animation = root.listAnimations().find(a => a.getName() === clip);
    if (!animation) throw new Error(`${model} : pas de geste ${clip}`);
    const tracks = new Map(animation.listChannels().map(c => [`${c.getTargetNode()!.getName()}.${c.getTargetPath()}`, c.getSampler()!]));
    const end = Math.max(...[...tracks.values()].map(s => s.getInput()!.getArray()!.at(-1)!));
    const at = (key: string, t: number, rest: number[]): number[] => {
      const sampler = tracks.get(key);
      if (!sampler) return rest;
      const times = sampler.getInput()!.getArray()!, out = sampler.getOutput()!;
      let i = 0;
      while (i < times.length - 2 && times[i + 1]! <= t) i++;
      const a = out.getElement(i, []);
      if (times.length < 2) return a;
      const b = out.getElement(i + 1, []);
      const f = Math.min(1, Math.max(0, (t - times[i]!) / (times[i + 1]! - times[i]!)));
      return rest.length === 4 ? Quaternion.Slerp(Quaternion.FromArray(a), Quaternion.FromArray(b), f).asArray() : a.map((v, k) => v + (b[k]! - v) * f);
    };
    const path: Tip[] = [];
    for (let t = 0; t <= end + 1e-6; t += 1 / 60) {
      const tip = new Vector3(0, reach, 0);
      for (const node of [...chain].reverse()) {
        const name = node.getName();
        tip.scaleInPlace(scales[name] ?? 1);
        tip.applyRotationQuaternionInPlace(Quaternion.FromArray(at(`${name}.rotation`, t, node.getRotation())));
        tip.addInPlace(Vector3.FromArray(at(`${name}.translation`, t, node.getTranslation())).scaleInPlace(stretch[name] ?? 1));
        if (name === 'hips') tip.y += lift;
      }
      const last = path.at(-1);
      path.push({ t, x: tip.x, y: tip.y, z: tip.z, speed: last ? Math.hypot(tip.x - last.x, tip.y - last.y, tip.z - last.z) * 60 : 0 });
    }
    return path;
  };
}
