import type { EntityId } from '@flagstone-engine/schema';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { at, boardGame, greenOf, place, run, tileOf, WELL } from './testing.ts';

const onStands = (p: { x: number; y: number } | undefined): boolean =>
  p !== undefined && [16, 17, 18, 31, 32, 33].includes(p.x) && p.y >= 16 && p.y <= 25;

scenario('R4: a piece cannot walk, by key or by click, but can talk', async (t) => {
  const world = await boardGame(t);
  const alice = await world.bot('alice');
  await place(world, { alice: 'd4' });
  run(world, 'board:set well_dispute 4k3/8/8/8/3P4/8/8/4K3 w');
  // She is already walking off when the match starts.
  expect(await alice.intent('core:moveTo', { x: 24, y: 26, floor: 0 })).toEqual({ ok: true });
  run(world, 'board:start well_dispute');
  await world.advance({ ticks: 10 });
  expect(at(world, alice.self().id)).toEqual(tileOf('d4'));
  for (let i = 0; i < 5; i++) {
    for (const dir of ['north', 'east', 'south', 'west'] as const)
      expect(await alice.step(dir)).toEqual({ ok: false, code: 'seated' });
    expect(await alice.intent('core:moveTo', { x: 24, y: 21, floor: 0 })).toEqual({ ok: false, code: 'seated' });
    await world.advance({ seconds: 2 });
    expect(at(world, alice.self().id)).toEqual(tileOf('d4'));
  }
  expect(await alice.say('not the bishop!')).toEqual({ ok: true });
  run(world, 'board:reset well_dispute');
  expect(await alice.step('north')).toEqual({ ok: true });
});

scenario('R4: a piece an admin moves off its square is put back within a second', async (t) => {
  const world = await boardGame(t);
  const alice = await world.bot('alice');
  await place(world, { alice: 'e2' });
  run(world, 'board:start well_dispute');
  run(world, 'teleport alice 40 40');
  await world.advance({ ticks: 21 });
  expect(at(world, alice.self().id)).toEqual(tileOf('e2'));
});

scenario('R5: the gates shut for the match and open after it', async (t) => {
  const world = await boardGame(t);
  const bob = await world.bot('bob');
  world.command('teleport bob 24 27');
  await world.advance({ ticks: 1 });
  run(world, 'board:start well_dispute');
  expect(await bob.moveTo(24, 21)).toEqual({ ok: false, code: 'no_path' });
  const gates = [
    [24, 16],
    [25, 16],
    [24, 25],
    [25, 25],
  ] as const;
  const shut = () => gates.map(([x, y]) => greenOf(world).grid.blocksMove(x, y, 0));
  expect(shut()).toEqual([true, true, true, true]);
  run(world, 'board:reset well_dispute');
  expect(shut()).toEqual([false, false, false, false]);
  expect(await bob.moveTo(24, 21)).toEqual({ ok: true });
});

scenario('R5: a stray inside the rope is on the stands within a second', async (t) => {
  const world = await boardGame(t);
  const [bob, cal] = await world.bots('bob', 'cal');
  if (!bob || !cal) throw new Error('no bots');
  // Cal is in the middle of a step onto a gate as it shuts.
  world.command('teleport cal 24 26');
  await world.advance({ ticks: 1 });
  await cal.intent('core:step', { dir: 'north' });
  run(world, 'board:start well_dispute');
  world.command('teleport bob 24 21');
  await world.advance({ ticks: 21 });
  expect(onStands(at(world, bob.self().id))).toBe(true);
  expect(onStands(at(world, cal.self().id))).toBe(true);
  expect(at(world, bob.self().id)).not.toEqual(at(world, cal.self().id));
});

scenario('R5: a player who logs in on a square of a match is moved to the stands', async (t) => {
  const world = await boardGame(t);
  const first = await world.bot('bob');
  await place(world, { bob: 'd5' });
  const before = first.self().id;
  first.close();
  await world.advance({ seconds: 11 });
  expect(greenOf(world).entities.exists(before as EntityId)).toBe(false);
  run(world, 'board:start well_dispute');
  const bob = await world.bot('bob');
  await world.advance({ ticks: 2 });
  expect(onStands(at(world, bob.self().id))).toBe(true);
  expect(world.server.modules.use('board').seatedAt(bob.self().id)).toBeUndefined();
  expect(world.server.modules.use('board').phase(WELL)).toBe('turn');
});
