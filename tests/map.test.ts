import { fileURLToPath } from 'node:url';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { boardLayout, isDark, squareToLocal } from '../modules/board/layout.ts';

const game = fileURLToPath(new URL('..', import.meta.url));

/** Tiles of the green tileset, as global IDs on the map (index + 1). */
const LIGHT = 5;
const DARK = 6;
const ROPE = 7;
const GATE = 8;

scenario('R1: the Well Dispute is laid out as design.md says', async (t) => {
  const world = await t.startGame(game);
  const green = world.instance('rank-and-file:midsummer_cross');
  if (green === undefined) throw new Error('the green is not running');
  const tile = (x: number, y: number) => green.tileAt(x, y, 0, 'ground');

  // The anchor is (20,16), so a1 is (21,24) and h8 is (28,17).
  const anchor = green.map.entities.find((e) => e.type === 'board_anchor');
  expect(anchor).toMatchObject({ x: 20, y: 16, props: { board: 'rank-and-file:well_dispute' } });
  expect(squareToLocal(8, { file: 1, rank: 1 })).toEqual({ x: 1, y: 8 });
  expect(squareToLocal(8, { file: 8, rank: 8 })).toEqual({ x: 8, y: 1 });

  // Squares alternate, and a1 is dark.
  expect(tile(21, 24)).toBe(DARK);
  expect(tile(28, 17)).toBe(DARK);
  expect(tile(28, 24)).toBe(LIGHT);
  expect(isDark({ file: 1, rank: 1 })).toBe(true);
  for (let y = 17; y <= 24; y++) for (let x = 21; x <= 28; x++) expect(tile(x, y)).toBe((x + y) % 2 === 1 ? DARK : LIGHT);

  // The rope runs all the way round but for four gates.
  const gates = ['24,16', '25,16', '24,25', '25,25'];
  for (let y = 16; y <= 25; y++)
    for (let x = 20; x <= 29; x++) {
      if (x !== 20 && x !== 29 && y !== 16 && y !== 25) continue;
      const gate = gates.includes(`${x},${y}`);
      expect(tile(x, y), `${x},${y}`).toBe(gate ? GATE : ROPE);
      expect(green.grid.blocksMove(x, y, 0), `${x},${y}`).toBe(!gate);
    }
});

scenario('a small board has the layout of design.md too', async () => {
  const small = boardLayout(6);
  expect(small.gates).toEqual([
    { x: 3, y: 0 },
    { x: 4, y: 0 },
    { x: 3, y: 7 },
    { x: 4, y: 7 },
  ]);
  expect(small.enclosure).toEqual({ from: { x: -5, y: -4 }, to: { x: 12, y: 11 } });
  expect(small.bench.chalk).toHaveLength(12);
  expect(small.stands).toHaveLength(48);
});

scenario('a player walks from the crossroads onto the board', async (t) => {
  const world = await t.startGame(game);
  const alice = await world.bot('alice');
  expect(await alice.moveTo(24, 24)).toEqual({ ok: true });
});
