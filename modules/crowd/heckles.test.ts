import type { Bot } from '@flagstone-engine/bots';
import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { boardGame, configOf, run, ticksOf } from '../board/testing.ts';
import { CrowdConfigSchema, heckleText } from './shared.ts';

const heckle = (bot: Bot, name: string) => bot.intent('crowd:heckle', { heckle: `rank-and-file:heckle_${name}` });
const heard = (bot: Bot) => bot.heard().filter((l) => l.channel === 'local').map((l) => `${l.from}: ${l.text}`);
const OKAY = { ok: true };

scenario('R31: a heckle from the stands carries to the far bench, and not to the crossroads', async (t) => {
  const world = await boardGame(t);
  const [eve, ben, cos] = await world.bots('eve', 'ben', 'cos');
  run(world, 'teleport eve 17 16'); // the west stands, at the north end
  run(world, 'teleport ben 28 28'); // the far corner of Chalk's bench
  run(world, 'teleport cos 56 67');
  await world.advance({ ticks: 1 });
  expect(await heckle(eve as Bot, 'whose_idea')).toEqual(OKAY);
  await world.advance({ ticks: 1 });
  for (const bot of [eve, ben]) expect(heard(bot as Bot)).toEqual(['eve: Whose idea was that?']);
  expect(heard(cos as Bot)).toEqual([]);
});

scenario('R31: a player waits between heckles, and others do not wait for them', async (t) => {
  const world = await boardGame(t);
  const [eve, ben] = (await world.bots('eve', 'ben')) as [Bot, Bot];
  run(world, 'teleport eve 17 20');
  run(world, 'teleport ben 18 20');
  await world.advance({ ticks: 1 });
  expect(await heckle(eve, 'push')).toEqual(OKAY);
  const first = world.tick;
  const gap = ticksOf(CrowdConfigSchema.parse(configOf('crowd')).heckleGapMs);
  // The intent is handled in the tick after it is sent.
  await world.advance({ ticks: gap - 21 });
  expect(await heckle(eve, 'shame')).toEqual({ ok: false, code: 'too_soon' });
  expect(world.tick - first).toBe(gap - 20);
  expect(await heckle(ben, 'shame')).toEqual(OKAY);
  await world.advance({ ticks: 17 });
  expect(await heckle(eve, 'huzzah')).toEqual({ ok: false, code: 'too_soon' });
  expect(world.tick - first).toBe(gap - 1);
  expect(await heckle(eve, 'huzzah')).toEqual(OKAY);
  expect(world.tick - first).toBe(gap);
  await world.advance({ ticks: 1 });
  expect(heard(ben)).toEqual(['eve: Push!', 'ben: Shame!', 'eve: Huzzah!']);
});

scenario('R31: a heckle outside every enclosure, or one that is not on the list, is refused', async (t) => {
  const world = await boardGame(t);
  const eve = await world.bot('eve');
  expect(await heckle(eve, 'push')).toEqual({ ok: false, code: 'not_at_a_board' });
  // The enclosure's south-east corner, and one tile past it.
  run(world, 'teleport eve 35 29');
  await world.advance({ ticks: 1 });
  expect(await heckle(eve, 'push')).toEqual({ ok: false, code: 'not_at_a_board' });
  run(world, 'teleport eve 34 29');
  await world.advance({ ticks: 1 });
  expect(await heckle(eve, 'buy_my_hats')).toEqual({ ok: false, code: 'no_such_heckle' });
  expect(await heckle(eve, 'push')).toEqual(OKAY);
});

scenario('R31: the game has eight heckles, on F1 to F8', async (t) => {
  const world = await boardGame(t);
  const heckles = [...(world.project.content.get('heckles')?.values() ?? [])].map((e) => e.value as { key: string; text: string });
  expect(Object.fromEntries(heckles.map((h) => [h.key, h.text]))).toEqual({
    F1: 'Push!',
    F2: 'Hold the line!',
    F3: 'Not me!',
    F4: 'Take it! Take it!',
    F5: 'Mind the bishop!',
    F6: 'Shame!',
    F7: 'Huzzah!',
    F8: 'Whose idea was that?',
  });
});

test('R31: a small board has no bishops to mind', () => {
  const mind = { key: 'F5', text: 'Mind the bishop!', smallBoardText: 'Mind the knight!' } as const;
  expect(heckleText(mind, 8)).toBe('Mind the bishop!');
  expect(heckleText(mind, 6)).toBe('Mind the knight!');
  expect(heckleText({ key: 'F1', text: 'Push!' }, 6)).toBe('Push!');
});
