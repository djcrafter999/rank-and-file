import type { Bot } from '@flagstone-engine/bots';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { at, boardGame, mismatches, offer, run, seated, sideTile, WELL } from './testing.ts';

const stepIn = (bot: Bot, square: string) => bot.intent('board:stepIn', { square });
const seatOf = (world: TestWorld, bot: Bot) => world.server.modules.use('board').seatedAt(bot.self().id);

scenario('R27: a moderator unseats a player, whose piece is a statue a tick later and who gets no seat again in that match', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann, bea } = await seated(world, { ann: 'e1', bea: 'd2', cal: 'e8' });
  const mod = await world.bot('mod', { token: world.tokenFor('mod', 'moderator') });
  const id = bea.self().id;
  expect(await mod.command('board:unseat Bea')).toMatchObject({ ok: true });
  await world.advance({ ticks: 1 });
  expect(board.pieceOn(WELL, 'd2')).toBeDefined();
  expect(board.pieceOn(WELL, 'd2')).not.toBe(id);
  expect(mismatches(world)).toEqual([]);
  expect(seatOf(world, bea)).toBeUndefined();
  expect([16, 17, 18, 31, 32, 33]).toContain(at(world, id)?.x);
  expect(bea.heard().map((l) => l.text)).toContain('A moderator has taken you out of this match at The Well Dispute. You may join the next one.');
  // The side still moves the statue.
  expect(await offer(bea, 'd2d4')).toEqual({ ok: false, code: 'not_seated' });
  expect(await offer(ann, 'd2d4')).toEqual({ ok: true });

  // Not from the bench, and not by logging out and in again.
  const bench = sideTile(WELL, 'chalk', 0);
  run(world, `teleport bea ${bench.x} ${bench.y}`);
  await world.advance({ ticks: 1 });
  while (board.phase(WELL) !== 'turn') await world.advance({ ticks: 1 });
  expect(await stepIn(bea, 'a2')).toEqual({ ok: false, code: 'unseated' });
  bea.close();
  await world.advance({ seconds: 11 });
  const again = await world.bot('bea');
  await world.advance({ ticks: 2 });
  expect(seatOf(world, again)).toBeUndefined();
  while (board.phase(WELL) !== 'turn') await world.advance({ ticks: 1 });
  expect(await stepIn(again, 'a2')).toEqual({ ok: false, code: 'unseated' });

  // The next match is open to them.
  run(world, 'board:reset well_dispute');
  run(world, 'board:start well_dispute');
  await world.advance({ ticks: 1 });
  expect(await stepIn(again, 'a2')).toEqual({ ok: true });
  expect(seatOf(world, again)).toBe(WELL);
});

scenario('R27: someone who left by themselves still comes back to their bench', async (t) => {
  const world = await boardGame(t);
  const { bea } = await seated(world, { ann: 'e1', bea: 'd2', cal: 'e8' });
  bea.close();
  await world.advance({ seconds: 11 });
  const again = await world.bot('bea');
  await world.advance({ ticks: 2 });
  expect(seatOf(world, again)).toBe(WELL);
});

scenario('board:unseat reaches someone who has just dropped out, so they do not come back to a seat', async (t) => {
  const world = await boardGame(t);
  const { bea } = await seated(world, { ann: 'e1', bea: 'd2', cal: 'e8' });
  bea.close();
  await world.advance({ seconds: 2 });
  run(world, 'board:unseat bea');
  await world.advance({ ticks: 1 });
  expect(mismatches(world)).toEqual([]);
  const again = await world.bot('bea');
  await world.advance({ ticks: 2 });
  expect(seatOf(world, again)).toBeUndefined();
});

scenario('a plain player is refused board:unseat, and a name nobody in a match has does nothing', async (t) => {
  const world = await boardGame(t);
  const { ann, bea } = await seated(world, { ann: 'e1', bea: 'd2', cal: 'e8' });
  expect((await ann.command('board:unseat bea')).ok).toBe(false);
  expect(seatOf(world, bea)).toBe(WELL);
  await world.bot('eve');
  for (const line of ['board:unseat eve', 'board:unseat nobody', 'board:unseat']) expect(world.command(line).ok, line).toBe(false);
});
