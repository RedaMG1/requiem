/**
 * À lancer dans la page, une fois : `await page.evaluate(playAlone)`. Ensuite, `window.playAlone('sister')` à chaque image joue le prologue
 * comme quelqu'un qui sait où aller : il marche vers l'endroit attendu, agit quand on le lui propose, et répond aux questions.
 * Partagé par les photos, la mesure et les tests. `touches` : des touches tenues en plus.
 */
export function playAlone() {
  const held = new Set(), key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  /** S'il bute contre un meuble, il le contourne. */
  let stuck = 0, turn = 0, last = { x: 0, z: 0 };
  window.playAlone = (night = 'sister', extra = new Set()) => {
    const { stage, view } = window.prologue, want = new Set(extra), prompt = document.querySelector('.prompt:not([hidden]) span')?.textContent ?? '';
    const buttons = document.querySelectorAll('.choices.list:not([hidden]) button'), run = document.querySelector('.choices.sides:not([hidden])') ? stage.cast[night].root.position : null;
    if (buttons.length && ![...buttons].some(b => b.classList.contains('picked'))) buttons[2].click();
    // La question de la nuit se répond en courant vers l'une ou l'autre.
    const awaited = run ?? stage.awaited;
    if (prompt && !/Parer|Esquiver|Sauter/.test(prompt)) stage.nudge();
    else if (awaited && stage.stroll.free && !extra.size) {
      const { x, z } = stage.cast.brother.root.position;
      stuck = Math.hypot(x - last.x, z - last.z) < 0.004 ? stuck + 1 : Math.max(0, stuck - 1);
      last = { x, z };
      if (stuck > 25) { stuck = 0; turn = turn > 0 ? -1.2 : 1.2; }
      turn *= 0.985;
      view.look(Math.atan2(awaited.x - x, awaited.z - z) - Math.PI + turn, 0.1);
      want.add('KeyW');
    }
    for (const k of want) if (!held.has(k)) { held.add(k); key('keydown', k); }
    for (const k of held) if (!want.has(k)) { held.delete(k); key('keyup', k); }
  };
}
