import type { Bot } from '@flagstone-engine/bots';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { BoardState, Seat } from '../board/shared.ts';
import { boardGame, configOf, FLOOR, offer, playMove, RULES, run, seated, ticksOf } from '../board/testing.ts';
import { boardView } from '../board/view.ts';
import { orderNote } from './notes.ts';
import { CrowdConfigSchema, Mine } from './shared.ts';

const raise = (bot: Bot) => bot.intent('crowd:pointOfOrder', {});
const OKAY = { ok: true };
const refused = (code: string) => ({ ok: false, code });
const note = (bot: Bot) => {
  const state = bot.entities().map((e) => e.get(BoardState)).find((s) => s !== undefined);
  const view = state === undefined ? null : boardView(state);
  const side = bot.self().get(Seat)?.side;
  return orderNote(bot.self().get(Mine), view === null || side == null ? null : { view, side }, 10_000);
};
const FREE = 'Need time? Press P for 10 more seconds, once a match.';
/** The tick the running clock ends at, as players are told. */
const endsAt = (bot: Bot) => (bot.entities().map((e) => e.get(BoardState)).find((s) => s !== undefined)?.endsAt ?? 0) / 50;
const phase = (world: TestWorld) => world.server.modules.use('board').phase('rank-and-file:well_dispute');

scenario('R32: a point of order two seconds before the end adds its time to the turn', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, sid } = await seated(world, { ann: 'e2', bea: 'd2', sid: 'e7' });
  const start = world.tick;
  const whole = ticksOf(RULES.well.clockMs);
  const longer = whole + ticksOf(CrowdConfigSchema.parse(configOf('crowd')).pointOfOrderMs);
  await world.advance({ ticks: whole - 40 });
  expect(endsAt(ann) - start).toBe(whole);
  expect(note(ann)).toBe(FREE);
  // It can't be raised on the other side's turn, so nothing is said of it there.
  expect(note(sid)).toBe('');
  expect(await raise(ann)).toEqual(OKAY);
  expect(endsAt(ann) - start).toBe(longer);
  await world.advance({ ticks: 1 });
  expect(note(ann)).toBe('Point of order: spent');
  expect(note(bea)).toBe(FREE);
  expect(sid.events().filter((e) => e.name === 'crowd:orderRaised').map((e) => e.data)).toEqual([
    { board: 'rank-and-file:well_dispute', side: 'chalk', player: ann.self().id },
  ]);
  // One back of two is no majority, so the clock decides, and only at the new end.
  await offer(ann, 'e2e4');
  while (phase(world) === 'turn') await world.advance({ ticks: 1 });
  expect(world.tick - start).toBe(longer);
});

scenario('R32: one point of order a turn, one a player, and only for the seated on their own turn', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, sid } = await seated(world, { ann: 'e2', bea: 'd2', sid: 'e7' });
  const eve = await world.bot('eve');
  expect(await raise(sid)).toEqual(refused('not_your_turn'));
  expect(await raise(eve)).toEqual(refused('not_seated'));
  expect(await raise(ann)).toEqual(OKAY);
  expect(await raise(bea)).toEqual(refused('order_taken'));
  const before = endsAt(ann);
  await world.advance({ ticks: 1 });
  expect(endsAt(ann)).toBe(before);
  // Bea keeps the one that was refused.
  await world.advance(FLOOR);
  await offer(ann, 'e2e4');
  await bea.intent('board:back', { offer: 1 });
  while (phase(world) !== 'playing') await world.advance({ ticks: 1 });
  expect(await raise(bea)).toEqual(refused('move_being_played'));
  while (phase(world) === 'playing') await world.advance({ ticks: 1 });
  await world.advance(FLOOR);
  await playMove(world, sid, 'e7e5');
  expect(await raise(ann)).toEqual(refused('order_spent'));
  expect(await raise(bea)).toEqual(OKAY);
});

scenario('R32: leaving and coming back gives no second point of order, and a new match does', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'e2', bea: 'd2', sid: 'e7' });
  expect(await raise(ann)).toEqual(OKAY);
  ann.close();
  await world.advance({ seconds: 11 });
  const again = await world.bot('ann');
  await world.advance({ ticks: 2 });
  expect(await raise(again)).toEqual(refused('order_spent'));
  // Everyone still stands on their squares after a reset.
  const next = await boardGame(t);
  const bots = await seated(next, { ann: 'e2', sid: 'e7' });
  expect(await raise(bots.ann)).toEqual(OKAY);
  run(next, 'board:reset well_dispute');
  run(next, 'board:start well_dispute');
  expect(await raise(bots.ann)).toEqual(OKAY);
});

scenario('R13, R32: a forced move does not wait for a point of order', async (t) => {
  const world = await boardGame(t);
  // Soot's king in the corner has one move, to b8.
  const { sid } = await seated(world, { ann: 'c1', sid: 'a8' }, 'k7/7R/8/8/8/8/8/2K5 b');
  await world.advance({ ticks: 1 });
  expect(await raise(sid)).toEqual(refused('forced_move'));
});
