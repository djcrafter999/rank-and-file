import type { Bot } from '@flagstone-engine/bots';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { boardGame, ENDINGS, hob, middle, playMove, said, seated, WELL } from './testing.ts';

/** Plays moves in turn, Chalk's first, and returns the phase after each. */
async function playAll(world: TestWorld, chalk: Bot, soot: Bot, moves: readonly string[]): Promise<(string | undefined)[]> {
  const phases: (string | undefined)[] = [];
  for (const [i, move] of moves.entries()) {
    await playMove(world, i % 2 === 0 ? chalk : soot, move);
    phases.push(world.server.modules.use('board').phase(WELL));
  }
  await world.advance({ ticks: 1 });
  return phases;
}

const endOf = (bot: Bot) => bot.events().find((e) => e.name === 'board:matchEnded')?.data;
/** A dusk that is later than any of these games, so that it is not what ends them. */
const LATE = { well: { duskMoves: 100 } };
const SHUFFLE = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];

scenario('R21: the third time a position stands on the board is a draw, and the second is not', async (t) => {
  const world = await boardGame(t);
  const { ann, cal } = await seated(world, { ann: 'a2', cal: 'a7' });
  // The start is the first time; each shuffle of the knights brings it back once.
  const phases = await playAll(world, ann, cal, [...SHUFFLE, ...SHUFFLE]);
  expect(phases.slice(0, 7).every((p) => p === 'turn')).toBe(true);
  expect(phases[7]).toBe('finished');
  expect(endOf(ann)).toEqual({ board: WELL, winner: null, how: 'repetition', players: expect.any(Array), at: middle() });
  for (const bot of [ann, cal])
    expect(said(bot, ...ENDINGS)).toEqual([hob('automatic_draw', { why: 'We have been here before. Three times.' })]);
});

scenario('R21: 50 moves each with no capture and no pawn move is a draw', async (t) => {
  const world = await boardGame(t, LATE);
  // 49 moves each are behind them.
  const { ann, cal } = await seated(world, { ann: 'a1', cal: 'h8' }, 'r6k/7p/8/8/8/8/P7/K6R w - - 98 55');
  expect(await playAll(world, ann, cal, ['h1g1', 'a8b8'])).toEqual(['turn', 'finished']);
  expect(endOf(ann)).toEqual({ board: WELL, winner: null, how: 'fifty_moves', players: expect.any(Array), at: middle() });
  expect(said(cal, ...ENDINGS)).toEqual([hob('automatic_draw', { why: 'Fifty moves each, nothing taken and no pawn moved.' })]);
});

scenario('R21: a pawn move starts the count of 50 again', async (t) => {
  const world = await boardGame(t, LATE);
  const { ann, cal } = await seated(world, { ann: 'a1', cal: 'h8' }, 'r6k/7p/8/8/8/8/P7/K6R w - - 98 55');
  expect(await playAll(world, ann, cal, ['a2a3', 'a8b8'])).toEqual(['turn', 'turn']);
});

scenario('R21: too few pieces to give mate is a draw', async (t) => {
  const world = await boardGame(t);
  const { ann, cal } = await seated(world, { ann: 'e4', cal: 'h8' }, '7k/8/8/3p4/4B3/8/8/K7 w');
  expect(await playAll(world, ann, cal, ['e4d5'])).toEqual(['finished']);
  expect(endOf(ann)).toEqual({ board: WELL, winner: null, how: 'material', players: expect.any(Array), at: middle() });
  expect(said(cal, ...ENDINGS)).toEqual([hob('automatic_draw', { why: 'Neither side has the pieces left to give mate.' })]);
});

scenario('R20 before R21: a mate on the last quiet move is a win', async (t) => {
  const world = await boardGame(t);
  const { ann, cal } = await seated(world, { ann: 'a1', cal: 'h8' }, '7k/6pp/8/8/8/8/8/K2R4 w - - 99 60');
  await playAll(world, ann, cal, ['d1d8']);
  expect(endOf(ann)).toMatchObject({ winner: 'chalk', how: 'checkmate' });
});

scenario('a match set up with no legal move ends at once instead of waiting for ever', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'h8' }, '7k/5Q2/6K1/8/8/8/8/8 b');
  await world.advance({ ticks: 2 });
  expect(endOf(ann)).toMatchObject({ how: 'stalemate' });
});
