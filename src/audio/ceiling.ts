/** Sous ce niveau, rien ne change. Au-dessus, les pointes s'arrondissent au lieu d'être coupées net. */
const KNEE = 0.8;
/** Jusqu'où une pointe peut monter avant d'arriver ici : 2, c'est 6 dB de trop. */
const REACH = 2;

/** Ce que devient un niveau : jamais plus de 1, sans cassure. */
export function rounded(level: number): number {
  const size = Math.abs(level);
  return size <= KNEE ? level : Math.sign(level) * (KNEE + (1 - KNEE) * Math.tanh((size - KNEE) / (1 - KNEE)));
}

/** La sortie du jeu. Plusieurs lames au même instant dépassent ce que les haut-parleurs acceptent : sans ce plafond, elles grésillent. */
export function toSpeakers(ctx: AudioContext, from: AudioNode): void {
  const lower = ctx.createGain(), shape = ctx.createWaveShaper(), curve = new Float32Array(4097);
  // Le navigateur ne lit la courbe qu'entre -1 et 1 : on baisse avant, et la courbe compense.
  lower.gain.value = 1 / REACH;
  for (let i = 0; i < curve.length; i++) curve[i] = rounded(((i / (curve.length - 1)) * 2 - 1) * REACH);
  shape.curve = curve;
  from.connect(lower).connect(shape).connect(ctx.destination);
}
