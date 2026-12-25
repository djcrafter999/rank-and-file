import type { Bot } from '@flagstone-engine/bots';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { applyMove, legalMoves, squareName, START, startPosition, writePosition } from '../modules/chess/rules.ts';
import { at, back, boardGame, middle, mismatches, offer, onBench, RULES, tileOf, WELL } from '../modules/board/testing.ts';

/** The four-move mate: who offers each move, and who backs it. */
const GAME = [
  { move: 'e2e4', by: 'ann', backed: 'bea' }, // Ann's own pawn
  { move: 'e7e5', by: 'cal', backed: 'dan' }, // a statue
  { move: 'f1c4', by: 'bea', backed: 'ann' }, // a statue
  { move: 'b8c6', by: 'dan', backed: 'cal' }, // a statue
  { move: 'd1h5', by: 'ann', backed: 'bea' }, // Bea's queen, offered by Ann
  { move: 'g8f6', by: 'cal', backed: 'dan' }, // a statue
  { move: 'h5f7', by: 'bea', backed: 'ann' }, // Bea takes Dan
] as const;

scenario('M1: four players walk on and play from Gathering to checkmate by offers and backs', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const [ann, bea, cal, dan] = await world.bots('ann', 'bea', 'cal', 'dan');
  const bots: Record<(typeof GAME)[number]['by' | 'backed'], Bot> = { ann, bea, cal, dan };
  /** Lets time pass while the board is in a phase, up to a limit. */
  const whilePhase = async (phase: string, seconds: number): Promise<void> => {
    const end = world.tick + seconds * 20;
    while (board.phase(WELL) === phase && world.tick < end) await world.advance({ ticks: 1 });
  };
  const seats = { ann: 'e2', bea: 'd1', cal: 'e8', dan: 'f7' } as const;
  const names = Object.keys(seats) as (keyof typeof seats)[];

  // They walk from the crossroads through the gates. No command moves or seats anyone.
  expect(board.phase(WELL)).toBe('gathering');
  for (const name of names) {
    const { x, y } = tileOf(seats[name]);
    expect(await bots[name].moveTo(x, y), name).toEqual({ ok: true });
  }
  await world.advance({ ticks: 5 });
  expect(board.phase(WELL)).toBe('countdown');
  await whilePhase('countdown', RULES.countdownMs / 1000 + 1);
  expect(board.phase(WELL)).toBe('turn');
  expect(board.position(WELL)).toBe(START);
  expect(mismatches(world)).toEqual([]);

  /** The entity on each square, followed by hand from move to move. */
  const pieces = new Map<string, number>();
  for (let i = 0; i < 64; i++) {
    const on = board.pieceOn(WELL, squareName(i));
    if (on !== undefined) pieces.set(squareName(i), on);
  }
  expect(pieces.size).toBe(32);
  for (const name of names) expect(pieces.get(seats[name])).toBe(bots[name].self().id);

  let expected = startPosition();
  for (const { move, by, backed } of GAME) {
    const [from, to] = [move.slice(0, 2), move.slice(2, 4)];
    expect(await offer(bots[by], move), move).toEqual({ ok: true });
    expect(await back(bots[backed], 1), move).toEqual({ ok: true });
    await whilePhase('turn', RULES.earlyPlayMs / 1000 + 1);
    await whilePhase('playing', RULES.playMs / 1000 + 1);

    const played = legalMoves(expected).find((m) => squareName(m.from) === from && squareName(m.to) === to);
    if (played === undefined) throw new Error(`${move} is not legal.`);
    expected = applyMove(expected, played).position;
    expect(board.position(WELL), move).toBe(writePosition(expected));
    if (move === 'h5f7') break;
    pieces.set(to, pieces.get(from) ?? 0);
    pieces.delete(from);
    // Every one of the 64 squares holds the right piece or nothing, and each piece is the one that stood there.
    expect(mismatches(world), move).toEqual([]);
    for (const [square, entity] of pieces) expect(at(world, entity), `${square} after ${move}`).toEqual(tileOf(square));
  }

  expect(board.phase(WELL)).toBe('finished');
  await world.advance({ ticks: 1 });
  expect(ann.events().find((e) => e.name === 'board:matchEnded')?.data).toEqual({
    board: WELL,
    winner: 'chalk',
    how: 'checkmate',
    players: expect.any(Array),
    at: middle(),
  });
  // Bea stands where the queen gave mate, and Dan, who was taken there, is on Soot's bench.
  expect(at(world, bea.self().id)).toEqual(tileOf('f7'));
  expect(onBench('soot', at(world, dan.self().id))).toBe(true);
  await world.advance({ ms: RULES.resetMs + 1000 });
  expect(board.phase(WELL)).toBe('gathering');
});
