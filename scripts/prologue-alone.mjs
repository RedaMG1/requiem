/**
 * À lancer dans la page, une fois : `await page.evaluate(playAlone)`. Ensuite, `window.playAlone('sister')` à chaque image joue le prologue
 * comme quelqu'un qui sait où aller : il marche vers l'endroit attendu, agit quand on le lui propose, et répond aux questions.
 * Partagé par les photos, la mesure et les tests. `touches` : des touches tenues en plus.
 */
export function playAlone() {
  const held = new Set(), key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  /** De la pièce à chez le voisin, une suite de lieux : on passe de l'un à l'autre par une porte. */
  const doors = [[2.75, -3.9, 0, -1], [2.6, -20.5, 0, -1], [-0.95, -29.55, -1, 0], [-3.15, -29.6, -1, 0]];
  const place = ({ x, z }) => (x > 90 ? -1 : z > -3.9 ? 0 : z > -20.5 ? 1 : x > -0.95 || z < -35.4 || z > -25.2 ? 2 : x > -3.15 ? 3 : 4);
  const toward = (from, to) => {
    const a = place(from), b = place(to);
    if (a < 0 || a === b) return to;
    const on = b > a ? 1 : -1, [x, z, dx, dz] = doors[on > 0 ? a : a - 1], side = Math.abs(dx ? from.z - z : from.x - x);
    // D'abord en face de la porte, puis au travers.
    return side > 0.35 ? { x: x - dx * on * 0.9, z: z - dz * on * 0.9 } : { x: x + dx * on, z: z + dz * on };
  };
  /** S'il bute contre un meuble, il le contourne. */
  let stuck = 0, turn = 0, last = { x: 0, z: 0 }, answered = false;
  window.playAlone = (saved = 'sister', extra = new Set()) => {
    const { stage, view } = window.prologue, want = new Set(extra), sign = document.querySelector('.prompt:not([hidden])'), prompt = sign?.querySelector('span')?.textContent ?? '';
    const buttons = document.querySelectorAll('.choices.list:not([hidden]) button'), run = document.querySelector('.choices.sides:not([hidden])') ? stage.cast[saved].root.position : null;
    if (buttons.length && ![...buttons].some(b => b.classList.contains('picked'))) buttons[2].click();
    // Un coup arrive : il pare, ou il esquive, comme on le lui demande.
    const { ring } = stage.duel, key1 = { parry: 'KeyF', dodge: 'KeyD', jump: 'Space' }[ring?.tone];
    if (ring?.open && key1 && !answered) { key('keydown', key1); key('keyup', key1); }
    answered = Boolean(ring?.open);
    // Le choix se fait en allant vers l'une ou l'autre.
    const awaited = run ?? stage.awaited;
    if (sign?.classList.contains('hold')) want.add('KeyF');
    else if (prompt && !/Parer|Esquiver|Sauter/.test(prompt)) stage.nudge();
    else if (awaited && stage.stroll.free && !extra.size) {
      const { x, z } = stage.cast.brother.root.position;
      stuck = Math.hypot(x - last.x, z - last.z) < 0.004 ? stuck + 1 : Math.max(0, stuck - 1);
      last = { x, z };
      if (stuck > 25) { stuck = 0; turn = turn > 0 ? -1.2 : 1.2; }
      turn *= 0.985;
      const next = toward({ x, z }, awaited);
      view.look(Math.atan2(next.x - x, next.z - z) - Math.PI + turn, 0.1);
      want.add('KeyW');
    }
    for (const k of want) if (!held.has(k)) { held.add(k); key('keydown', k); }
    for (const k of held) if (!want.has(k)) { held.delete(k); key('keyup', k); }
  };
}
