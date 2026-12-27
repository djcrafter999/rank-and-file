import type { EntityId } from '@flagstone-engine/schema';
import { Position } from '@flagstone-engine/sim';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { at, boardGame, FLOOR, greenOf, mismatches, offer, onBench, PLAYED, RULES, seated, spot, ticksOf, tileOf, WELL } from './testing.ts';

scenario('R14, R24: a taken player goes to the bench and the taker lands exactly on the square', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann, cal } = await seated(world, { ann: 'e4', cal: 'd5' }, '4k3/8/8/3p4/4P3/8/8/4K3 w');
  await world.advance(FLOOR);
  await offer(ann, 'e4d5');
  const chosen = world.tick;
  // While it is played nobody may offer or back.
  expect(await offer(ann, 'e1e2')).toEqual({ ok: false, code: 'move_being_played' });
  expect(await ann.intent('board:back', { offer: 1 })).toEqual({ ok: false, code: 'move_being_played' });
  expect(at(world, ann.self().id)).toEqual(tileOf('d5'));
  expect(board.pieceOn(WELL, 'd5')).toBe(ann.self().id);
  expect(board.seatedAt(cal.self().id)).toBe(WELL);
  expect(onBench('soot', at(world, cal.self().id))).toBe(true);
  expect(ann.events().find((e) => e.name === 'board:movePlayed')?.data).toEqual({
    board: WELL,
    side: 'chalk',
    piece: 'pawn',
    from: 'e4',
    to: 'd5',
    taken: 'pawn',
    check: false,
    mate: false,
    by: ann.self().id,
    mover: ann.self().id,
    loser: cal.self().id,
    at: spot('d5'),
    takenAt: spot('d5'),
    checkAt: null,
  });
  // The other side's clock starts once the play step is over, after the move was chosen.
  while (board.phase(WELL) === 'playing') await world.advance({ ticks: 1 });
  expect(world.tick - chosen).toBe(ticksOf(RULES.playMs));
  expect(board.phase(WELL)).toBe('turn');
  // Cal is free to walk.
  expect((await cal.step('south')).ok || (await cal.step('north')).ok).toBe(true);
});

scenario('R14: a taken statue is gone, and a statue can take', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann } = await seated(world, { ann: 'e1' }, '4k3/8/8/3p4/4P3/8/8/4K3 w');
  const [taker, taken] = [board.pieceOn(WELL, 'e4'), board.pieceOn(WELL, 'd5')];
  await world.advance(FLOOR);
  await offer(ann, 'e4d5');
  expect(at(world, taker ?? 0)).toEqual(tileOf('d5'));
  expect(greenOf(world).entities.exists(taken as EntityId)).toBe(false);
  expect(mismatches(world)).toEqual([]);
});

scenario('R14, R24: neither the taker nor the taken is sent the map again, which would darken their screens', async (t) => {
  const world = await boardGame(t);
  const { ann, cal } = await seated(world, { ann: 'e4', cal: 'd5' }, '4k3/8/8/3p4/4P3/8/8/4K3 w');
  await world.advance(FLOOR);
  const maps = () => [ann, cal].map((bot) => bot.received.filter((m) => m.t === 'enter').length);
  const before = maps();
  await offer(ann, 'e4d5');
  await world.advance({ ticks: 2 });
  expect(ann.self()).toMatchObject(tileOf('d5'));
  expect(onBench('soot', cal.self())).toBe(true);
  expect(maps()).toEqual(before);
});

scenario('R14: a stray on the square does not push the mover aside', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'e2' });
  const eve = await world.bot('eve');
  await world.advance(FLOOR);
  // Clear of the sweep, Eve lands on e4 in the tick before the move is played.
  while (world.tick % 20 !== 2) await world.advance({ ticks: 1 });
  const { x, y } = tileOf('e4');
  // Written, since somebody who arrives by a teleport is off the board again at once.
  const { entities } = greenOf(world);
  const position = entities.get(eve.self().id as EntityId, Position);
  if (position === undefined) throw new Error('Eve is nowhere.');
  entities.set(eve.self().id as EntityId, Position, { ...position, x, y });
  await world.advance({ ticks: 1 });
  expect(at(world, eve.self().id)).toEqual({ x, y });
  await offer(ann, 'e2e4');
  await world.advance({ ticks: 1 });
  expect(at(world, ann.self().id)).toEqual(tileOf('e4'));
  expect(mismatches(world)).toEqual([]);
});

scenario(
  'R14: after every move of a ten-move game every entity stands where the position says',
  async (t) => {
    const world = await boardGame(t);
    const board = world.server.modules.use('board');
    const bots = await seated(world, { ann: 'e2', bea: 'f1', cal: 'd7', dot: 'd8' });
    const game = [
      ['ann', 'e2e4'],
      ['cal', 'd7d5'],
      ['bea', 'e4d5'], // Ann takes Cal
      ['dot', 'd8d5'], // Dot takes Ann
      ['bea', 'b1c3'],
      ['dot', 'd5a5'],
      ['bea', 'f1b5'],
      ['dot', 'a5b5'], // Dot takes Bea; both of Chalk are on the bench
      [null, ''],
      ['dot', 'g8f6'],
    ] as const;
    expect(mismatches(world)).toEqual([]);
    for (const [name, move] of game) {
      const before = board.position(WELL);
      if (name !== null) expect(await offer(bots[name], move), move).toEqual({ ok: true });
      while (board.position(WELL) === before) await world.advance({ ticks: 1 });
      expect(mismatches(world), `after ${move}`).toEqual([]);
      await world.advance(PLAYED);
      expect(mismatches(world), `after ${move}`).toEqual([]);
    }
    expect(board.pieceOn(WELL, 'b5')).toBe(bots.dot.self().id);
    for (const bot of [bots.ann, bots.bea]) expect(onBench('chalk', at(world, bot.self().id))).toBe(true);
  },
  60_000,
);
