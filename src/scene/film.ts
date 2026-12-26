import type { Material } from '@babylonjs/core/Materials/material';
import type { MaterialDefines } from '@babylonjs/core/Materials/materialDefines';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { RegisterClass } from '@babylonjs/core/Misc/typeStore';
import type { Scene } from '@babylonjs/core/scene';

/**
 * Le rendu « film d'animation » demandé par Reda le 26/12/2026 : une flamme chaude qui baigne la scène, des ombres qu'on lit,
 * des peaux et des étoffes douces, une pierre peinte plutôt que photographiée.
 * Tout est ici, en trois couches qu'une matière prend ou non : `soft` (peau, tissu, cheveux), `painted` (pierre, bois, ardoise) et l'`Air` du lieu.
 */

/** L'air d'un lieu : la lueur de ses fenêtres et celle de la lanterne la plus proche. Une seule par scène, toutes les matières la lisent. */
export interface Air {
  /** La lueur des fenêtres, vue du ciel (voir `map/glow.ts`), ou rien. */
  sheet: BaseTexture | null;
  /** Le coin de cette image dans la scène, et combien de mètres elle couvre. */
  x: number;
  z: number;
  metres: number;
  /** Force des fenêtres, puis de la lanterne. */
  panes: number;
  flame: number;
  readonly lamp: Vector3;
  /** Les pieds de celui qui porte la lanterne : son corps lui fait de l'ombre. `y` très bas : personne. */
  readonly feet: Vector3;
}
export const createAir = (sheet: BaseTexture | null = null, metres = 1): Air => ({ sheet, x: 0, z: 0, metres, panes: 1, flame: 0, lamp: new Vector3(0, -50, 0), feet: new Vector3(0, -99, 0) });

/** La hauteur la plus grande et la force la plus vive que l'image des fenêtres sait dire. */
export const SHEET_TALL = 16;
export const SHEET_BRIGHT = 4;

/** Le plus vif qu'un reflet d'étoffe ou de peau puisse être, avant la mise au point de l'image. L'acier et l'or n'ont pas de limite. */
const CEILING = 0.05;
const NAME = 'Film';

class FilmPlugin extends MaterialPluginBase {
  soft = false;
  painted = false;
  air: Air | null = null;
  constructor(material: Material) {
    super(material, NAME, 210, { FILM_SOFT: false, FILM_PAINTED: false, FILM_AIR: false, FILM_SHEET: false });
    this._enable(true);
  }
  override getClassName(): string { return 'FilmPlugin'; }
  override prepareDefines(defines: MaterialDefines): void {
    defines.FILM_SOFT = this.soft; defines.FILM_PAINTED = this.painted; defines.FILM_AIR = Boolean(this.air); defines.FILM_SHEET = Boolean(this.air?.sheet);
  }
  /** Copier une matière copie ses couches ; l'air, lui, se redonne à la main. */
  override serialize() { return { ...super.serialize(), soft: this.soft, painted: this.painted }; }
  override parse(source: { soft?: boolean; painted?: boolean }): void { this.soft = Boolean(source.soft); this.painted = Boolean(source.painted); }
  override getSamplers(samplers: string[]): void { samplers.push('filmSheet'); }
  override getActiveTextures(list: BaseTexture[]): void { if (this.air?.sheet) list.push(this.air.sheet); }
  override getUniforms() { return { ubo: ['filmPlace', 'filmLamp', 'filmFeet'].map(name => ({ name, size: 4, type: 'vec4' })) }; }
  override bindForSubMesh(buffer: UniformBuffer): void {
    if (!this.air) return;
    const { sheet, x, z, metres, panes, flame, lamp, feet } = this.air;
    buffer.updateFloat4('filmPlace', x, z, 1 / metres, panes);
    buffer.updateFloat4('filmLamp', lamp.x, lamp.y, lamp.z, flame);
    buffer.updateFloat4('filmFeet', feet.x, feet.y, feet.z, 1);
    if (sheet) buffer.setTexture('filmSheet', sheet);
  }
  override getCustomCode(kind: string): Record<string, string> | null {
    return kind !== 'fragment' ? null : FRAGMENT;
  }
}
// Copier une matière recopie ses réglages : Babylon doit savoir retrouver celui-ci par son nom.
RegisterClass('BABYLON.FilmPlugin', FilmPlugin);

