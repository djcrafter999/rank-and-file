import type { Bot } from '@flagstone-engine/bots';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { clientOf } from '../modules/board/drawing.ts';
import { CrowdConfigSchema } from '../modules/crowd/shared.ts';
import { at, boardGame, configOf, FLOOR, FORCED, onBench, playMove, RULES, run, seated, tileOf } from '../modules/board/testing.ts';

/** How many times the server had a bot's browser play the tick. */
const ticks = (bot: Bot): number =>
  bot.events().filter((e) => e.name === 'audio:play' && (e.data as { id: string }).id === 'rank-and-file:tick').length;
const heard = (bot: Bot, event: string): number => bot.events().filter((e) => e.name === event).length;

scenario('the last ten seconds tick for the side to move, on the board and on the bench, and for nobody else', async (t) => {
  const world = await boardGame(t);
  const eve = await world.bot('eve');
  run(world, 'teleport eve 32 20');
  const { ann, bea, sid } = await seated(world, { ann: 'e4', bea: 'd1', sid: 'e8' }, '4k3/8/8/3p4/4P3/8/P6P/3QK3 b');
  await world.advance(FLOOR);
  // Ann is taken and goes to the bench.
  await playMove(world, sid, 'd5e4');
  await world.advance({ ticks: 1 });
  expect(onBench('chalk', at(world, ann.self().id))).toBe(true);
  const before = ticks(sid);

  await world.advance({ ms: RULES.well.clockMs - 11_000 });
  expect([ann, bea].map(ticks)).toEqual([0, 0]);
  await world.advance({ seconds: 5 });
  const early = ticks(ann);
  expect(early).toBeGreaterThanOrEqual(3);
  // A point of order stops it, and it is heard again near the new end.
  expect(await bea.intent('crowd:pointOfOrder', {})).toEqual({ ok: true });
  await world.advance({ seconds: 3 });
  expect(ticks(ann)).toBe(early);
  await world.advance({ ms: CrowdConfigSchema.parse(configOf('crowd')).pointOfOrderMs + 5000 });
  expect(ticks(ann)).toBe(early + 10);
  expect(ticks(bea)).toBe(early + 10);
  expect([sid, eve].map(ticks)).toEqual([before, 0]);
});

scenario('a call made right chimes for its caller only, and a move that plays itself does not tick', async (t) => {
  const world = await boardGame(t);
  const eve = await world.bot('eve');
  run(world, 'teleport eve 32 20');
  const { ann, bea, sid } = await seated(world, { ann: 'g1', bea: 'a1', sid: 'h8' }, '7k/8/8/8/8/8/8/K5R1 b');
  await world.advance({ ticks: 2 });
  // The king has only h7 to go to.
  expect(await ann.intent('crowd:call', { square: 'h8' })).toEqual({ ok: true });
  await world.advance(FORCED);
  expect(at(world, sid.self().id)).toEqual(tileOf('h7'));
  expect(heard(ann, 'crowd:calledIt')).toBe(1);
  expect([bea, sid, eve].map((bot) => heard(bot, 'crowd:calledIt'))).toEqual([0, 0, 0]);
  expect([ann, bea, sid, eve].map(ticks)).toEqual([0, 0, 0, 0]);
});

scenario('on the green the tune loops as music and the birds as a sound of the place, and a knock is louder than both', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'e2', sid: 'e7' });
  const played: { file: string; channel: string; gain: number; loop: boolean }[] = [];
  const client = clientOf(ann, {
    speaker: {
      unlocked: true,
      unlock: () => {},
      preload: () => {},
      setVolume: () => {},
      play: (url, { channel, gain, loop }) => {
        const sound = { file: url.replace(/^.*\/|\?.*$/g, ''), channel, gain, loop };
        played.push(sound);
        return { ended: false, stop: () => {}, setGain: (to) => void (sound.gain = to) };
      },
    },
  });
  client.frame(0);
  expect(played).toEqual([
    { file: 'green_afternoon.ogg', channel: 'music', gain: 0.55, loop: true },
    { file: 'birdsong.ogg', channel: 'ambient', gain: 0.4, loop: true },
  ]);
  // Each starts once, however often the browser draws.
  client.frame(16);
  expect(played).toHaveLength(2);
  await world.advance({ ticks: 5 });

  const seen = ann.received.length;
  await playMove(world, ann, 'e2e4');
  await world.advance({ ticks: 1 });
  for (const message of ann.received.slice(seen)) client.receive(message);
  const [knock, ...others] = played.slice(2);
  expect(others).toEqual([]);
  expect(knock).toMatchObject({ file: 'knock.ogg', channel: 'effects', loop: false });
  // On top of this, the player's music slider starts at 0.4 and the effects' at 1.
  expect(knock?.gain).toBeGreaterThan(0.55);
});
