import { scenario } from '@flagstone-engine/testkit';
import { Blocker, Sprite } from '@flagstone-engine/sim';
import { expect } from 'vitest';
import { START } from '../chess/rules.ts';
import { at, boardGame, ENDINGS, greenOf, hob, matchStatues, middle, playMove, RULES, run, said, seated, ticksOf, tileOf, WELL } from './testing.ts';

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
    players: expect.any(Array),
    at: middle(),
  });
  for (const bot of [ann, cal, eve]) expect(said(bot, ...ENDINGS)).toEqual([hob('checkmate', { winner: 'Chalk', loser: 'Soot' })]);

  // Everyone is free at once, and the last position stays: 31 pieces, one of them Ann and one Cal.
  const last = board.position(WELL);
  expect(matchStatues(world)).toHaveLength(29);
  for (const statue of matchStatues(world)) expect(green.entities.get(statue, Blocker)?.movement).toBe(false);
  for (const [x, y] of GATES) expect(green.grid.blocksMove(x, y, 0)).toBe(false);
  expect(board.seatedAt(ann.self().id)).toBeUndefined();
  expect(await ann.step('north')).toEqual({ ok: true });
  expect(await ann.moveTo(24, 26)).toEqual({ ok: true });
  // Ann has walked through the board, and a statue stands in for her pawn on a2.
  await world.advance({ ticks: 5 });
  expect(matchStatues(world)).toHaveLength(30);
  const looks = matchStatues(world).map((id) => ({ ...at(world, id), look: green.entities.get(id, Sprite)?.animation }));
  expect(looks).toContainEqual({ ...tileOf('a2'), look: 'pawn' });
  expect(looks).toContainEqual({ ...tileOf('f7'), look: 'queen' });
  expect(board.position(WELL)).toBe(last);

  // After its wait it is Gathering, set up afresh.
  run(world, 'board:state well_dispute');
  await world.advance({ ms: RULES.resetMs });
  expect(board.phase(WELL)).toBe('gathering');
  expect(board.position(WELL)).toBe(START);
  expect(matchStatues(world)).toEqual([]);
});

scenario('R29: a new match, a reset or a set position clears the last one away', async (t) => {
  const world = await boardGame(t);
  /** The statues on the Well after a match ended there and an admin did something, and how many of them block. */
  const after = async (line: string) => {
    const { ann } = await seated(world, { ann: 'g6' }, '7k/8/5QK1/8/8/8/8/8 w');
    await playMove(world, ann, 'f6g7');
    expect(world.server.modules.use('board').phase(WELL)).toBe('finished');
    expect(matchStatues(world)).toHaveLength(2);
    run(world, 'teleport ann 24 28');
    await world.advance({ ticks: 10 });
    expect(matchStatues(world)).toHaveLength(3);
    run(world, line);
    const statues = matchStatues(world);
    const count = [statues.length, statues.filter((s) => greenOf(world).entities.get(s, Blocker)?.movement).length];
    run(world, 'board:reset well_dispute');
    expect(matchStatues(world)).toEqual([]);
    return count;
  };
  expect(await after('board:reset well_dispute')).toEqual([0, 0]);
  expect(await after(`board:set well_dispute ${START}`)).toEqual([0, 0]);
  // Started from the mate, all three pieces are new statues.
  expect(await after('board:start well_dispute')).toEqual([3, 3]);
});

scenario('R29: the board stays Finished for its whole wait, to the tick', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann } = await seated(world, { ann: 'g6' }, '7k/8/5QK1/8/8/8/8/8 w');
  await playMove(world, ann, 'f6g7');
  expect(board.phase(WELL)).toBe('finished');
  await world.advance({ ticks: ticksOf(RULES.resetMs) - 1 });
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
    players: expect.any(Array),
    at: middle(),
  });
  expect(said(ann, ...ENDINGS)).toEqual([hob('stalemate')]);
});

scenario('R20: a check is announced to both sides and the stands, and not across the green', async (t) => {
  const world = await boardGame(t);
  const { ann, cal } = await seated(world, { ann: 'a1', cal: 'h8' }, '7k/8/8/8/8/8/1R6/K7 w');
  const [eve, far] = await world.bots('eve', 'far');
  if (!eve || !far) throw new Error('no bots');
  world.command('teleport eve 17 20');
  await playMove(world, ann, 'b2b8');
  await world.advance({ ticks: 1 });
  for (const bot of [ann, cal, eve]) expect(said(bot, 'check')).toEqual([hob('check', { side: 'Soot' })]);
  expect(said(far)).toEqual([]);
  expect(world.server.modules.use('board').phase(WELL)).toBe('turn');
});
