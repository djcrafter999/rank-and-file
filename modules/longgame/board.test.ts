import type { EntityId } from '@flagstone-engine/schema';
import { Blocker, Position, Sprite } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { at, boardGame, greenOf, LONG_GAME as ANCHOR, longGameStatues, run } from '../board/testing.ts';
import { SMALL_START, START } from '../chess/rules.ts';
import { restartOn, tileAt, tileOf, wrongStatues } from './testing.ts';

const inside = (p: { x: number; y: number } | undefined) =>
  p !== undefined && p.x >= ANCHOR.x && p.x <= ANCHOR.x + 9 && p.y >= ANCHOR.y && p.y <= ANCHOR.y + 9;
const longGame = (world: TestWorld) => world.server.modules.use('longgame');

scenario('R38: 32 statues stand on the starting squares at boot', async (t) => {
  const world = await boardGame(t);
  await world.advance({ ticks: 1 });
  expect(longGame(world).position()).toBe(START);
  expect(longGameStatues(world)).toHaveLength(32);
  expect(wrongStatues(world)).toEqual([]);
  // a1 is the south-west corner, and the white king stands on e1.
  expect(tileOf('a1')).toEqual({ x: 51, y: 42 });
  const king = longGame(world).pieceOn('e1');
  expect(at(world, king ?? 0)).toEqual({ x: 55, y: 42 });
  expect(greenOf(world).entities.get(king as EntityId, Sprite)).toMatchObject({ spriteId: 'rank-and-file:statue_chalk', animation: 'king' });
  expect(greenOf(world).entities.has(king as EntityId, Blocker)).toBe(true);
});

scenario('R38: a saved game stands on the board again at boot, and one that does not read is replaced', async (t) => {
  const world = await boardGame(t);
  restartOn(world, { moves: ['e2e4', 'd7d5', 'e4d5'] });
  await world.advance({ ticks: 1 });
  expect(longGame(world).position()).toBe('rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2');
  expect(longGameStatues(world)).toHaveLength(31);
  expect(wrongStatues(world)).toEqual([]);

  const offer = { move: 'e2e4', by: '1', byName: 'una' };
  for (const broken of [
    { moves: ['e2e5'] },
    { start: 'nonsense' },
    { start: SMALL_START },
    { offers: [{ ...offer, move: 'e7e5' }] },
    { offers: [offer], backs: { 1: 2 } },
    { ticksLeft: -1 },
  ]) {
    restartOn(world, broken);
    await world.advance({ ticks: 1 });
    expect(longGame(world).position()).toBe(START);
    expect(wrongStatues(world)).toEqual([]);
  }
});

scenario('R38: the rope has no gate, and no way leads inside', async (t) => {
  const world = await boardGame(t);
  const green = greenOf(world);
  for (let x = 0; x <= 9; x++)
    for (let y = 0; y <= 9; y++) {
      const { x: mx, y: my } = tileAt(x, y);
      expect(green.grid.blocksMove(mx, my, 0), `${mx},${my}`).toBe(true);
    }
  const una = await world.bot('una');
  run(world, 'teleport una 54 44');
  await world.advance({ ticks: 1 });
  expect(await una.step('north')).toMatchObject({ ok: false, code: 'blocked' });
  expect(await una.moveTo(54, 38)).toMatchObject({ ok: false, code: 'blocked' });
});

scenario('R38, R5: whoever is put inside the rope is in the stands within a second', async (t) => {
  const world = await boardGame(t);
  const [una, ned] = await world.bots('una', 'ned');
  run(world, 'teleport una 54 38');
  await world.advance({ seconds: 1 });
  expect(inside(at(world, una?.self().id ?? 0))).toBe(false);
  // The engine itself puts nobody on a blocked tile, so set them there.
  const { entities } = greenOf(world);
  for (const [bot, x] of [[una, 53], [ned, 54]] as const) {
    const id = bot?.self().id as EntityId;
    const p = entities.get(id, Position);
    if (p !== undefined) entities.set(id, Position, { ...p, x, y: 38 });
    expect(inside(at(world, id))).toBe(true);
  }
  await world.advance({ seconds: 1 });
  const where = [una, ned].map((bot) => at(world, bot?.self().id ?? 0));
  expect(where).toEqual([tileAt(-4, 0), tileAt(-3, 0)]);
  expect(wrongStatues(world)).toEqual([]);
});

scenario('a statue that an admin moves is put back', async (t) => {
  const world = await boardGame(t);
  await world.advance({ ticks: 1 });
  const { entities } = greenOf(world);
  const pawn = longGame(world).pieceOn('e2') as EntityId;
  const p = entities.get(pawn, Position);
  if (p !== undefined) entities.set(pawn, Position, { ...p, ...tileOf('e5') });
  expect(wrongStatues(world)).not.toEqual([]);
  await world.advance({ seconds: 1 });
  expect(wrongStatues(world)).toEqual([]);
});
