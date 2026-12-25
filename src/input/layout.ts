/** Dit quelle lettre est écrite sur une touche, car le jeu lit sa place et non sa lettre. */
export interface Layout {
  letter(code: string): string;
  dispose(): void;
}

/** Les seules lettres du jeu qui changent de place entre les deux claviers. */
const MOVED: Record<string, { azerty: string; qwerty: string }> = {
  KeyQ: { azerty: 'A', qwerty: 'Q' },
  KeyW: { azerty: 'Z', qwerty: 'W' },
  KeyA: { azerty: 'Q', qwerty: 'A' },
  KeyZ: { azerty: 'W', qwerty: 'Z' },
};

type LayoutMap = ReadonlyMap<string, string>;
type Keyboard = { getLayoutMap?: () => Promise<LayoutMap> };

/** Le Québec et la Suisse romande n'ont pas d'AZERTY. */
const guess = (language: string) => (/^fr(-(FR|BE|MA|DZ|TN))?$/i.test(language) ? 'azerty' : 'qwerty');

export function createLayout(target: Window, changed: () => void): Layout {
  let family: 'azerty' | 'qwerty' = guess(navigator.language);
  const known = new Map<string, string>();
  const listening = new AbortController();
  const { signal } = listening;

  const letter = (code: string) => known.get(code) ?? MOVED[code]?.[family] ?? code.replace('Key', '');
  const learn = (code: string, key: string) => {
    if (signal.aborted || !/^\p{L}$/u.test(key) || letter(code) === key.toUpperCase()) return false;
    const moved = MOVED[code];
    // Une seule touche suffit à reconnaître le clavier entier.
    if (moved?.azerty === key.toUpperCase()) family = 'azerty';
    else if (moved?.qwerty === key.toUpperCase()) family = 'qwerty';
    known.set(code, key.toUpperCase());
    return true;
  };

  target.addEventListener(
    'keydown',
    ({ code, key, ctrlKey, metaKey, altKey }) => {
      if (code.startsWith('Key') && !ctrlKey && !metaKey && !altKey && learn(code, key)) changed();
    },
    { signal },
  );
  // Chrome et Edge connaissent le vrai clavier, sauf dans une page intégrée à une autre.
  const { keyboard } = navigator as Navigator & { keyboard?: Keyboard };
  keyboard?.getLayoutMap?.().then(
    map => {
      const news = [...map].filter(([code]) => code.startsWith('Key')).map(([code, key]) => learn(code, key));
      if (news.includes(true)) changed();
    },
    () => {},
  );

  return { letter, dispose: () => listening.abort() };
}
