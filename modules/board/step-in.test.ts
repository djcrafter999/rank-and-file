import type { Bot } from '@flagstone-engine/bots';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { at, back, boardGame, mismatches, offer, playMove, run, seated, tileOf, WELL } from './testing.ts';

/** Chalk's pawn on e4 takes Cal on d5, and Soot is to move. */
const CAPTURE = 'r3k2r/pp6/8/3p4/4P3/8/PP6/R3K2R w';
const stepIn = (bot: Bot, square: string) => bot.intent('board:stepIn', { square });
const OKAY = { ok: true };
const no = (code: string) => ({ ok: false, code });

scenario('R25: a benched player takes over a statue, and an offer of that piece now weighs 2 with their back', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann, cal, sid } = await seated(world, { ann: 'e4', cal: 'd5', sid: 'e8' }, CAPTURE);
  await world.advance({ seconds: 3 });
  await playMove(world, ann, 'e4d5');
  await offer(sid, 'a8c8');
  await back(cal, 1);
  await back(sid, 1);
  // Two heads of two would play it at once after 3 seconds; this is within them.
  expect(board.offers(WELL)).toMatchObject([{ backs: 2, weight: 2 }]);
  expect(await stepIn(cal, 'a8')).toEqual(OKAY);
  await world.advance({ ticks: 1 });
  expect(at(world, cal.self().id)).toEqual(tileOf('a8'));
  expect(board.pieceOn(WELL, 'a8')).toBe(cal.self().id);
  expect(await cal.step('south')).toEqual(no('seated'));
  expect(board.offers(WELL)).toMatchObject([{ from: 'a8', to: 'c8', backs: 2, weight: 3 }]);
  expect(mismatches(world)).toEqual([]);
  // The offer is still played, and carries Cal.
  while (board.phase(WELL) === 'turn') await world.advance({ ticks: 1 });
  await world.advance({ ticks: 1 });
  expect(at(world, cal.self().id)).toEqual(tileOf('c8'));
  expect(mismatches(world)).toEqual([]);
});

scenario('R25: what a benched player may not step in for', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann, cal, sid } = await seated(world, { ann: 'e4', cal: 'd5', sid: 'e8' }, CAPTURE);
  await world.advance({ seconds: 3 });
  await offer(ann, 'e4d5');
  expect(board.phase(WELL)).toBe('playing');
  expect(await stepIn(cal, 'a8')).toEqual(no('move_being_played'));
  while (board.phase(WELL) === 'playing') await world.advance({ ticks: 1 });
  expect(await stepIn(cal, 'e8')).toEqual(no('not_a_statue')); // Sid's
  expect(await stepIn(cal, 'c5')).toEqual(no('not_a_statue')); // empty
  expect(await stepIn(cal, 'a1')).toEqual(no('not_your_piece'));
  expect(await stepIn(sid, 'a8')).toEqual(no('already_a_piece'));
});

scenario('R25: of two who ask for one statue in a tick, the first is seated and the second refused', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  await seated(world, { ann: 'e1', cal: 'e8' }, CAPTURE);
  const [eve, fay] = await world.bots('eve', 'fay');
  run(world, 'teleport eve 22 27');
  run(world, 'teleport fay 23 27');
  await world.advance({ ticks: 1 });
  const before = world.tick;
  const answers = await Promise.all([stepIn(eve, 'a1'), stepIn(fay, 'a1')]);
  expect(world.tick - before).toBeLessThanOrEqual(1);
  expect(answers).toEqual([OKAY, no('not_a_statue')]);
  await world.advance({ ticks: 1 });
  expect(board.pieceOn(WELL, 'a1')).toBe(eve.self().id);
  expect(at(world, eve.self().id)).toEqual(tileOf('a1'));
  expect(board.seatedAt(fay.self().id)).toBeUndefined();
  expect(mismatches(world)).toEqual([]);
});

scenario('R26: a late arrival joins from an empty bench, and not from the stands or past its own benched players', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann, cal } = await seated(world, { ann: 'e4', cal: 'd5', sid: 'e8' }, CAPTURE);
  const eve = await world.bot('eve');
  run(world, 'teleport eve 17 20');
  await world.advance({ seconds: 3 });
  expect(await stepIn(eve, 'a8')).toEqual(no('not_on_bench'));
  await playMove(world, ann, 'e4d5');
  run(world, 'teleport eve 24 14');
  await world.advance({ ticks: 1 });
  expect(await stepIn(eve, 'a8')).toEqual(no('bench_first'));
  expect(await stepIn(cal, 'a8')).toEqual(OKAY);
  expect(await stepIn(eve, 'a1')).toEqual(no('not_your_piece'));
  expect(await stepIn(eve, 'h8')).toEqual(OKAY);
  await world.advance({ ticks: 1 });
  expect(at(world, eve.self().id)).toEqual(tileOf('h8'));
  expect(board.seatedAt(eve.self().id)).toBe(WELL);
  expect(await offer(eve, 'h8h7')).toEqual(OKAY);
  expect(mismatches(world)).toEqual([]);
});
