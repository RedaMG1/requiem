import type { Game } from '../game';
import { HEROES } from '../data/heroes';
import type { MenuView } from './menu';

export function ActionMenu({ menu, game }: { menu: MenuView; game: Game }) {
  const current = menu.items[menu.index];
  return (
    <nav className="menu" aria-label="Actions">
      <h2>{menu.question ?? HEROES[menu.hero].name}</h2>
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