const FRAGMENT: Record<string, string> = {
  CUSTOM_FRAGMENT_DEFINITIONS: `
    #ifdef FILM_SHEET
    uniform sampler2D filmSheet;
    #endif
    #ifdef FILM_PAINTED
    /* Le corps du porteur, une colonne aux bords flous : combien de sa flamme arrive jusqu'ici. */
    float filmShade(vec3 p, vec3 lamp, vec3 feet) {
      vec2 way = lamp.xz - p.xz, body = feet.xz - p.xz;
      float t = clamp(dot(body, way) / max(dot(way, way), 0.001), 0.0, 1.0);
      float gap = length(body - way * t), high = mix(p.y, lamp.y, t) - feet.y;
      return 1.0 - 0.9 * (1.0 - smoothstep(1.6, 1.95, high)) * step(-0.5, high) * (1.0 - smoothstep(0.13, 0.27 + 0.25 * (1.0 - t), gap));
    }
    #endif`,
  CUSTOM_FRAGMENT_MAIN_BEGIN: `
    #ifdef FILM_PAINTED
    /* Le grain s'efface avec la distance, comme sur un fond peint : l'œil va aux personnages. */
    float filmBlur = 0.4 + 1.8 * smoothstep(5.0, 26.0, distance(vPositionW, vEyePosition.xyz));
    #ifdef FILM_AIR
    float filmLit = filmShade(vPositionW, filmLamp.xyz, filmFeet.xyz);
    #endif
    #endif`,
  // La pierre garde ses assises, mais perd la moitié de son contraste : chaque bloc se rapproche de la couleur du mur.
  '!vec4 albedoTexture=(\\w+)\\(albedoSampler,vAlbedoUV\\+uvOffset\\);': `
    #ifdef FILM_PAINTED
    vec4 albedoTexture=texture2D(albedoSampler,vAlbedoUV+uvOffset,filmBlur);
    albedoTexture.rgb=mix(albedoTexture.rgb,textureLod(albedoSampler,vAlbedoUV+uvOffset,5.0).rgb,0.55);
    #else
    vec4 albedoTexture=$1(albedoSampler,vAlbedoUV+uvOffset);
    #endif`,
  // La lumière contourne la joue et le pli, et rougit en passant dans l'ombre.
  '!info\\.diffuse=computeDiffuseLighting\\(preInfo,diffuse(\\d)\\.rgb\\);': `
    info.diffuse=computeDiffuseLighting(preInfo,diffuse$1.rgb);
    #ifdef FILM_SOFT
    info.diffuse+=diffuse$1.rgb*preInfo.attenuation*0.3183*vec3(1.0,0.62,0.42)*max(0.0,(preInfo.NdotLUnclamped+0.45)*0.55-preInfo.NdotL);
    #endif
    #if defined(FILM_PAINTED) && defined(FILM_AIR)
    if (distance(light$1.vLightData.xyz, filmLamp.xyz) < 0.05) info.diffuse *= filmLit;
    #endif`,
  CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
    #if defined(FILM_PAINTED) && defined(SPECULARTERM)
    /* Une flaque brille, sans jamais devenir une tache blanche. */
    finalSpecularScaled *= 0.35 / (0.35 + max(finalSpecularScaled.r, max(finalSpecularScaled.g, finalSpecularScaled.b)));
    #endif
    #ifdef FILM_SOFT
    {
      #if defined(SPECULARTERM) && defined(METALLICWORKFLOW)
      /* Une lanterne tenue contre soi éclaire mille fois plus qu'une lune : sans plafond, le moindre reflet rasant devient blanc. */
      float glare = max(finalSpecularScaled.r, max(finalSpecularScaled.g, finalSpecularScaled.b));
      finalSpecularScaled *= mix(${CEILING} / (${CEILING} + glare), 1.0, reflectivityOut.metallic);
      #endif
      float edge = 1.0 - clamp(dot(normalW, viewDirectionW), 0.0, 1.0), up = 0.5 + 0.5 * normalW.y;
      /* De quoi lire un dos dans le noir, un liseré de lune sur les épaules, et le duvet du tissu. */
      finalEmissive += surfaceAlbedo.rgb * (vec3(0.21, 0.25, 0.36) * (1.0 - edge * 0.6) * (0.6 + 0.4 * up) * aoOut.ambientOcclusionColor
        + vec3(1.5, 2.04, 3.0) * edge * edge * edge * up);
      finalDiffuse += surfaceAlbedo.rgb * diffuseBase * 0.6 * edge * edge;
    }
    #endif
    #ifdef FILM_AIR
    {
      vec3 warm = vec3(0.0);
      #ifdef FILM_SHEET
      vec4 pane = texture2D(filmSheet, (vPositionW.xz - filmPlace.xy) * filmPlace.z);
      float rise = pane.a * ${SHEET_TALL}.0 - vPositionW.y;
      vec3 way = vec3(pane.g * 2.0 - 1.0, clamp(rise * 0.4, -1.0, 1.0), pane.b * 2.0 - 1.0);
      float facing = 0.5 + 0.5 * dot(normalW, way / max(length(way), 0.4));
      warm += vec3(1.0, 0.5, 0.19) * (filmPlace.w * ${SHEET_BRIGHT}.0 * pane.r * pane.r * facing * facing / (1.0 + rise * rise * 0.12));
      #endif
      vec3 gap = filmLamp.xyz - vPositionW;
      float far = dot(gap, gap), near = 0.5 + 0.5 * dot(normalW, gap * inversesqrt(max(far, 0.01)));
      /* Tout contre la lampe, elle ne brûle pas : c'est une lueur, pas un projecteur. */
      vec3 flame = vec3(1.0, 0.56, 0.26) * (filmLamp.w * near * near * far / (far + 1.5) / (1.0 + far * 0.14) * max(0.0, 1.0 - far / 200.0));
      #ifdef FILM_PAINTED
      flame *= filmLit;
      vec2 step2 = vPositionW.xz - filmFeet.xz;
      float press = 1.0 - 0.55 * exp(-dot(step2, step2) * 9.0) * (1.0 - smoothstep(0.0, 0.5, abs(vPositionW.y - filmFeet.y)));
      finalDiffuse *= press;
      #ifdef REFLECTION
      finalIrradiance *= press;
      #endif
      #endif
      #ifdef FILM_SOFT
      flame /= 1.0 + 0.6 * flame.r;
      #endif
      finalEmissive += surfaceAlbedo.rgb * (warm + flame) * aoOut.ambientOcclusionColor;
    }
    #endif`,
};

