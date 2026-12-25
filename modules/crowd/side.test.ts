import type { Bot } from '@flagstone-engine/bots';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { boardGame, offer, onBench, at, run, seated } from '../board/testing.ts';
import { SIDE_CHANNEL } from './shared.ts';

const heard = (bot: Bot) => bot.heard().filter((l) => l.channel === SIDE_CHANNEL).map((l) => `${l.from}: ${l.text}`);

scenario('R30: a line to the side reaches that side of that match, bench included, and nobody else', async (t) => {
  const world = await boardGame(t, { second: true });
  // Ben is a chalk pawn that Sid takes, so he is on the bench.
  const { ann, ben, sid } = await seated(world, { ann: 'e1', ben: 'e4', sid: 'd5' }, '4k3/8/8/3p4/4P3/8/8/4K3 b');
  const [eve, zoe, yan] = await world.bots('eve', 'zoe', 'yan');
  run(world, 'teleport eve 17 20');
  // Zoe and Yan play at the second board: its e1 and e8.
  run(world, 'teleport zoe 83 24');
  run(world, 'teleport yan 83 17');
  await world.advance({ ticks: 1 });
  run(world, 'board:start hedge_dispute');
  await world.advance({ seconds: 3 });
  await offer(sid, 'd5e4');
  await world.advance({ ticks: 2 });
  expect(onBench('chalk', at(world, ben.self().id))).toBe(true);

  expect(await ann.say('knight, not bishop', SIDE_CHANNEL)).toEqual({ ok: true });
  expect(await ben.say('agreed', SIDE_CHANNEL)).toEqual({ ok: true });
  expect(await sid.say('they are up to something', SIDE_CHANNEL)).toEqual({ ok: true });
  expect(await zoe?.say('quiet here', SIDE_CHANNEL)).toEqual({ ok: true });
  await world.advance({ ticks: 1 });
  for (const bot of [ann, ben]) expect(heard(bot)).toEqual(['ann: knight, not bishop', 'ben: agreed']);
  expect(heard(sid)).toEqual(['sid: they are up to something']);
  expect(heard(zoe as Bot)).toEqual(['zoe: quiet here']);
  for (const bot of [eve, yan]) expect(heard(bot as Bot)).toEqual([]);
});

scenario('R30: someone who is not seated cannot write to a side, before, during or after a match', async (t) => {
  const world = await boardGame(t);
  const eve = await world.bot('eve');
  const refused = { ok: false, code: 'not_seated' };
  run(world, 'teleport eve 21 27');
  await world.advance({ ticks: 1 });
  expect(await eve.say('let me in', SIDE_CHANNEL)).toEqual(refused);
  const { ann } = await seated(world, { ann: 'e2', sid: 'e7' });
  // Standing on Chalk's bench is not being seated.
  expect(await eve.say('let me in', SIDE_CHANNEL)).toEqual(refused);
  run(world, 'board:reset well_dispute');
  expect(await ann.say('hello?', SIDE_CHANNEL)).toEqual(refused);
  expect(heard(ann)).toEqual([]);
});
