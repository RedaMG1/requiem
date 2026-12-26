import { Vector3 } from '@babylonjs/core/Maths/math.vector';

/** Pesanteur dans ce monde, où le frère mesure 2,6 m : à sa taille, une chute dure ce qu'elle doit durer. */
const GRAVITY = 14.5;
/** Pas de calcul, en secondes : le même balancement à 30 et à 144 images par seconde. */
const STEP = 1 / 240;
/** D'une image à l'autre, la main ne peut pas être allée plus loin : on l'a déplacé, l'objet ne vole pas derrière. */
const JUMP = 0.9;

/**
 * Un poids pendu à une main : il traîne au départ, file devant à l'arrêt, s'écarte dans les virages, puis se calme.
 * `long` : de la main au centre du poids. `drag` : part de son élan perdue par seconde. `widest` : l'angle le plus grand, en radians.
 */
export class Pendulum {
  /** De la main vers le poids, de longueur un. */
  readonly way = new Vector3(0, -1, 0);
  private readonly bob = new Vector3();
  private readonly speed = new Vector3();
  private readonly held = new Vector3();
  private readonly pivot = new Vector3();
  private left = 0;
  private fresh = true;

  constructor(private readonly long: number, private readonly drag: number, private readonly widest: number) {}

  /** Il pend, immobile. */
  rest(): void {
    this.fresh = true;
  }

  update(dt: number, hand: Vector3): Vector3 {
    const { way, bob, speed, held, pivot, long } = this;
    if (this.fresh || Vector3.DistanceSquared(hand, held) > JUMP * JUMP) {
      this.fresh = false;
      this.left = 0;
      held.copyFrom(hand);
      way.set(0, -1, 0);
      speed.setAll(0);
      bob.copyFrom(hand).y -= long;
      return way;
    }
    const total = this.left + dt, count = Math.floor(total / STEP), keep = Math.exp(-this.drag * STEP), sine = Math.sin(this.widest), low = -Math.cos(this.widest);
    for (let i = 1; i <= count; i++) {
      // La main avance d'un pas à l'autre : le poids la sent bouger sans à-coup.
      Vector3.LerpToRef(held, hand, Math.min(1, (i * STEP - this.left) / dt), pivot);
      speed.y -= GRAVITY * STEP;
      speed.scaleInPlace(keep);
      way.copyFrom(speed).scaleInPlace(STEP).addInPlace(bob).subtractInPlace(pivot).normalize();
      if (way.y > low) { const k = sine / (Math.hypot(way.x, way.z) || 1); way.set(way.x * k, low, way.z * k); }
      // Le fil ne s'allonge pas : ce que la contrainte déplace devient sa vitesse.
      pivot.addInPlaceFromFloats(way.x * long, way.y * long, way.z * long);
      speed.copyFrom(pivot).subtractInPlace(bob).scaleInPlace(1 / STEP);
      bob.copyFrom(pivot);
    }
    this.left = total - count * STEP;
    held.copyFrom(hand);
    return bob.subtractToRef(hand, way), way.normalize();
  }
}
