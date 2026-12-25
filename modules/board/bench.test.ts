import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { at, back, boardGame, offer, onBench, playMove, run, seated, tileOf, WELL } from './testing.ts';

/** Chalk's pawn on e4 takes Cal on d5, and Soot is to move. */
const CAPTURE = 'r3k3/pp6/8/3p4/4P3/8/PP6/R3K3 w';

scenario("R24: a taken player is on the bench one tick later, may walk, and still offers and backs", async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann, cal, sid } = await seated(world, { ann: 'e4', cal: 'd5', sid: 'e8' }, CAPTURE);
  await world.advance({ seconds: 3 });
  const before = board.position(WELL);
  await offer(ann, 'e4d5');
  while (board.position(WELL) === before) await world.advance({ ticks: 1 });
  await world.advance({ ticks: 1 });
  expect(onBench('soot', at(world, cal.self().id))).toBe(true);
  expect(await cal.step('north')).toEqual({ ok: true });
  while (board.phase(WELL) === 'playing') await world.advance({ ticks: 1 });

  expect(await offer(cal, 'a7a6')).toEqual({ ok: true });
  await world.advance({ ticks: 10 });
  expect(board.offers(WELL)).toMatchObject([{ number: 1, by: 'cal', backs: 1, weight: 1 }]);
  expect(await offer(sid, 'e8d7')).toEqual({ ok: true });
  expect(await back(cal, 2)).toEqual({ ok: true });
  expect(board.offers(WELL)).toMatchObject([{ weight: 0 }, { backs: 2, weight: 3 }]);
});

scenario('R24, R9: a back from the bench weighs 1, even on the square where they were taken', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann, cal, sid } = await seated(world, { ann: 'e4', cal: 'd5', sid: 'e8' }, CAPTURE.replace('8/3p4', '2p5/3p4'));
  await world.advance({ seconds: 3 });
  await playMove(world, ann, 'e4d5');
  // Sid takes back, so a piece of their side stands where Cal did.
  await world.advance({ seconds: 3 });
  await offer(sid, 'c6d5');
  await back(cal, 1);
  await world.advance({ ticks: 31 });
  await world.advance({ seconds: 3 });
  await playMove(world, ann, 'a2a3');
  expect(await offer(cal, 'd5d4')).toEqual({ ok: true });
  expect(board.offers(WELL)).toMatchObject([{ by: 'cal', backs: 1, weight: 1 }]);
});

scenario('R24, R10: the bench counts as heads for early play', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann, cal, sid } = await seated(world, { ann: 'e4', cal: 'd5', sid: 'e8' }, CAPTURE);
  await world.advance({ seconds: 3 });
  await playMove(world, ann, 'e4d5');
  // Sid is half of the side's two heads, which is not more than half.
  await world.advance({ seconds: 4 });
  await offer(sid, 'a7a6');
  await world.advance({ seconds: 4 });
  expect(board.phase(WELL)).toBe('turn');
  await back(cal, 1);
  await world.advance({ ticks: 1 });
  expect(board.phase(WELL)).toBe('playing');
});

scenario('M2: a taken player offers a move from the bench, and it is played', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann, cal } = await seated(world, { ann: 'e4', cal: 'd5' }, CAPTURE);
  await world.advance({ seconds: 3 });
  await playMove(world, ann, 'e4d5');
  await playMove(world, cal, 'a7a6');
  expect(board.position(WELL)?.split(' ')[0]).toBe('r3k3/1p6/p7/3P4/8/8/PP6/R3K3');
});

scenario('R24, R5: a benched player found inside the rope is put back on the bench', async (t) => {
  const world = await boardGame(t);
  const { ann, cal } = await seated(world, { ann: 'e4', cal: 'd5', sid: 'e8' }, CAPTURE);
  await world.advance({ seconds: 3 });
  await playMove(world, ann, 'e4d5');
  const { x, y } = tileOf('h4');
  run(world, `teleport cal ${x} ${y}`);
  await world.advance({ ticks: 22 });
  expect(onBench('soot', at(world, cal.self().id))).toBe(true);
});