const film = (material: Material): FilmPlugin => (material.pluginManager?.getPlugin(NAME) as FilmPlugin | null | undefined) ?? new FilmPlugin(material);
const change = (material: Material, set: Partial<Pick<FilmPlugin, 'soft' | 'painted' | 'air'>>) => { const plugin = film(material); Object.assign(plugin, set); plugin.markAllDefinesAsDirty(); };

/** Peau, tissu ou cheveux : la lumière y est douce, et leurs reflets ne brûlent jamais. */
export const soften = (material: Material): void => change(material, { soft: true });
/** Pierre, bois, ardoise, terre : un relief calme, des couleurs posées comme au pinceau. */
export const paint = (material: Material): void => change(material, { painted: true });
/** Les matières de la scène qui lisent déjà cet air. */
export const breathing = (scene: Scene, air: Air): Material[] => scene.materials.filter(m => (m.pluginManager?.getPlugin(NAME) as FilmPlugin | null | undefined)?.air === air);
/** Fait lire l'air du lieu à ces matières. */
export function breathe(materials: Iterable<Material | null>, air: Air): void {
  for (const material of new Set(materials)) if (material?.getClassName() === 'PBRMaterial') change(material, { air });
}

/** L'image finale : une courbe douce, des couleurs franches, des ombres bleues et jamais bouchées. */
export const GRADE = { contrast: 1.04, saturation: 12, shadowsHue: 28, shadowsDensity: 20, vignette: 1.5, bloomThreshold: 0.62, bloomWeight: 0.4 } as const;
