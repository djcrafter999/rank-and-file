import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { applyMove, legalMoves, readPosition, squareName, START, startPosition, writePosition } from '../chess/rules.ts';
import { back, boardGame, ENDINGS, HEDGE, hob, middle, offer, place, RULES, run, said, seated, ticksOf, WELL } from './testing.ts';

/** Ticks until the position changes, from now. */
async function ticksToMove(world: TestWorld, limit = ticksOf(RULES.well.clockMs) + 100): Promise<number> {
  const board = world.server.modules.use('board');
  const before = board.position(WELL);
  for (let n = 1; n <= limit; n++) {
    await world.advance({ ticks: 1 });
    if (board.position(WELL) !== before) return n;
  }
  throw new Error('no move was played');
}

const placement = (world: TestWorld): string | undefined =>
  world.server.modules.use('board').position(WELL)?.split(' ')[0];
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR';
const AFTER_NF3 = 'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R';

scenario('R6: with no majority the best offer is played when the clock runs out, to the tick', async (t) => {
  const world = await boardGame(t);
  const { ann, bea } = await seated(world, { ann: 'e2', bea: 'd2', cal: 'e7', dot: 'd7' });
  const start = world.tick;
  await offer(ann, 'e2e4');
  await offer(bea, 'g1f3');
  await ticksToMove(world);
  expect(world.tick - start).toBe(ticksOf(RULES.well.clockMs));
  expect(placement(world)).toBe(AFTER_E4); // 2 for her own neck beats 1
});

scenario('R10: more than half of the side plays an offer at once, by heads and not by weight', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, cat, dee } = await seated(world, { ann: 'e2', bea: 'd2', cat: 'c2', dee: 'b2' });
  await world.advance({ ms: RULES.earlyPlayMs + 1000 });
  await offer(ann, 'e2e4');
  await back(bea, 1); // weight 3 of 5, but 2 heads of 4
  await world.advance({ ticks: 20 - 2 });
  expect(placement(world)).toBe(START.split(' ')[0]);
  await back(cat, 1);
  expect(placement(world)).toBe(AFTER_E4);
  expect(await back(dee, 1)).toMatchObject({ ok: false });
});

scenario('R10: never before the floor', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, cat, dee } = await seated(world, { ann: 'e2', bea: 'd2', cat: 'c2', dee: 'b2' });
  const start = world.tick;
  await world.advance({ ticks: 16 });
  await offer(ann, 'e2e4');
  for (const bot of [bea, cat, dee]) await back(bot, 1);
  expect(world.tick - start).toBe(20);
  expect(await ticksToMove(world)).toBe(ticksOf(RULES.earlyPlayMs) - 20);
  expect(placement(world)).toBe(AFTER_E4);
});

scenario('R11: higher weight wins', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, cat, dee } = await seated(world, { ann: 'a2', bea: 'd2', cat: 'c2', dee: 'e2' });
  await offer(ann, 'e2e4');
  await offer(bea, 'g1f3');
  await back(cat, 2);
  await offer(dee, 'b1c3');
  await ticksToMove(world);
  expect(placement(world)).toBe(AFTER_NF3);
});

scenario("R11: a tie goes to the offer the moving piece's own player backs", async (t) => {
  const world = await boardGame(t);
  const { ann, bea, dee } = await seated(world, { ann: 'a2', bea: 'd2', dee: 'e2', cat: 'h2' });
  await offer(ann, 'g1f3');
  await back(bea, 1); // 2 backs, weight 2
  await offer(dee, 'e2e4'); // 1 back, weight 2, her own neck
  await ticksToMove(world);
  expect(placement(world)).toBe(AFTER_E4);
});

scenario('R11: otherwise the earliest offer wins', async (t) => {
  const world = await boardGame(t);
  const { ann, bea } = await seated(world, { ann: 'a2', bea: 'd2' });
  await offer(ann, 'g1f3');
  await offer(bea, 'e2e4');
  await ticksToMove(world);
  expect(placement(world)).toBe(AFTER_NF3);
});

scenario('R13: the only legal move is played after its wait with no vote', async (t) => {
  const world = await boardGame(t);
  // The king on a1 can only take the queen.
  const { ann } = await seated(world, { ann: 'a1' }, '7k/8/8/8/8/8/1q6/K7 w');
  const start = world.tick;
  expect(await offer(ann, 'a1b2')).toEqual({ ok: false, code: 'forced_move' });
  await ticksToMove(world);
  expect(world.tick - start).toBe(ticksOf(RULES.forcedMoveMs));
  expect(placement(world)).toBe('7k/8/8/8/8/8/1K6/8');
});

