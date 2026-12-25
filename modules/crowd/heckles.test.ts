import { readFile } from 'node:fs/promises';
import type { Bot } from '@flagstone-engine/bots';
import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { boardGame, configOf, run, ticksOf } from '../board/testing.ts';
import { BOARD_KEYS } from '../board/welcome-panel.ts';
import { WheelKeys } from './heckle-wheel.ts';
import { CROWD_KEYS } from './keys.ts';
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

scenario('R31: the wheel heckles with G and a number, no function key needed, and the wait still holds', async (t) => {
  const world = await boardGame(t);
  const [eve, ben] = (await world.bots('eve', 'ben')) as [Bot, Bot];
  run(world, 'teleport eve 17 20');
  run(world, 'teleport ben 18 20');
  await world.advance({ ticks: 1 });
  // In the order of the browser: F1 first.
  const ids = [...(world.project.content.get('heckles') ?? [])]
    .sort(([, a], [, b]) => (a.value as { key: string }).key.localeCompare((b.value as { key: string }).key))
    .map(([id]) => id);
  const answers: unknown[] = [];
  const wheel = new WheelKeys(ids, (id) => void eve.intent('crowd:heckle', { heckle: id }).then((r) => answers.push(r)));
  const press = async (...codes: string[]) => {
    const taken = codes.map((code) => wheel.press(code));
    await world.advance({ ticks: 2 });
    return taken;
  };
  // Closed, it leaves the numbers to the offers.
  expect(await press('Digit8')).toEqual([false]);
  expect(await press('KeyG', 'Digit8')).toEqual([true, true]);
  expect(wheel.open).toBe(false);
  expect(await press('KeyG', 'Numpad7')).toEqual([true, true]);
  expect(answers).toEqual([OKAY, { ok: false, code: 'too_soon' }]);
  await world.advance({ seconds: 3 });
  // Escape, G or a number with no heckle puts it away, and any other key does what it always does.
  expect(await press('KeyG', 'Escape', 'KeyG', 'KeyG', 'KeyG', 'Digit9', 'KeyG', 'KeyW')).toEqual([true, true, true, true, true, true, true, false]);
  expect(answers).toHaveLength(2);
  await press('KeyG', 'Digit7');
  expect(heard(ben)).toEqual(['eve: Whose idea was that?', 'eve: Huzzah!']);
});

test('the welcome panel lists every key of the design', async () => {
  const design = await readFile(new URL('../../docs/design.md', import.meta.url), 'utf8');
  const table = design.slice(design.indexOf('## UI and controls'), design.indexOf('On screen: a board overlay'));
  const inputs = [...table.matchAll(/^\| ([^|]+) \|/gm)].map(([, input = '']) => input).filter((i) => !/^(Input|-+|Click .*)$/.test(i));
  const keys = inputs.map((i) => i.replace(/^Keys /, '').replace(/,.*/, ''));
  expect(keys).toHaveLength(10);
  expect([...BOARD_KEYS, ...CROWD_KEYS].map((k) => k.key).sort()).toEqual(keys.sort());
});

test('R31: a small board has no bishops to mind', () => {
  const mind = { key: 'F5', text: 'Mind the bishop!', smallBoardText: 'Mind the knight!' } as const;
  expect(heckleText(mind, 8)).toBe('Mind the bishop!');
  expect(heckleText(mind, 6)).toBe('Mind the knight!');
  expect(heckleText({ key: 'F1', text: 'Push!' }, 6)).toBe('Push!');
});
