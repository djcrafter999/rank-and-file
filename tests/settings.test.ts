import { fileURLToPath } from 'node:url';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';

const game = fileURLToPath(new URL('..', import.meta.url));

scenario('a player walks straight, never diagonally', async (t) => {
  const world = await t.startGame(game);
  const alice = await world.bot('alice');
  const { x, y } = alice.self();
  expect(await alice.step('northeast')).toEqual({ ok: false, code: 'diagonal_not_allowed' });
  await world.advance({ ticks: 10 });
  expect(alice.self()).toMatchObject({ x, y });
  expect(await alice.step('north')).toMatchObject({ ok: true });
  await world.advance({ ticks: 10 });
  expect(alice.self()).toMatchObject({ x, y: y - 1 });
});

scenario('local speech reaches 14 tiles and no further', async (t) => {
  const world = await t.startGame(game);
  const speaker = await world.bot('speaker');
  const near = await world.bot('near');
  const far = await world.bot('far');
  for (const [name, x] of [['speaker', 40], ['near', 54], ['far', 55]] as const)
    expect(world.command(`teleport ${name} ${x} 60`)).toMatchObject({ ok: true });
  await world.advance({ ticks: 2 });
  expect([speaker.self().x, near.self().x, far.self().x]).toEqual([40, 54, 55]);
  expect(await speaker.say('not the bishop!')).toEqual({ ok: true });
  await world.advance({ ticks: 2 });
  expect(near.heard()).toContainEqual({ channel: 'local', from: 'speaker', text: 'not the bishop!' });
  expect(far.heard()).toEqual([]);
});
