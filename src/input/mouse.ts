/** Un menu : tout ce qui porte `data-menu`, tant qu'il est à l'écran. La même règle cache le curseur dans `src/ui/style.css`. */
export const MENU = '[data-menu]:not([hidden], .clear)';

/**
 * Hors des menus, le curseur est caché : la souris ne doit donc plus rien toucher en passant. Le doigt et les touches ne changent pas.
 * La scène, elle, garde ses clics : ils reprennent la souris pour regarder autour de soi, ou agissent.
 */
export function quietMouse(target: Window): void {
  const hush = (event: Event) => {
    if ((event as PointerEvent).pointerType !== 'mouse' || event.target instanceof HTMLCanvasElement) return;
    if (!target.document.querySelector(MENU)) event.stopImmediatePropagation();
  };
  // `pointerout` aussi : c'est de lui que React déduit qu'on entre sur un bouton.
  for (const type of ['pointerdown', 'pointerover', 'pointerout', 'pointerenter', 'click']) target.addEventListener(type, hush, { capture: true });
}
