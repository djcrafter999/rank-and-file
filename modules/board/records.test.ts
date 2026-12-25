import type { Bot } from '@flagstone-engine/bots';
import type { EntityId } from '@flagstone-engine/schema';
import { Sprite } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { boardLayout } from './layout.ts';
import { NO_RECORD, type PastResult, recordKey, withResult } from './records.ts';
import { boardGame, GOOSE, greenOf, playMove, run, seated, WELL } from './testing.ts';

const flip = (bot: Bot, which: 'flag' | 'shake') => bot.intent('board:switch', { which, on: true });
const records = (world: TestWorld) => {
  const board = world.server.modules.use('board');
  return Object.fromEntries(board.boards().map((id) => [id, board.record(id)]));
};
const statues = (world: TestWorld): EntityId[] => {
  const { entities } = greenOf(world);
  return entities.with(Sprite).filter((id) => entities.get(id, Sprite)?.spriteId.includes('statue') === true);
};

scenario('R37: three matches give the right totals and results, newest first, and a restart keeps them', async (t) => {
  const world = await boardGame(t);
  const again = async (ann: Bot, sid: Bot) => {
    run(world, 'board:reset goose_dispute');
    run(world, 'board:start goose_dispute');
    await world.advance({ ticks: 1 });
    expect(world.server.modules.use('board').seatedAt(ann.self().id)).toBe(GOOSE);
    expect(world.server.modules.use('board').seatedAt(sid.self().id)).toBe(GOOSE);
  };
  const { ann, bea, sid } = await seated(world, { ann: 'd1', bea: 'c1', sid: 'd6' }, undefined, GOOSE);
  // Bea leaves, and still counts as one of the two players Chalk had.
  expect(await bea.intent('board:leave', {})).toEqual({ ok: true });
  await world.advance({ seconds: 3 });
  await playMove(world, ann, 'e1f3', GOOSE);
  await flip(sid, 'flag');
  run(world, 'teleport bea 40 60');
  await again(ann, sid);
  await flip(ann, 'shake');
  await flip(sid, 'shake');
  await again(ann, sid);
  await flip(ann, 'flag');

  const players = { chalk: 1, soot: 1 };
  const goose = {
    chalk: 1,
    soot: 1,
    draws: 1,
    results: [
      { winner: 'soot', how: 'resignation', moves: 0, players },
      { winner: null, how: 'handshake', moves: 0, players },
      { winner: 'chalk', how: 'resignation', moves: 1, players: { chalk: 2, soot: 1 } },
    ],
  };
  const all = { ...Object.fromEntries(world.server.modules.use('board').boards().map((id) => [id, NO_RECORD])), [GOOSE]: goose };
  expect(records(world)).toEqual(all);

  // A match is on when the server stops. It is gone, and leaves no result.
  run(world, 'board:start well_dispute');
  await world.advance({ ticks: 2 });
  expect(statues(world)).toHaveLength(32);
  world.restart();
  await world.advance({ ticks: 20 });
  expect(records(world)).toEqual(all);
  expect(statues(world)).toEqual([]);
  const board = world.server.modules.use('board');
  expect(board.boards()).toHaveLength(4);
  for (const id of board.boards()) expect(board.phase(id), id).toBe('gathering');
  for (const gate of boardLayout(8).gates) expect(greenOf(world).grid.blocksMove(20 + gate.x, 16 + gate.y, 0)).toBe(false);
});

scenario('R37: board:reset writes no result', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'e2', sid: 'e7' });
  await world.advance({ seconds: 3 });
  await playMove(world, ann, 'e2e4');
  run(world, 'board:reset well_dispute');
  expect(world.server.modules.use('board').record(WELL)).toEqual(NO_RECORD);
  world.restart();
  expect(world.server.modules.use('board').record(WELL)).toEqual(NO_RECORD);
});

test('R37: an eleventh result drops the oldest and still counts in the totals', () => {
  const result = (moves: number): PastResult => ({ winner: moves % 2 === 0 ? 'chalk' : null, how: 'dusk', moves, players: { chalk: 1, soot: 1 } });
  const record = Array.from({ length: 11 }, (_, i) => result(i + 1)).reduce(withResult, NO_RECORD);
  expect(record.results.map((r) => r.moves)).toEqual([11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
  expect(record).toMatchObject({ chalk: 5, soot: 0, draws: 6 });
});

scenario('R37: a saved record that does not read is left out, and the game still starts', async (t) => {
  const world = await boardGame(t);
  world.storage.kvSet('board', recordKey(WELL), { chalk: 'many' });
  world.restart();
  expect(world.server.modules.use('board').record(WELL)).toEqual(NO_RECORD);
});
