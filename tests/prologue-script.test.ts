import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createFlow, Interrupted } from '../src/prologue/flow';
import { CHOICE, DAWN, DAY, EVENING, MEAL, MEAL_ORDER, NIGHT, question, readingMs, SPEAKERS, verdict, type Line, type MealAnswer } from '../src/prologue/script';

describe('les réponses du joueur', () => {
  it('le Veilleur cite mot pour mot la réponse du repas', () => {
    expect(question('both')[1]!.text).toBe('Tout à l’heure, tu as répondu « les deux ».');
    expect(question('mother')[1]!.text).toContain('« maman »');
    for (const answer of MEAL_ORDER) expect(MEAL[answer].label.toLowerCase()).toBe(`${MEAL[answer].quoted}.`);
  });

  it.each<[MealAnswer, 'mother' | 'sister', string]>([
    ['both', 'mother', 'Tu vois. Tu avais une réponse.'],
    ['both', 'sister', 'Tu vois. Tu avais une réponse.'],
    ['unsure', 'mother', 'Tu vois. Tu avais une réponse.'],
    ['unsure', 'sister', 'Tu vois. Tu avais une réponse.'],
    ['mother', 'mother', 'Tu ne mentais pas.'],
    ['sister', 'sister', 'Tu ne mentais pas.'],
    ['mother', 'sister', 'Tu mentais.'],
    ['sister', 'mother', 'Tu mentais.'],
  ])('à table %s, la nuit %s : « %s »', (meal, night, text) => {
    expect(verdict(meal, night)).toEqual({ who: 'watcher', text });
  });

  const everyLine: Line[] = [...[DAY, EVENING, NIGHT, CHOICE, DAWN].flatMap(scene => Object.values(scene).flat() as Line[]), ...MEAL_ORDER.flatMap(a => [...MEAL[a].reply])];

  it('les répliques écrites par Reda sont toutes dans le jeu, mot pour mot, dites par la même personne', () => {
    const plain = (text: string) => text.replaceAll('’', "'"), page = readFileSync('docs/PROLOGUE.md', 'utf8');
    const text = page.slice(page.indexOf('## Les répliques de Reda'), page.indexOf('## Les répliques provisoires'));
    const written = [...text.matchAll(/(LA PETITE|LE FRÈRE|LA MÈRE) : ([^|\n]+)/g)].map(([, who, words]) => `${who} : ${plain(words!).trim()}`);
    const played = everyLine.map(({ who, text }) => `${SPEAKERS[who].toUpperCase()} : ${plain(text)}`);
    expect(written.length).toBeGreaterThan(15);
    for (const line of written) expect(played).toContain(line);
  });

  it('aucune réplique vide, et une apostrophe toujours courbe', () => {
    for (const { text } of everyLine) {
      expect(text.trim()).not.toBe('');
      expect(text).not.toContain("'");
    }
  });

  it('laisse le temps de lire, sans traîner', () => {
    expect(readingMs('Toujours.')).toBe(1500);
    expect(readingMs(EVENING.question[0].text)).toBeGreaterThan(3000);
    expect(readingMs(EVENING.question[0].text)).toBeLessThan(5000);
  });
});

describe('le fil d’une scène', () => {
  const settle = () => new Promise<void>(done => setTimeout(done));

  it('avance au temps du jeu, dans l’ordre', async () => {
    const flow = createFlow();
    const seen: string[] = [];
    void (async () => {
      await flow.wait(100);
      seen.push('cent');
      await flow.over(200, k => seen.push(k.toFixed(1)));
      seen.push('fini');
    })();
    flow.tick(99);
    await settle();
    expect(seen).toEqual([]);
    flow.tick(1);
    await settle();
    flow.tick(100);
    flow.tick(100);
    await settle();
    expect(seen).toEqual(['cent', '0.0', '0.5', '1.0', 'fini']);
  });

  it('s’interrompt partout à la fois, et peut servir de nouveau', async () => {
    const flow = createFlow();
    const caught: unknown[] = [];
    void flow.over(1000, () => {});
    const scene = flow.until(() => false).catch((error: unknown) => caught.push(error));
    flow.stop();
    await scene;
    expect(caught[0]).toBeInstanceOf(Interrupted);
    const again = flow.wait(10);
    flow.tick(10);
    await expect(again).resolves.toBeUndefined();
  });

  it('ce qui est ajouté pendant une image attend la suivante', async () => {
    const flow = createFlow();
    let steps = 0;
    void flow.over(10, k => {
      if (k === 1) void flow.over(10, () => steps++);
    });
    flow.tick(10);
    expect(steps).toBe(1);
    flow.tick(10);
    expect(steps).toBe(2);
  });
});
