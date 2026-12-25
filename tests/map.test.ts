import { fileURLToPath } from 'node:url';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { boardLayout, isDark, squareToLocal } from '../modules/board/layout.ts';

const game = fileURLToPath(new URL('..', import.meta.url));

/** Tiles of the green tileset, as global IDs on the map (index + 1). */
const LANE = 4;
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

/** design.md (Maps) and content.md (Boards), written out: the anchor, the gates on the map, and squares a side. */
const BOARDS = {
  well_dispute: { anchor: [20, 16], size: 8, gates: ['24,16', '25,16', '24,25', '25,25'] },
  hedge_dispute: { anchor: [78, 16], size: 8, gates: ['82,16', '83,16', '82,25', '83,25'] },
  goose_dispute: { anchor: [22, 52], size: 6, gates: ['25,52', '26,52', '25,59', '26,59'] },
  bridge_toll: { anchor: [82, 52], size: 6, gates: ['85,52', '86,52', '85,59', '86,59'] },
} as const;

scenario('M4: each board has its anchor, its rope and its four gates where design.md says', async (t) => {
  const world = await t.startGame(game);
  const green = world.instance('rank-and-file:midsummer_cross');
  if (green === undefined) throw new Error('the green is not running');
  const anchors = green.map.entities.filter((e) => e.type === 'board_anchor');
  expect(Object.fromEntries(anchors.map((e) => [e.props.board, [e.x, e.y]]))).toEqual(
    Object.fromEntries(Object.entries(BOARDS).map(([name, { anchor }]) => [`rank-and-file:${name}`, anchor])),
  );
  const posts = green.map.entities.filter((e) => e.type === 'board_signpost');
  expect(Object.fromEntries(posts.map((e) => [e.props.board, [e.x, e.y]]))).toEqual({
    'rank-and-file:well_dispute': [19, 26],
    'rank-and-file:hedge_dispute': [77, 26],
    'rank-and-file:goose_dispute': [21, 60],
    'rank-and-file:bridge_toll': [81, 60],
  });
  for (const [name, { anchor, size, gates }] of Object.entries(BOARDS)) {
    const [left, top] = anchor;
    const far = size + 1;
    const found: string[] = [];
    for (let y = 0; y <= far; y++)
      for (let x = 0; x <= far; x++) {
        const tile = green.tileAt(left + x, top + y, 0, 'ground');
        const at = `${left + x},${top + y}`;
        if (x > 0 && y > 0 && x < far && y < far) expect(tile, `${name} ${at}`).toBe((x + y) % 2 === 1 ? DARK : LIGHT);
        else if (tile === GATE) found.push(at);
        else expect(tile, `${name} ${at}`).toBe(ROPE);
      }
    expect(found, name).toEqual(gates);
  }
});

scenario('M4: every square, bench and stands tile can be walked to, and the Long Game cannot', async (t) => {
  const world = await t.startGame(game);
  const green = world.instance('rank-and-file:midsummer_cross');
  if (green === undefined) throw new Error('the green is not running');
  const { width, height } = green.map.meta;
  const reached = new Set(['56,72']);
  // A set gives what is added while it is walked through.
  for (const at of reached) {
    const [x = 0, y = 0] = at.split(',').map(Number);
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const)
      if (nx >= 0 && ny >= 0 && nx < width && ny < height && !green.grid.blocksMove(nx, ny, 0)) reached.add(`${nx},${ny}`);
  }
  for (const [name, { anchor, size }] of Object.entries(BOARDS)) {
    const { bench, stands, umpire } = boardLayout(size);
    const squares = Array.from({ length: size * size }, (_, i) => ({ x: 1 + (i % size), y: 1 + Math.floor(i / size) }));
    for (const p of [...bench.chalk, ...bench.soot, ...stands, ...squares, umpire])
      expect(reached, `${name} ${p.x},${p.y}`).toContain(`${anchor[0] + p.x},${anchor[1] + p.y}`);
  }
  for (let y = 34; y <= 43; y++) for (let x = 50; x <= 59; x++) expect(reached).not.toContain(`${x},${y}`);
  // Both village lanes end at the edge of the map.
  expect(reached).toContain('56,0');
  expect(reached).toContain('56,79');
});

scenario('M4: lanes join the crossroads to every board and to both villages', async (t) => {
  const world = await t.startGame(game);
  const green = world.instance('rank-and-file:midsummer_cross');
  if (green === undefined) throw new Error('the green is not running');
  const lane = new Set(['56,67']);
  for (const at of lane) {
    const [x = 0, y = 0] = at.split(',').map(Number);
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const)
      if (green.tileAt(nx, ny, 0, 'ground') === LANE) lane.add(`${nx},${ny}`);
  }
  expect(lane).toContain('56,0');
  expect(lane).toContain('56,79');
  // South of each board, the lane ends right under the enclosure.
  for (const at of ['24,30', '82,30', '25,64', '85,64']) expect(lane).toContain(at);
});
