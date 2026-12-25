import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { parseSquare, readPosition, SMALL_START } from '../chess/rules.ts';
import { BoardInput } from './input.ts';
import { boardLayout } from './layout.ts';
import { type BoardView, boardView } from './view.ts';
import { BoardState } from './shared.ts';
import { at, boardGame, BRIDGE, GOOSE, greenOf, mismatches, offer, onBench, playMove, seated, tileOf } from './testing.ts';

/** The tiles a board's rope and gates are on, and which of them can be walked over now. */
function openRing(world: Parameters<typeof greenOf>[0], anchor: { x: number; y: number }): string[] {
  const { rope, gates } = boardLayout(6);
  const green = greenOf(world);
  return [...rope, ...gates]
    .filter((p) => !green.grid.blocksMove(anchor.x + p.x, anchor.y + p.y, 0))
    .map((p) => `${p.x},${p.y}`)
    .sort();
}
const GATES = ['3,0', '3,7', '4,0', '4,7'];

scenario('R36, R2: one a side walk onto the Goose Dispute and play to mate, moving statues by vote', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const [ann, sid] = await world.bots('ann', 'sid');
  const kings = [[ann, 'd1'], [sid, 'd6']] as const;
  expect(board.position(GOOSE)).toBe(SMALL_START);
  expect(openRing(world, { x: 22, y: 52 })).toEqual(GATES);
  for (const [bot, square] of kings) {
    const { x, y } = tileOf(square, GOOSE);
    expect(await bot.moveTo(x, y), square).toEqual({ ok: true });
  }
  await world.advance({ ticks: 5 });
  expect(board.phase(GOOSE)).toBe('countdown');
  while (board.phase(GOOSE) === 'countdown') await world.advance({ ticks: 1 });
  expect(board.phase(GOOSE)).toBe('turn');
  expect(mismatches(world, GOOSE)).toEqual([]);
  // The four small-board gates are closed, and the rest of the ring was rope already.
  expect(openRing(world, { x: 22, y: 52 })).toEqual([]);

  // Every piece that moves is a statue: a knight, a pawn, the knight, a rook, and the knight again.
  for (const [bot, move] of [[ann, 'e1f3'], [sid, 'f5f4'], [ann, 'f3d4'], [sid, 'f6f5'], [ann, 'd4f5']] as const) {
    await playMove(world, bot, move, GOOSE);
    if (board.phase(GOOSE) === 'turn') expect(mismatches(world, GOOSE), move).toEqual([]);
  }
  await world.advance({ ticks: 1 });
  expect(ann.events().find((e) => e.name === 'board:matchEnded')?.data).toMatchObject({ board: GOOSE, winner: 'chalk', how: 'checkmate' });
  expect(openRing(world, { x: 22, y: 52 })).toEqual(GATES);
  // The other boards never moved.
  for (const other of board.boards()) if (other !== GOOSE) expect(board.phase(other), other).toBe('gathering');
});

scenario('R36: on the Bridge Toll a taken player goes to the small bench, and steps in from it', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann, bea, sid } = await seated(world, { ann: 'd1', bea: 'c3', sid: 'd4' }, '3k2/6/3p2/2P3/6/R2K2 b', BRIDGE);
  await world.advance({ seconds: 3 });
  await playMove(world, sid, 'd4c3', BRIDGE);
  expect(onBench('chalk', at(world, bea.self().id), BRIDGE)).toBe(true);
  expect(await bea.intent('board:stepIn', { square: 'a1' })).toEqual({ ok: true });
  await world.advance({ ticks: 2 });
  expect(at(world, bea.self().id)).toEqual(tileOf('a1', BRIDGE));
  expect(board.seat(ann.self().id)).toMatchObject({ board: BRIDGE, side: 'chalk' });
});

scenario('R36, R19: a pawn may not become a bishop on a small board', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'b5', sid: 'f6' }, '5k/1P4/6/6/6/K5 w', GOOSE);
  expect(await offer(ann, 'b5b6', 'bishop')).toEqual({ ok: false, code: 'no_such_promotion' });
  expect(await offer(ann, 'b5b6', 'rook')).toEqual({ ok: true });
  await world.advance({ ticks: 1 });

  // Nor does the browser show one.
  const state = ann.entities().map((e) => e.get(BoardState)).find((s) => s?.board === GOOSE);
  const view = (state && boardView(state)) as BoardView;
  const input = new BoardInput({
    seat: () => ({ view, side: 'chalk', as: 'piece' }),
    standing: () => tileOf('b5', GOOSE),
    offer: () => undefined,
    back: () => undefined,
    stepIn: () => undefined,
  });
  input.click(tileOf('b5', GOOSE));
  input.click(tileOf('b6', GOOSE));
  expect(input.choices.map((c) => c.kind)).toEqual(['queen', 'knight', 'rook']);
  expect(input.choices.map((c) => c.square)).toEqual(['b6', 'b5', 'b4'].map(parseSquare));
});

scenario("the admin commands know a small board's squares", async (t) => {
  const world = await boardGame(t);
  await world.bot('ann');
  expect(world.command('board:set goose_dispute 4k3/8/8/8/8/8/8/4K3 w')).toMatchObject({ ok: false, output: 'The Goose Dispute has 6 by 6 squares.' });
  expect(world.command('board:set well_dispute 5k/6/6/6/6/K5 w')).toMatchObject({ ok: false });
  expect(world.command('board:seat goose_dispute ann g1')).toMatchObject({ ok: false });
  expect(readPosition(world.server.modules.use('board').position(GOOSE) ?? '')?.variant).toBe('los_alamos');
});
