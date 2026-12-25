import type { EntityId } from '@flagstone-engine/schema';
import { Sprite } from '@flagstone-engine/sim';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { at, boardGame, GREEN, greenOf, HEDGE, place, RULES, run, ticksOf, tileOf, WELL } from './testing.ts';

scenario('R2: two players a side start the countdown, and each is seated as their piece', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const [ann, bea, cal, dot] = await world.bots('ann', 'bea', 'cal', 'dot');
  if (!ann || !bea || !cal || !dot) throw new Error('no bots');
  await place(world, { ann: 'e1', bea: 'd2', cal: 'g8' });
  await world.advance({ seconds: 2 });
  expect(board.phase(WELL)).toBe('gathering'); // Soot has one player
  // The last one walks on through a gate.
  world.command('teleport dot 24 15');
  await world.advance({ ticks: 1 });
  expect(await dot.moveTo(24, 17)).toEqual({ ok: true });
  await world.advance({ ticks: 5 });
  expect(board.phase(WELL)).toBe('countdown');
  await world.advance({ ms: RULES.countdownMs - 1000 });
  expect(board.phase(WELL)).toBe('countdown');
  await world.advance({ ticks: 20 });
  expect(board.phase(WELL)).toBe('turn');
  for (const [bot, square] of [
    [ann, 'e1'],
    [bea, 'd2'],
    [cal, 'g8'],
    [dot, 'd8'],
  ] as const) {
    expect(board.pieceOn(WELL, square), square).toBe(bot.self().id);
    expect(board.seatedAt(bot.self().id)).toBe(WELL);
    expect(at(world, bot.self().id)).toEqual(tileOf(square));
  }
});

scenario('R2: a side that drops below the minimum cancels the countdown', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const [ann] = await world.bots('ann', 'bea', 'cal', 'dot');
  if (!ann) throw new Error('no bots');
  await place(world, { ann: 'e2', bea: 'd2', cal: 'd7', dot: 'e7' });
  await world.advance({ seconds: 10 });
  expect(board.phase(WELL)).toBe('countdown');
  expect(await ann.step('north')).toEqual({ ok: true });
  await world.advance({ ticks: 6 });
  expect(board.phase(WELL)).toBe('gathering');
  await world.advance({ seconds: 15 });
  expect(board.phase(WELL)).toBe('gathering');
  // Coming back starts the whole countdown again.
  expect(await ann.step('south')).toEqual({ ok: true });
  await world.advance({ ms: RULES.countdownMs - 1000 });
  expect(board.phase(WELL)).toBe('countdown');
  await world.advance({ seconds: 2 });
  expect(board.phase(WELL)).toBe('turn');
});

scenario('R3: strays go to the stands, and statues fill the empty squares', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const green = greenOf(world);
  const [, , , , eve, fay] = await world.bots('ann', 'bea', 'cal', 'dot', 'eve', 'fay');
  if (!eve || !fay) throw new Error('no bots');
  await place(world, { ann: 'e2', bea: 'd2', cal: 'd7', dot: 'e7', eve: 'e4', fay: 'e5' });
  let ticks = 0;
  while (board.phase(WELL) !== 'turn' && ticks++ < ticksOf(RULES.countdownMs) + 100) await world.advance({ ticks: 1 });
  await world.advance({ ticks: 1 });
  const stands = [16, 17, 18, 31, 32, 33];
  const places = [eve, fay].map((bot) => at(world, bot.self().id));
  for (const p of places) {
    expect(stands).toContain(p?.x);
    expect(p?.y).toBeGreaterThanOrEqual(16);
    expect(p?.y).toBeLessThanOrEqual(25);
  }
  expect(places[0]).not.toEqual(places[1]);
  expect(board.seatedAt(eve.self().id)).toBeUndefined();

  // 28 statues, each the right piece on the right square.
  const back = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
  let statues = 0;
  for (const [rank, side] of [
    [1, 'chalk'],
    [2, 'chalk'],
    [7, 'soot'],
    [8, 'soot'],
  ] as const)
    for (const [i, file] of [...'abcdefgh'].entries()) {
      const square = `${file}${rank}`;
      const entity = board.pieceOn(WELL, square) as EntityId;
      expect(at(world, entity), square).toEqual(tileOf(square));
      if (board.seatedAt(entity) !== undefined) continue;
      statues++;
      expect(green.entities.get(entity, Sprite), square).toEqual({
        spriteId: `rank-and-file:statue_${side}`,
        animation: rank === 2 || rank === 7 ? 'pawn' : back[i],
      });
      expect(green.isFree(tileOf(square).x, tileOf(square).y, 0), square).toBe(false);
    }
  expect(statues).toBe(28);
  expect(world.instance(GREEN)).toBe(green);
});

scenario('R40: a player seated on one board is not seated by another', async (t) => {
  const world = await boardGame(t, { boards: { [HEDGE]: { minimum: 1 } } });
  const board = world.server.modules.use('board');
  const [ann, bea, cal] = await world.bots('ann', 'bea', 'cal');
  if (!ann || !bea || !cal) throw new Error('no bots');
  await place(world, { ann: 'e2' });
  run(world, 'board:start well_dispute');
  // An admin drops Ann on the second board, among players of both sides.
  for (const [name, square] of [
    ['ann', 'a2'],
    ['cal', 'd7'],
  ] as const) {
    const { x, y } = tileOf(square, HEDGE);
    run(world, `teleport ${name} ${x} ${y}`);
  }
  await world.advance({ seconds: 2 });
  expect(board.phase(HEDGE)).toBe('gathering'); // Ann does not count for Chalk
  const { x, y } = tileOf('e2', HEDGE);
  run(world, `teleport bea ${x} ${y}`);
  await world.advance({ ms: RULES.countdownMs + 1000 });
  expect(board.phase(HEDGE)).toBe('turn');
  expect(board.seatedAt(bea.self().id)).toBe(HEDGE);
  expect(board.seatedAt(ann.self().id)).toBe(WELL);
  expect(board.pieceOn(HEDGE, 'a2')).not.toBe(ann.self().id);
});
