import type { Bot } from '@flagstone-engine/bots';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import * as chess from '../chess/rules.ts';
import { hudContent } from './hud.ts';
import { BoardState, resultWords } from './shared.ts';
import { boardGame, ENDINGS, GOOSE, hob, lineOf, middle, playMove, POINTS, RULES, said, seated, WELL } from './testing.ts';
import { boardView } from './view.ts';

/**
 * A move that keeps a match going: it takes nothing, gives no check, and
 * makes a position that has not stood before. Pawns wait until the count of
 * quiet moves needs one.
 */
function shuffle(p: chess.Position, stood: ReadonlySet<string>): chess.Move {
  const pawnsTurn = p.quietMoves >= 60;
  const quiet = chess.legalMoves(p).filter((m) => {
    const { position, taken, piece } = chess.applyMove(p, m);
    if (taken !== null || m.promotion !== undefined || (piece.kind === 'pawn') !== pawnsTurn) return false;
    if (chess.inCheck(position, position.toMove) || stood.has(chess.repetitionKey(position))) return false;
    // Nothing may be left for the other side to take, so the pieces stay as they are.
    return chess.legalMoves(position).every((reply) => chess.applyMove(position, reply).taken === null);
  });
  const move = quiet[Math.floor(quiet.length / 2)];
  if (move === undefined) throw new Error(`no quiet move in ${chess.writePosition(p)}`);
  return move;
}

/** Shuffles until the match ends and returns how many moves were played. */
async function shuffleToTheEnd(world: TestWorld, chalk: Bot, soot: Bot, id = WELL): Promise<number> {
  const board = world.server.modules.use('board');
  const stood = new Set<string>();
  for (let played = 0; ; played++) {
    if (board.phase(id) !== 'turn') {
      await world.advance({ ticks: 1 });
      return played;
    }
    const p = chess.readPosition(board.position(id) ?? '');
    if (p === null) throw new Error('no position');
    stood.add(chess.repetitionKey(p));
    const { from, to } = shuffle(p, stood);
    await playMove(world, p.toMove === 'chalk' ? chalk : soot, chess.squareName(from) + chess.squareName(to), id);
  }
}

const endOf = (bot: Bot) => bot.events().find((e) => e.name === 'board:matchEnded')?.data;

scenario(
  'R22: at dusk, a side that is a rook up wins on points',
  async (t) => {
    const world = await boardGame(t);
    const { ann, cal } = await seated(world, { ann: 'e1', cal: 'e8' }, '4k3/8/pppppppp/8/8/PPPPPPPP/8/R3K3 w');
    expect(await shuffleToTheEnd(world, ann, cal)).toBe(2 * RULES.well.duskMoves);
    expect(endOf(ann)).toEqual({ board: WELL, winner: 'chalk', how: 'dusk', players: expect.any(Array), at: middle() });
    expect(said(cal, ...ENDINGS)).toEqual([hob('dusk_rule', { result: 'Chalk wins on points.' })]);
  },
  120_000,
);

scenario(
  'R22: at dusk, equal points are a draw',
  async (t) => {
    const world = await boardGame(t);
    const { ann, cal } = await seated(world, { ann: 'e1', cal: 'e8' }, 'r3k3/8/pppppppp/8/8/PPPPPPPP/8/R3K3 w');
    expect(await shuffleToTheEnd(world, ann, cal)).toBe(2 * RULES.well.duskMoves);
    expect(endOf(ann)).toEqual({ board: WELL, winner: null, how: 'dusk', players: expect.any(Array), at: middle() });
    expect(said(cal, ...ENDINGS)).toEqual([hob('dusk_rule', { result: 'It comes out level. A draw.' })]);
  },
  120_000,
);

test('R22: a draw at dusk says how many points each side has, where they are known', () => {
  const level = { winner: null, how: 'dusk' } as const;
  expect(resultWords(level, { chalk: 13, soot: 13 })).toBe('Dusk, 13 points each: a draw');
  expect(resultWords(level)).toBe('Dusk, equal points: a draw');
  expect(resultWords({ winner: 'soot', how: 'dusk' }, { chalk: 4, soot: 11 })).toBe('Dusk: Soot wins on points, 11 to 4');
});

scenario('R22, R36: a small board has its own dusk', async (t) => {
  const world = await boardGame(t);
  const { ann, cal } = await seated(world, { ann: 'd1', cal: 'd6' }, '3k2/ppp3/6/6/PPP3/R2K2 w', GOOSE);
  expect(await shuffleToTheEnd(world, ann, cal, GOOSE)).toBe(2 * RULES.goose.duskMoves);
  expect(endOf(ann)).toEqual({ board: GOOSE, winner: 'chalk', how: 'dusk', players: expect.any(Array), at: middle(GOOSE) });
  expect(said(cal, 'dusk_rule')).toEqual([lineOf('pip', 'dusk_rule', { result: 'Chalk has more! I did it on my fingers and everything!' })]);
}, 60_000);

scenario("R22: the count is the board's own, and the panel says so from 10 moves before", async (t) => {
  const world = await boardGame(t, { well: { duskMoves: 12 } });
  const { ann, cal } = await seated(world, { ann: 'e1', cal: 'e8' }, '4k3/pppp4/8/8/8/8/PPPP4/R3K3 w - - 0 2');
  const panel = async () => {
    await world.advance({ ticks: 1 });
    const state = ann.entities().map((e) => e.get(BoardState)).find((s) => s !== undefined);
    const view = state === undefined ? null : boardView(state);
    if (view === null) throw new Error('No board in view.');
    const names = Object.fromEntries(chess.KINDS.map((k) => [k, k])) as Record<chess.Kind, string>;
    const def = { name: 'W', history: 'w', variant: 'standard', clockMs: 1, minimum: 1, most: 1, duskMoves: 12, umpire: 'x' } as const;
    return hudContent({ view, def, names, points: POINTS, side: 'chalk', ballot: undefined, forfeitAt: 3, now: 0 });
  };
  expect(await panel()).toMatchObject({ dusk: '', move: 'Move 2 of 12' }); // 11 left
  await playMove(world, ann, 'e1e2');
  await playMove(world, cal, 'e8e7');
  expect(await panel()).toMatchObject({ dusk: '10 moves each until dusk. Points: Chalk 9, Soot 4.', move: 'Move 3 of 12' });
  expect(await shuffleToTheEnd(world, ann, cal)).toBe(20);
  expect(endOf(ann)).toMatchObject({ how: 'dusk' });
  expect(await panel()).toMatchObject({ status: 'Dusk: Chalk wins on points, 9 to 4', dusk: '', move: '' });
});
