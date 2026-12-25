import type { Game } from '../game';
import { heroName, type Lead } from '../data/heroes';
import { SHORTCUTS, type Device } from '../input/input';
import type { MenuView } from './menu';

export function ActionMenu({ menu, game, device, lead }: { menu: MenuView; game: Game; device: Device; lead: Lead }) {
  const current = menu.items[menu.index];
  return (
    <nav className="menu" aria-label="Actions">
      <h2>{menu.question ?? heroName(menu.hero, lead)}</h2>
      <ul>
        {menu.items.map((item, i) => (
          <li key={item.label}>
            <button
              type="button"
              tabIndex={-1}
              data-selected={i === menu.index || undefined}
              aria-disabled={item.reason !== null}
              onPointerEnter={() => game.hover(i)}
              onClick={() => game.choose(i)}
            >
              <kbd>{device === 'gamepad' ? SHORTCUTS[item.shortcut].pad : game.letter(SHORTCUTS[item.shortcut].code)}</kbd>
              <span>{item.label}</span>
              <small>{item.cost}</small>
            </button>
          </li>
        ))}
      </ul>
      <p data-blocked={current?.reason ? true : undefined}>{current?.reason ?? current?.detail}</p>
    </nav>
  );
}
