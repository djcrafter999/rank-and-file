import type { Bot } from '@flagstone-engine/bots';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { at, back, boardGame, ENDINGS, hob, middle, mismatches, offer, onBench, playMove, run, said, seated, tileOf, WELL } from './testing.ts';

const leave = (bot: Bot) => bot.intent('board:leave', {});
const endOf = (bot: Bot) => bot.events().find((e) => e.name === 'board:matchEnded')?.data;
/** Past the 10 seconds a dropped character stays in the world. */
const GONE = { seconds: 11 };

scenario('R27: a player who disconnects leaves a statue that the side still moves, and returns to the bench', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann, bea, cal } = await seated(world, { ann: 'e1', bea: 'd2', cal: 'e8' });
  const id = bea.self().id;
  bea.close();
  await world.advance({ seconds: 5 });
  expect(board.pieceOn(WELL, 'd2')).toBe(id); // still in the world
  await world.advance({ seconds: 6 });
  expect(board.pieceOn(WELL, 'd2')).not.toBe(id);
  expect(mismatches(world)).toEqual([]);
  expect(await offer(ann, 'd2d4')).toEqual({ ok: true });

  const again = await world.bot('bea');
  await world.advance({ ticks: 2 });
  expect(board.seatedAt(again.self().id)).toBe(WELL);
  expect(onBench('chalk', at(world, again.self().id))).toBe(true);
  expect(mismatches(world)).toEqual([]);
  // On the side's next turn their back counts.
  while (board.phase(WELL) === 'playing') await world.advance({ ticks: 1 });
  await playMove(world, cal, 'e7e5');
  expect(await offer(ann, 'g1f3')).toEqual({ ok: true });
  expect(await back(again, 1)).toEqual({ ok: true });
  expect(board.offers(WELL)).toMatchObject([{ backs: 2, weight: 2 }]);
});

scenario('R27: Leave match frees the player at once, and leaves a statue', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann, bea } = await seated(world, { ann: 'e1', bea: 'd2', cal: 'e8' });
  expect(await leave(bea)).toEqual({ ok: true });
  expect(board.seatedAt(bea.self().id)).toBeUndefined();
  expect(await offer(bea, 'd2d4')).toEqual({ ok: false, code: 'not_seated' });
  expect(await leave(bea)).toEqual({ ok: false, code: 'not_seated' });
  await world.advance({ ticks: 2 });
  expect([16, 17, 18, 31, 32, 33]).toContain(at(world, bea.self().id)?.x);
  expect(await bea.step('south')).toEqual({ ok: true });
  expect(mismatches(world)).toEqual([]);
  // Walking about does not seat them again; a carried player's client is sent the map anew each time.
  await world.advance({ seconds: 2 });
  expect(board.seatedAt(bea.self().id)).toBeUndefined();
  expect(await offer(ann, 'd2d4')).toEqual({ ok: true });
});

scenario('R27: leaving while your own piece is being carried puts you outside the rope', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'e2', bea: 'h1', cal: 'e8' });
  await offer(ann, 'e2e4');
  while (world.server.modules.use('board').phase(WELL) === 'turn') await world.advance({ ticks: 1 });
  expect(await leave(ann)).toEqual({ ok: true });
  await world.advance({ ticks: 3 });
  expect([16, 17, 18, 31, 32, 33]).toContain(at(world, ann.self().id)?.x);
  expect(mismatches(world)).toEqual([]);
});

scenario('R27: once the match is over, nobody returns to it', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { bea } = await seated(world, { ann: 'e1', bea: 'd2', cal: 'e8' });
  bea.close();
  await world.advance(GONE);
  run(world, 'board:reset well_dispute');
  run(world, 'board:start well_dispute');
  const again = await world.bot('bea');
  await world.advance({ ticks: 2 });
  expect(board.seatedAt(again.self().id)).toBeUndefined();
});

scenario('R26, R27: a side that a late arrival has filled has no seat for a returning player', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  // Chalk has a king and a rook: two seats.
  const { bea } = await seated(world, { ann: 'e1', bea: 'a1', cal: 'e8' }, '4k3/pppp4/8/8/8/8/8/R3K3 w');
  const eve = await world.bot('eve');
  run(world, 'teleport eve 24 28');
  expect(await leave(bea)).toEqual({ ok: true });
  expect(await eve.intent('board:stepIn', { square: 'a1' })).toEqual({ ok: true });
  bea.close();
  await world.advance(GONE);
  const again = await world.bot('bea');
  await world.advance({ ticks: 2 });
  expect(board.seatedAt(again.self().id)).toBeUndefined();
  expect(at(world, eve.self().id)).toEqual(tileOf('a1'));
});

scenario('R28: a side whose players have all left forfeits at the start of its next turn', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann, cal, dot } = await seated(world, { ann: 'e2', cal: 'e7', dot: 'd7' });
  cal.close();
  expect(await leave(dot)).toEqual({ ok: true });
  await world.advance(GONE);
  expect(board.phase(WELL)).toBe('turn'); // it is still Chalk's turn
  await playMove(world, ann, 'e2e4');
  await world.advance({ ticks: 1 });
  expect(endOf(ann)).toEqual({ board: WELL, winner: 'chalk', how: 'abandoned', players: expect.any(Array), at: middle() });
  expect(said(ann, ...ENDINGS)).toEqual([hob('abandoned_side', { winner: 'Chalk', loser: 'Soot' })]);
});

scenario('R28: one benched player is enough to keep a side in the match', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann, dot } = await seated(world, { ann: 'e4', cal: 'd5', dot: 'e8' }, 'r3k3/pp6/8/3p4/4P3/8/PP6/R3K3 w');
  expect(await leave(dot)).toEqual({ ok: true });
  await playMove(world, ann, 'e4d5'); // Cal goes to the bench
  expect(board.phase(WELL)).toBe('turn');
});
