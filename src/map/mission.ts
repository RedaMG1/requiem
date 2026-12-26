import { currentStep, MISSION, type Progress } from '../data/mission';

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Le rappel de mission : un panneau dans un coin, qu'on ouvre et qu'on ferme sans arrêter le jeu. Ce n'est pas un menu : pas de curseur.
 * `where` : le nom de chaque flamme, dans l'ordre de `Progress.flames`. Les textes sont dans `data/mission.ts`.
 */
export function createMission(panel: HTMLElement, button: HTMLElement, where: readonly string[]) {
  const [goal, text, list] = ['h2', 'p', 'ul'].map(name => panel.querySelector<HTMLElement>(name)!) as [HTMLElement, HTMLElement, HTMLElement];
  const panes = where.map(name => {
    const line = document.createElement('li'), state = document.createElement('span');
    state.className = 'sr';
    line.append(capital(name), state);
    list.append(line);
    return { line, state };
  });
  goal.textContent = MISSION.goal;
  let shown = -1, lit = -1;
  const show = (open: boolean) => {
    panel.hidden = !open;
    button.classList.toggle('lit', open);
    button.setAttribute('aria-pressed', String(open));
  };

  return {
    get open() { return !panel.hidden; },
    toggle() { show(panel.hidden !== false); },
    close() { show(false); },
    /** À appeler à chaque image : ne touche à la page que si quelque chose a changé. */
    follow(progress: Progress) {
      let now = 0;
      for (let i = 0; i < progress.flames.length; i++) if (progress.flames[i]) now |= 1 << i;
      const rank = currentStep(progress);
      if (rank === shown && now === lit) return;
      shown = rank; lit = now;
      const step = MISSION.steps[rank]!;
      text.textContent = step.text;
      list.hidden = !step.flames;
      panes.forEach(({ line, state }, i) => {
        const on = progress.flames[i] === true;
        line.classList.toggle('on', on);
        state.textContent = on ? ', allumée' : ', éteinte';
      });
    },
  };
}
