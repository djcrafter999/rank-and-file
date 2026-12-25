import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { boardGame, run } from '../board/testing.ts';
import { GAME_KEY } from './run.ts';
import { back, LONG_TURN, offer, restartOn, villagers, wrongStatues } from './testing.ts';

/** All of the game that must survive. */
const state = (world: TestWorld) => {
  const game = world.server.modules.use('longgame');
  return { position: game.position(), ticksLeft: game.ticksLeft(), offers: game.offers() };
};

scenario('R38: a restart 10 minutes before the end of a turn keeps the position, the clock, both offers and all five backs', async (t) => {
  const world = await boardGame(t);
  restartOn(world, { moves: ['e2e4', 'e7e5'], ticksLeft: 12_400 });
  const people = await villagers(world, { una: 'upper_cross', ulf: 'upper_cross', uma: 'upper_cross', ugo: 'upper_cross', uli: 'upper_cross' });
  await offer(people.una, 'g1f3');
  await offer(people.ulf, 'f1c4');
  await back(people.uma, 1);
  await back(people.ugo, 1);
  await back(people.uli, 2);
  await world.advance({ ticks: 400 - world.tick });
  const before = state(world);
  expect(before).toEqual({
    position: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2',
    ticksLeft: 12_000,
    offers: [
      { number: 1, from: 'g1', to: 'f3', by: 'una', backs: 3 },
      { number: 2, from: 'f1', to: 'c4', by: 'ulf', backs: 2 },
    ],
  });

  world.restart();
  expect(state(world)).toEqual(before);
  await world.advance({ ticks: 1 });
  expect(wrongStatues(world)).toEqual([]);
  expect(state(world).ticksLeft).toBe(11_999);

  // The backs are still theirs: Uma moves hers, and Una has one offer left.
  const uma = await world.bot('uma');
  const una = await world.bot('una');
  run(world, 'teleport uma 54 46');
  run(world, 'teleport una 55 46');
  await world.advance({ ticks: 1 });
  expect(await back(uma, 2)).toEqual({ ok: true });
  expect(await offer(una, 'd2d4')).toEqual({ ok: true });
  expect(await offer(una, 'a2a4')).toMatchObject({ code: 'offers_spent' });
  expect(state(world).offers.map((o) => o.backs)).toEqual([1, 3, 1]);

  // The turn ends when it would have.
  await world.advance({ ticks: 11_999 - world.tick });
  expect(state(world).offers).toHaveLength(3);
  await world.advance({ ticks: 1 });
  expect(state(world)).toMatchObject({ position: expect.stringContaining('/2B1P3/'), ticksLeft: LONG_TURN, offers: [] });
}, 60_000);

scenario('R38: the game is written at most once a second, and a restart loses no more than that', async (t) => {
  const world = await boardGame(t);
  const writes: number[] = [];
  const set = world.storage.kvSet.bind(world.storage);
  world.storage.kvSet = (module, key, value) => {
    if (module === 'longgame' && key === GAME_KEY) writes.push(world.tick);
    set(module, key, value);
  };
  await world.advance({ ticks: 95 });
  expect(writes).toHaveLength(4);
  for (const [i, tick] of writes.entries()) if (i > 0) expect(tick - (writes[i - 1] ?? 0)).toBeGreaterThanOrEqual(20);
  const { ticksLeft } = state(world);
  world.restart();
  const lost = state(world).ticksLeft - ticksLeft;
  expect(lost).toBeGreaterThanOrEqual(0);
  expect(lost).toBeLessThan(20);
});
