import type { Bot } from '@flagstone-engine/bots';
import { Name, Position } from '@flagstone-engine/sim';
import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { boardGame, greenOf, run } from '../board/testing.ts';
import { longGameContent, QUESTION } from './panel.ts';
import { Lectern, LongGameSchema, VILLAGE_FLAG, villageOf } from './shared.ts';
import { choose, gather, seenBy } from './testing.ts';
import longGame from '../../content/long_games/long_game.json' with { type: 'json' };

/** What the panel says to a character whose flag holds this. */
const panel = (flag: number) => longGameContent({ ...seenBy(villageOf(flag)), def: LongGameSchema.parse(longGame) });
const asked = (flag: number) => panel(flag).question;

scenario('R39: a character is asked for their village once, and the answer is kept', async (t) => {
  const world = await boardGame(t);
  const flag = (bot: Bot) => world.server.modules.use('flags').get(bot.self().id as never, VILLAGE_FLAG);
  const [una, ned] = (await world.bots('una', 'ned')) as [Bot, Bot];
  await gather(world, 'una', 'ned');
  expect(flag(una)).toBe(0);
  expect(asked(flag(una))?.text).toBe(QUESTION);
  expect(asked(flag(una))?.answers.map((a) => a.label)).toEqual(['Upper Cross', 'Nether Cross']);

  expect(await choose(una, 'upper_cross')).toEqual({ ok: true });
  expect(await choose(ned, 'nether_cross')).toEqual({ ok: true });
  expect([flag(una), flag(ned)]).toEqual([1, 2]);
  expect(world.server.modules.use('longgame').village(una.self().id)).toBe('upper_cross');
  expect(asked(flag(una))).toBeNull();
  expect(panel(2).you).toBe('You are of Nether Cross, and speak for Soot.');

  world.restart();
  const again = await world.bot('una');
  expect(flag(again)).toBe(1);
  expect(asked(flag(again))).toBeNull();
});

scenario('R39: a second choice is refused, and an admin can change it', async (t) => {
  const world = await boardGame(t);
  const una = await world.bot('una');
  const village = () => world.server.modules.use('longgame').village(una.self().id);
  await gather(world, 'una');
  await choose(una, 'upper_cross');
  for (const again of ['nether_cross', 'upper_cross'] as const)
    expect(await choose(una, again)).toMatchObject({ ok: false, code: 'village_chosen' });
  expect(village()).toBe('upper_cross');

  expect(run(world, 'longgame:village una nether_cross')).toBe('una is of Nether Cross.');
  expect(village()).toBe('nether_cross');
  expect(world.command('longgame:village una middle_cross').ok).toBe(false);
  expect(world.command('longgame:village nobody upper_cross').ok).toBe(false);
  expect(village()).toBe('nether_cross');
  run(world, 'longgame:village una none');
  expect(village()).toBeNull();
  expect(await choose(una, 'upper_cross')).toEqual({ ok: true });
});

scenario('R39: a village is chosen at the Long Game and nowhere else', async (t) => {
  const world = await boardGame(t);
  const una = await world.bot('una');
  expect(await choose(una, 'upper_cross')).toMatchObject({ ok: false, code: 'not_at_the_long_game' });
  // One step outside the enclosure's corner, and on it.
  run(world, 'teleport una 44 47');
  await world.advance({ ticks: 1 });
  expect(await choose(una, 'upper_cross')).toMatchObject({ ok: false, code: 'not_at_the_long_game' });
  run(world, 'teleport una 45 47');
  await world.advance({ ticks: 1 });
  expect(await una.intent('longgame:choose', { village: 'middle_cross' })).toMatchObject({ ok: false });
  expect(await choose(una, 'upper_cross')).toEqual({ ok: true });
});

scenario('each village has a lectern of two tiles, with its name once', async (t) => {
  const world = await boardGame(t);
  await world.advance({ ticks: 2 });
  const { entities } = greenOf(world);
  const lecterns = entities.with(Lectern).map((id) => {
    const { x, y } = entities.get(id, Position) ?? {};
    return [x, y, entities.get(id, Lectern)?.village, entities.get(id, Name)?.name];
  });
  expect(lecterns).toEqual([
    [54, 45, 'upper_cross', 'Upper Cross'],
    [55, 45, 'upper_cross', undefined],
    [54, 32, 'nether_cross', 'Nether Cross'],
    [55, 32, 'nether_cross', undefined],
  ]);
  const una = await world.bot('una');
  run(world, 'teleport una 54 46');
  await world.advance({ ticks: 1 });
  expect(await una.step('north')).toMatchObject({ ok: false, code: 'occupied' });
});

test('any other number in the flag is no village', () => {
  expect([0, 1, 2, 3].map(villageOf)).toEqual([null, 'upper_cross', 'nether_cross', null]);
});
