import { expect, test } from 'vitest';
import { scenario } from '@flagstone-engine/testkit';
import { clientOf, PROJECT } from './drawing.ts';
import { letterWidth, type Named, nameTags, shorten } from './names.ts';
import { boardGame, seated } from './testing.ts';
import { rowHeight, Speeches } from './umpire.ts';

const SIZE = 13;
const LETTER = letterWidth(SIZE, 32, 1);
const row = (names: readonly string[], y = 8): Named[] => names.map((name, x) => ({ id: y * 100 + x, name, x, y, floor: 0 }));
const labels = (everyone: readonly Named[], letter = LETTER, pointed: number[] = []) => {
  const tags = nameTags(everyone, letter, new Set(pointed));
  return everyone.map((e) => tags.get(e.id)?.label);
};
const RANK = ['Christopher', 'Bartholomew', 'Player1', 'Player2', 'Player10', 'Alexandra', 'Alexandria', 'Alexander'];

test('the words on the map are as large as those on the page', () => {
  expect(PROJECT.config.mapText.names).toBeGreaterThanOrEqual(13);
  expect(PROJECT.config.mapText.floating).toBeGreaterThanOrEqual(13);
});

test('on a full rank in a small window every name is different and none covers the next', () => {
  const shown = labels(row(RANK));
  expect(new Set(shown).size).toBe(RANK.length);
  for (const label of shown) expect((label?.length ?? 0) * LETTER).toBeLessThanOrEqual(1);
  expect(shown.slice(0, 2)).toEqual(['Chri', 'Bart']);
});

test('neighbours with no space between their names are at two heights', () => {
  const everyone = row(RANK);
  const tags = nameTags(everyone, LETTER);
  expect(everyone.map((e) => tags.get(e.id)?.low)).toEqual([false, true, false, true, false, true, false, true]);
  expect(nameTags([{ id: 1, name: 'Bartholomew', x: 3, y: 1, floor: 0 }], LETTER).get(1)).toEqual({ label: 'Bartholomew', low: false });
});

test('a name uses the room that a shorter neighbour leaves, and a larger zoom gives more', () => {
  expect(labels(row(['Kit', 'Christopher']))).toEqual(['Kit', 'Chris']);
  expect(labels(row(['Christopher', 'Bartholomew']), letterWidth(SIZE, 32, 2))).toEqual(['Christop', 'Bartholo']);
});

test('names with room, in other rows or on other floors stay whole', () => {
  const far = [{ id: 1, name: 'Christopher', x: 0, y: 1, floor: 0 }, { id: 2, name: 'Bartholomew', x: 3, y: 1, floor: 0 }];
  expect(labels(far)).toEqual(['Christopher', 'Bartholomew']);
  expect(labels([...row(['Christopher'], 1), ...row(['Bartholomew'], 2)])).toEqual(['Christopher', 'Bartholomew']);
  expect(labels([{ id: 1, name: 'Christopher', x: 0, y: 1, floor: 0 }, { id: 2, name: 'Bartholomew', x: 1, y: 1, floor: 1 }])).toEqual(['Christopher', 'Bartholomew']);
});

test('who is pointed at has the whole name, and only the names it would cover are left out', () => {
  const shown = labels(row(RANK), LETTER, [801]);
  expect(shown.slice(0, 3)).toEqual(['', 'Bartholomew', '']);
  expect(shown.slice(3).every((l) => l !== '')).toBe(true);
});

test('a name of several words is cut between them', () => {
  expect(shorten('Hob Quillon', 8, [])).toBe('Hob');
  expect(shorten('The Well Dispute', 8, [])).toBe('The Well');
  expect(shorten('Ann', 4, ['Anna'])).toBe('Ann');
});

test('floating words of the size in the config stay apart at either zoom', () => {
  for (const zoom of [1, 2]) {
    const high = rowHeight(PROJECT.config.mapText.floating, 32, zoom);
    const over = new Speeches(4000);
    over.add('Carried.', 0, high);
    expect(over.add('Check.', 0, high)).toBeGreaterThanOrEqual(high);
  }
});

scenario('the browser cuts the names of neighbours on the board, and a free one is whole', async (t) => {
  const world = await boardGame(t);
  const { christopher, bartholomew, maximilian } = await seated(world, { christopher: 'a1', bartholomew: 'b1', maximilian: 'e7' });
  await world.advance({ ticks: 2 });
  const client = clientOf(christopher);
  client.frame(0);
  expect([christopher, bartholomew, maximilian].map((bot) => client.decorate(bot.self().id)[0]?.label)).toEqual(['chri', 'bart', 'maximilian']);
});
