/** Le passage de la carte au combat : l'image se fend sous la lame, et le combat est déjà dessous. */

const LINE_MS = 150;
const HOLD_MS = 70;
const PART_MS = 640;
/** La coupe monte de gauche à droite. En part de la hauteur, à gauche puis à droite. */
const LEFT = 66, RIGHT = 34;

export interface Cut {
  /** `swap` est appelé pendant que l'image figée cache tout. */
  play(source: HTMLCanvasElement, color: string, swap: () => void): Promise<void>;
  /** Voile plein écran : 1 le ferme, 0 l'ouvre. */
  shade(to: 0 | 1, ms: number, color?: string): Promise<void>;
}

const nextFrame = () => new Promise(done => requestAnimationFrame(done));

export function createCut(place: HTMLElement, reduced: () => boolean): Cut {
  const half = (clip: string) => {
    const canvas = document.createElement('canvas');
    canvas.className = 'half';
    canvas.style.clipPath = clip;
    canvas.hidden = true;
    place.append(canvas);
    return canvas;
  };
  const top = half(`polygon(0 0, 100% 0, 100% ${RIGHT}%, 0 ${LEFT}%)`);
  const bottom = half(`polygon(0 ${LEFT}%, 100% ${RIGHT}%, 100% 100%, 0 100%)`);
  const line = document.createElement('i');
  line.className = 'blade';
  line.hidden = true;
  const veil = document.createElement('div');
  veil.className = 'shade';
  place.append(line, veil);

  return {
    async play(source, color, swap) {
      // Une copie de l'image, à taille réduite : elle ne reste que le temps d'un éclair.
      const width = Math.min(1280, source.width), height = Math.round((width * source.height) / source.width);
      for (const canvas of [top, bottom]) {
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d')!.drawImage(source, 0, 0, width, height);
        canvas.hidden = false;
      }
      const slope = Math.atan2(((LEFT - RIGHT) / 100) * innerHeight, innerWidth), long = Math.hypot(innerWidth, innerHeight) * 1.1;
      line.style.cssText = `width:${long}px;color:${color}`;
      line.hidden = false;
      const at = `translate(-50%, -50%) rotate(${-slope}rad)`;
      await line.animate([{ transform: `${at} scale(0, 1)` }, { transform: `${at} scale(1, 1)` }], { duration: LINE_MS, easing: 'cubic-bezier(.2, .8, .3, 1)', fill: 'forwards' }).finished;
      // Le combat se met en place ici, caché. S'il prend un instant de trop, on ne voit qu'une image arrêtée.
      swap();
      await nextFrame();
      await nextFrame();
      const timing = { duration: PART_MS, delay: HOLD_MS, easing: 'cubic-bezier(.55, 0, .85, .35)', fill: 'both' } as const;
      const away = (x: number, y: number) => (reduced() ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.75 }, { transform: `translate(${x}%, ${y}%)`, opacity: 0.6 }]);
      line.animate([{ opacity: 1, transform: `${at} scale(1, 1)` }, { opacity: 0, transform: `${at} scale(1, 4)` }], { duration: 260, delay: HOLD_MS, fill: 'both' });
      const parts = [top.animate(away(7, -72), timing), bottom.animate(away(-7, 72), timing)];
      await Promise.all(parts.map(part => part.finished)).catch(() => {});
      for (const element of [top, bottom, line]) {
        element.hidden = true;
        for (const animation of element.getAnimations()) {
          // L'annuler rejette sa promesse : personne ne l'attend plus.
          animation.finished.catch(() => {});
          animation.cancel();
        }
      }
    },
    async shade(to, ms, color) {
      if (color) veil.style.background = color;
      const from = Number(getComputedStyle(veil).opacity);
      veil.style.opacity = String(to);
      await veil.animate([{ opacity: from }, { opacity: to }], { duration: ms, easing: 'ease-in-out' }).finished;
    },
  };
}
