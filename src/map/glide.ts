/**
 * Va d'une valeur à une autre en un temps donné, comme une main humaine : départ et arrivée sans à-coup.
 * On peut changer d'avis en route : il repart d'où il est, avec la vitesse qu'il a.
 */
export class Glide {
  value: number;
  speed = 0;
  goal: number;
  private from: number;
  private push = 0;
  private t = 0;
  private long = 0;

  constructor(value = 0) {
    this.value = this.goal = this.from = value;
  }

  go(goal: number, seconds: number): this {
    this.from = this.value;
    this.push = this.speed;
    this.goal = goal;
    this.t = 0;
    this.long = Math.max(1e-3, seconds);
    return this;
  }
  set(value: number): this {
    this.value = this.goal = this.from = value;
    this.speed = this.push = this.long = this.t = 0;
    return this;
  }

  step(dt: number): number {
    const { long } = this;
    if (this.t >= long) return this.value;
    this.t = Math.min(long, this.t + dt);
    const x = this.t / long, far = this.goal - this.from, v = this.push * long;
    const a = 10 * far - 6 * v, b = -15 * far + 8 * v, c = 6 * far - 3 * v;
    this.value = this.t >= long ? this.goal : this.from + x * (v + x * x * (a + x * (b + x * c)));
    this.speed = this.t >= long ? 0 : (v + x * x * (3 * a + x * (4 * b + x * 5 * c))) / long;
    return this.value;
  }
}
