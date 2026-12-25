import type { Bot } from '@flagstone-engine/bots';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { START } from '../chess/rules.ts';
import { boardGame, greenOf, offer, run, seated, WELL } from './testing.ts';

const lines = (bot: Bot): string[] =>
  bot
    .heard()
    .filter((l) => l.channel === 'system')
    .map((l) => l.text);

/** Offers a move as the only voter of the side and waits until its 1.5 seconds are over. */
async function playMove(world: TestWorld, bot: Bot, move: string): Promise<void> {
  const board = world.server.modules.use('board');
  expect(await offer(bot, move), move).toEqual({ ok: true });
  while (board.phase(WELL) === 'turn') await world.advance({ ticks: 1 });
  while (board.phase(WELL) === 'playing') await world.advance({ ticks: 1 });
}

const GATES = [
  [24, 16],
  [25, 16],
  [24, 25],
  [25, 25],
] as const;

scenario('R20, R29: the four-move mate is a win for Chalk, and the board resets', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const green = greenOf(world);
  const { ann, cal } = await seated(world, { ann: 'a2', cal: 'a7' });
  const eve = await world.bot('eve');
  world.command('teleport eve 32 20');
  const moves = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7'];
  for (const [i, move] of moves.entries()) await playMove(world, i % 2 === 0 ? ann : cal, move);
  expect(board.phase(WELL)).toBe('finished');
  await world.advance({ ticks: 1 });
  expect(ann.events().find((e) => e.name === 'board:matchEnded')?.data).toEqual({
    board: WELL,
    winner: 'chalk',
    how: 'checkmate',
  });
  for (const bot of [ann, cal, eve]) expect(lines(bot)).toEqual(['Checkmate! Chalk wins The Well Dispute.']);

  // Everyone is free at once.
  expect(green.entities.ids().filter((id) => green.entities.componentsOf(id).some(([d, v]) =>
    d.id === 'core:sprite' && String((v as { spriteId: string }).spriteId).includes('statue')))).toEqual([]);
  for (const [x, y] of GATES) expect(green.grid.blocksMove(x, y, 0)).toBe(false);
  expect(board.seatedAt(ann.self().id)).toBeUndefined();
  expect(await ann.step('north')).toEqual({ ok: true });
  expect(await ann.moveTo(24, 26)).toEqual({ ok: true });

  // 15 seconds after the end it is Gathering, set up afresh.
  run(world, 'board:state well_dispute');
  await world.advance({ seconds: 15 });
  expect(board.phase(WELL)).toBe('gathering');
  expect(board.position(WELL)).toBe(START);
});

scenario('R29: the board stays Finished for exactly 15 seconds', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann } = await seated(world, { ann: 'g6' }, '7k/8/5QK1/8/8/8/8/8 w');
  await playMove(world, ann, 'f6g7');
  expect(board.phase(WELL)).toBe('finished');
  await world.advance({ ticks: 299 });
  expect(board.phase(WELL)).toBe('finished');
  await world.advance({ ticks: 1 });
  expect(board.phase(WELL)).toBe('gathering');
});

scenario('R20: a stalemate is a draw', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'g6' }, '7k/8/4Q1K1/8/8/8/8/8 w');
  await playMove(world, ann, 'e6f7');
  await world.advance({ ticks: 1 });
  expect(ann.events().find((e) => e.name === 'board:matchEnded')?.data).toEqual({
    board: WELL,
    winner: null,
    how: 'stalemate',
  });
  expect(lines(ann)).toEqual(['Stalemate. The Well Dispute is a draw.']);
});

scenario('R20: a check is announced to both sides and the stands, and not across the green', async (t) => {
  const world = await boardGame(t);
  const { ann, cal } = await seated(world, { ann: 'a1', cal: 'h8' }, '7k/8/8/8/8/8/1R6/K7 w');
  const [eve, far] = await world.bots('eve', 'far');
  if (!eve || !far) throw new Error('no bots');
  world.command('teleport eve 17 20');
  await playMove(world, ann, 'b2b8');
  await world.advance({ ticks: 1 });
  for (const bot of [ann, cal, eve]) expect(lines(bot)).toEqual(["Check! Soot's king is attacked."]);
  expect(lines(far)).toEqual([]);
  expect(world.server.modules.use('board').phase(WELL)).toBe('turn');
});
