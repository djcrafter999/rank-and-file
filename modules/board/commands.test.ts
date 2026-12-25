import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { START } from '../chess/rules.ts';
import { at, boardGame, greenOf, place, run, tileOf, WELL } from './testing.ts';

scenario('the Well Dispute is Gathering at boot, and again after a restart', async (t) => {
  const world = await boardGame(t);
  const output = run(world, 'board:state well_dispute');
  expect(output).toContain(`The Well Dispute (${WELL}): gathering`);
  expect(output).toContain(`position: ${START}`);
  run(world, `board:start ${WELL}`);
  expect(world.server.modules.use('board').phase(WELL)).toBe('turn');
  world.restart();
  expect(run(world, 'board:state well_dispute')).toContain('gathering');
});

scenario('board:set puts a position on the board, and refuses what is not one', async (t) => {
  const world = await boardGame(t);
  const line = '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';
  run(world, `board:set well_dispute ${line}`);
  expect(run(world, 'board:state well_dispute')).toContain(`position: ${line}`);
  expect(world.command('board:set well_dispute a horse on e4').ok).toBe(false);
  expect(world.command('board:state nowhere').ok).toBe(false);
  run(world, 'board:start well_dispute');
  expect(world.command(`board:set well_dispute ${line}`).ok).toBe(false);
  run(world, 'board:reset well_dispute');
  expect(run(world, 'board:state well_dispute')).toContain(`position: ${START}`);
});

scenario('a plain player is refused all five commands', async (t) => {
  const world = await boardGame(t);
  const alice = await world.bot('alice');
  for (const line of [
    'board:state well_dispute',
    `board:set well_dispute ${START}`,
    'board:seat well_dispute alice e2',
    'board:start well_dispute',
    'board:reset well_dispute',
  ])
    expect((await alice.command(line)).ok, line).toBe(false);
  expect(world.server.modules.use('board').phase(WELL)).toBe('gathering');
});

scenario('board:start, board:seat and board:reset seat and free players', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const [alice, bob] = await world.bots('alice', 'bob');
  if (alice === undefined || bob === undefined) throw new Error('no bots');
  await place(world, { alice: 'e2' });
  run(world, 'board:start well_dispute');
  expect(board.pieceOn(WELL, 'e2')).toBe(alice.self().id);
  expect(board.seatedAt(alice.self().id)).toBe(WELL);

  // Seating someone in a match puts them in a statue's place.
  const statue = board.pieceOn(WELL, 'd8');
  run(world, 'board:seat well_dispute bob d8');
  await world.advance({ ticks: 1 });
  expect(board.pieceOn(WELL, 'd8')).toBe(bob.self().id);
  expect(at(world, bob.self().id)).toEqual(tileOf('d8'));
  expect(greenOf(world).entities.exists(statue as never)).toBe(false);
  expect(world.command('board:seat well_dispute bob e2').ok).toBe(false);
  expect(world.command('board:seat well_dispute bob e4').ok).toBe(false);

  // Unseating leaves a statue behind.
  run(world, 'board:seat well_dispute bob off');
  expect(board.seatedAt(bob.self().id)).toBeUndefined();
  expect(board.pieceOn(WELL, 'd8')).not.toBe(bob.self().id);

  const statues = 31;
  const blockers = () => greenOf(world).entities.ids().length;
  const before = blockers();
  run(world, 'board:reset well_dispute');
  expect(before - blockers()).toBe(statues);
  expect(board.seatedAt(alice.self().id)).toBeUndefined();
});

scenario('a seated player who leaves the world leaves a statue', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const alice = await world.bot('alice');
  await place(world, { alice: 'e2' });
  run(world, 'board:start well_dispute');
  const id = alice.self().id;
  alice.close();
  await world.advance({ seconds: 11 }); // past the 10 s a dropped character lingers
  const statue = board.pieceOn(WELL, 'e2');
  expect(statue).not.toBe(id);
  expect(at(world, statue ?? 0)).toEqual(tileOf('e2'));
});