scenario('R12: a turn with no offer plays a legal move picked by the seed, and the side takes a mark', async (t) => {
  const played = async (seed: number) => {
    const world = await boardGame(t, { seed });
    run(world, 'board:start well_dispute');
    expect(await ticksToMove(world)).toBe(ticksOf(RULES.well.clockMs));
    expect(run(world, 'board:state well_dispute')).toContain('dither marks: Chalk 1, Soot 0');
    return placement(world);
  };
  const first = await played(1);
  expect(first).not.toBe(START.split(' ')[0]);
  const legal = legalMoves(startPosition()).map((m) => writePosition(applyMove(startPosition(), m).position).split(' ')[0]);
  expect(legal).toContain(first);
  expect(await played(1)).toBe(first);
  const others = [await played(2), await played(3), await played(4)];
  expect(others.some((o) => o !== first)).toBe(true);
});

scenario("R12: a side's last dither mark forfeits the match", async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  // Behind their pawns, no move of the kings and rooks can end the match early.
  const { ann, cal } = await seated(world, { ann: 'e1', cal: 'e8' }, 'r3k3/8/pppppppp/8/8/PPPPPPPP/8/R3K3 w');
  const marks = () => /dither marks: (.*)/.exec(run(world, 'board:state well_dispute'))?.[1];
  const marksToLose = Array.from({ length: RULES.dithersToForfeit }, (_, i) => i + 1);
  for (const n of marksToLose.slice(0, -1)) {
    await ticksToMove(world);
    expect(marks()).toBe(`Chalk ${n}, Soot 0`);
    await world.advance({ ms: RULES.playMs });
    // An offer keeps Soot clear of marks.
    const before = board.position(WELL);
    const moves = legalMoves(readPosition(before ?? '') ?? startPosition());
    await offer(cal, squareName(moves[0]?.from ?? 0) + squareName(moves[0]?.to ?? 0));
    await ticksToMove(world);
    await world.advance({ ms: RULES.playMs });
  }
  const before = board.position(WELL);
  await world.advance({ ms: RULES.well.clockMs });
  expect(board.phase(WELL)).toBe('finished');
  expect(board.position(WELL)).toBe(before);
  await world.advance({ ticks: 1 });
  expect(ann.events().filter((e) => e.name === 'board:dither').map((e) => e.data)).toEqual(
    marksToLose.map((n) => ({ board: WELL, side: 'chalk', marks: n, at: middle() })),
  );
  expect(ann.events().find((e) => e.name === 'board:matchEnded')?.data).toEqual({ board: WELL, winner: 'soot', how: 'dithers', players: expect.any(Array), at: middle() });
  expect(said(cal, 'dither', ...ENDINGS)).toEqual([
    ...marksToLose.slice(0, -1).map((marks) => hob('dither', { side: 'Chalk', marks, limit: RULES.dithersToForfeit })),
    hob('forfeit', { winner: 'Soot', loser: 'Chalk' }),
  ]);
});

scenario('R12, R13: a forced move is no dither', async (t) => {
  const world = await boardGame(t);
  await seated(world, { ann: 'a1' }, '7k/7p/8/8/8/8/1q6/K7 w');
  await ticksToMove(world);
  expect(run(world, 'board:state well_dispute')).toContain('dither marks: Chalk 0, Soot 0');
});

scenario('R6: the Hedge Dispute has its own clock and its own last call, and the Well Dispute keeps its', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const [ann, bea, dot, eve] = await world.bots('ann', 'bea', 'dot', 'eve');
  if (!ann || !bea || !dot || !eve) throw new Error('no bots');
  await place(world, { ann: 'e2', bea: 'd2' });
  await place(world, { dot: 'e2', eve: 'd2' }, HEDGE);
  run(world, 'board:start well_dispute');
  run(world, 'board:start hedge_dispute');
  const start = world.tick;
  // One back each, so neither side has a majority.
  for (const [first, second] of [[ann, bea], [dot, eve]] as const) {
    await offer(first, 'e2e4');
    await offer(second, 'g1f3');
  }
  const played: Record<string, number> = {};
  const called: Record<string, number> = {};
  while (Object.keys(played).length < 2 && world.tick - start < ticksOf(RULES.hedge.clockMs) + 100) {
    await world.advance({ ticks: 1 });
    for (const [id, bot] of [[WELL, ann], [HEDGE, dot]] as const) {
      if (board.phase(id) === 'playing') played[id] ??= world.tick - start;
      if (said(bot, 'last_ten_seconds').length > 0) called[id] ??= world.tick - start;
    }
  }
  const [well, hedge] = [ticksOf(RULES.well.clockMs), ticksOf(RULES.hedge.clockMs)];
  expect(hedge).not.toBe(well);
  expect(played).toEqual({ [WELL]: well, [HEDGE]: hedge });
  expect(called).toEqual({ [WELL]: well - 200, [HEDGE]: hedge - 200 });
});
