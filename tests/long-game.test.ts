import type { Bot } from '@flagstone-engine/bots';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { UmpireSays } from '../modules/board/shared.ts';
import { back as backWell, boardGame, mismatches, playMove, offer as offerWell, run, seated, WELL } from '../modules/board/testing.ts';
import { START } from '../modules/chess/rules.ts';
import { back, choose, gather, offer, wrongStatues } from '../modules/longgame/testing.ts';

const LONG = 'rank-and-file:long_game';

/** Everything the Well Dispute and the Long Game each hold: neither may change with the other. */
const well = (world: TestWorld) => {
  const board = world.server.modules.use('board');
  return { phase: board.phase(WELL), position: board.position(WELL), offers: board.offers(WELL), seated: board.seated(WELL), record: board.record(WELL) };
};
const long = (world: TestWorld) => {
  const game = world.server.modules.use('longgame');
  return { position: game.position(), offers: game.offers(), result: game.result(), chronicle: game.chronicle() };
};
const ticksLeft = (world: TestWorld) => world.server.modules.use('longgame').ticksLeft();
/** What a player heard said about a board. */
const about = (bot: Bot, board: string) =>
  bot.events().filter((e) => e.name === UmpireSays.name).map((e) => UmpireSays.schema.parse(e.data)).filter((e) => e.board === board).map((e) => e.about);

scenario('M5: two villages play a Long Game to mate through restarts, beside a match on the Well Dispute', async (t) => {
  const world = await boardGame(t);
  const PLACES = { ann: 'e2', bea: 'd2', sid: 'd7', tom: 'e7' } as const;
  const MOVES = [['una', 'f2f3'], ['ned', 'e7e5'], ['una', 'g2g4'], ['ned', 'd8h4']] as const;
  const AFTER = [
    'rnbqkbnr/pppppppp/8/8/8/5P2/PPPPP1PP/RNBQKBNR b KQkq - 0 1',
    'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq e6 0 2',
    'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2',
  ];

  /** Everyone logs in, the villagers to the Long Game and the others to a new match on the Well. */
  const arrive = async () => {
    const [una, ned] = (await world.bots('una', 'ned')) as [Bot, Bot];
    await gather(world, 'una', 'ned');
    // Whoever logged out on a square steps off it first, or they would be in their own way.
    await world.bots(...Object.keys(PLACES));
    for (const [i, name] of Object.keys(PLACES).entries()) run(world, `teleport ${name} ${18 + i} 28`);
    await world.advance({ ticks: 1 });
    return { una, ned, ...(await seated(world, PLACES)) };
  };

  // Three evenings: a move of the Long Game, a match on the Well that comes to nothing, and a restart with an offer made.
  for (const [i, position] of AFTER.entries()) {
    const people = await arrive();
    if (i === 0) {
      expect(await choose(people.una, 'upper_cross')).toEqual({ ok: true });
      expect(await choose(people.ned, 'nether_cross')).toEqual({ ok: true });
    }
    const [name, move] = MOVES[i] ?? ['una', ''];
    // The first move is offered here. The others were on the board before the restart, with their back.
    if (i === 0) expect(await offer(people[name], move)).toEqual({ ok: true });
    expect(long(world).offers).toMatchObject([{ from: move.slice(0, 2), to: move.slice(2), by: name, backs: 1 }]);

    await world.advance({ seconds: 3 });
    const still = long(world);
    await playMove(world, people.ann, 'e2e4');
    expect(long(world)).toEqual(still);
    const match = well(world);
    run(world, 'longgame:advance');
    expect(well(world)).toEqual(match);
    expect(long(world)).toMatchObject({ position, offers: [], result: null });
    await world.advance({ ticks: 1 });
    expect([mismatches(world), wrongStatues(world)]).toEqual([[], []]);

    const [next, reply] = MOVES[i + 1] ?? ['una', ''];
    expect(await offer(people[next], reply)).toEqual({ ok: true });
    // The game is saved within a second.
    await world.advance({ ticks: 20 });
    const left = ticksLeft(world);
    const saved = long(world);
    world.restart();
    expect(long(world)).toEqual(saved);
    expect(ticksLeft(world) - left).toBeGreaterThanOrEqual(0);
    expect(ticksLeft(world) - left).toBeLessThan(20);
    // The match on the Well is gone, and left nothing in its record.
    expect(well(world)).toMatchObject({ phase: 'gathering', seated: [], record: { chalk: 0, soot: 0, draws: 0 } });
  }

  // The last evening. Ann is of Nether Cross, and is seated on the Well.
  const { una, ned, ann, bea, sid, tom } = await arrive();
  await world.advance({ seconds: 3 });
  await playMove(world, ann, 'e2e4');
  await playMove(world, sid, 'd7d5');
  expect(await offerWell(bea, 'e4d5')).toEqual({ ok: true });
  expect(await backWell(ann, 1)).toEqual({ ok: true });
  const voted = world.tick;
  while (well(world).phase !== 'playing') await world.advance({ ticks: 1 });
  while (well(world).phase !== 'turn') await world.advance({ ticks: 1 });
  await playMove(world, tom, 'd8d5');

  // Taken by the queen, she walks from the bench to the Long Game and has her say there, still of the match.
  expect(await ann.moveTo(48, 39)).toEqual({ ok: true });
  expect(await choose(ann, 'nether_cross')).toEqual({ ok: true });
  expect(await back(ann, 1)).toEqual({ ok: true });
  expect(world.tick - voted).toBeLessThan(60 * 20);
  expect(long(world).offers).toMatchObject([{ from: 'd8', to: 'h4', by: 'ned', backs: 2 }]);
  expect(world.server.modules.use('board').seatedAt(ann.self().id)).toBe(WELL);

  // The Long Game ends in the middle of the match, and the match does not feel it.
  const match = well(world);
  run(world, 'longgame:advance');
  expect(well(world)).toEqual(match);
  await world.advance({ ticks: 1 });
  const ended = long(world);
  expect(ended).toMatchObject({
    result: { winner: 'soot', how: 'checkmate' },
    chronicle: { chalk: 0, soot: 1, draws: 0, games: [{ number: 1, winner: 'soot', how: 'checkmate', moves: 4, backers: { chalk: 1, soot: 2 } }] },
  });
  expect([mismatches(world), wrongStatues(world)]).toEqual([[], []]);
  expect(about(una, LONG)).toEqual(['move_played', 'checkmate']);
  expect(about(bea, LONG)).toEqual(['move_played']);
  expect(about(ned, WELL)).toEqual([]);

  // The match goes on to a mate of its own, which the Long Game does not feel.
  await playMove(world, bea, 'e1e2');
  await playMove(world, tom, 'd5e4');
  expect(well(world)).toMatchObject({ phase: 'finished', record: { chalk: 0, soot: 1, draws: 0 } });
  expect(about(bea, WELL)).toContain('checkmate');
  expect(long(world)).toEqual(ended);

  // One more night. Both have kept their result, and the Long Game begins again.
  await world.advance({ ticks: 20 });
  world.restart();
  expect(long(world)).toEqual(ended);
  expect(well(world)).toMatchObject({ phase: 'gathering', record: { chalk: 0, soot: 1, draws: 0 } });
  await world.advance({ ticks: 1 });
  run(world, 'longgame:advance');
  expect(long(world)).toEqual({ position: START, offers: [], result: null, chronicle: ended.chronicle });
  await world.advance({ ticks: 1 });
  expect(wrongStatues(world)).toEqual([]);
}, 60_000);
