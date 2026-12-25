import type { Bot } from '@flagstone-engine/bots';
import type { EntityId } from '@flagstone-engine/schema';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { boardGame, greenOf, longGameStatues, run } from '../board/testing.ts';
import { START } from '../chess/rules.ts';
import { ChronicleSchema, NO_GAMES, withGame } from './chronicle.ts';
import { CHRONICLE_KEY } from './run.ts';
import { LongGameEnded, TallyStone } from './shared.ts';
import { tallyContent } from './tally-panel.ts';
import { back, LONG_TURN, offer, restartOn, seenBy, villagers, wrongStatues } from './testing.ts';

const game = (world: TestWorld) => world.server.modules.use('longgame');
const ended = (bot: Bot) => bot.events().filter((e) => e.name === LongGameEnded.name).map((e) => e.data);
/** What the Tally Stone carries. */
const carved = (world: TestWorld) => {
  const { entities } = greenOf(world);
  return entities.with(TallyStone).map((id) => entities.get(id as EntityId, TallyStone));
};

scenario('R38: a mate adds a win and a row to the chronicle, and a new game begins a turn later', async (t) => {
  const world = await boardGame(t);
  const { una, ulf, ned, nan } = await villagers(world, { una: 'upper_cross', ulf: 'upper_cross', ned: 'nether_cross', nan: 'nether_cross' });
  // Ulf backs once and then says nothing more; Nan never backs at all.
  for (const [bot, move] of [[una, 'f2f3'], [ned, 'e7e5'], [ulf, 'g2g4'], [ned, 'd8h4']] as const) {
    expect(await offer(bot, move)).toEqual({ ok: true });
    run(world, 'longgame:advance');
  }
  const end = world.tick;
  await world.advance({ ticks: 1 });
  expect(game(world).result()).toEqual({ winner: 'soot', how: 'checkmate' });
  expect(ended(nan)).toEqual([{ winner: 'soot', how: 'checkmate' }]);
  const chronicle = { chalk: 0, soot: 1, draws: 0, games: [{ number: 1, winner: 'soot', how: 'checkmate', moves: 4, backers: { chalk: 2, soot: 1 } }] };
  expect(game(world).chronicle()).toEqual(chronicle);
  await world.advance({ ticks: 1 });
  expect(carved(world)).toEqual([chronicle]);

  // The mate stands, and nobody can offer.
  expect(await offer(una, 'e2e4')).toMatchObject({ code: 'between_games' });
  expect(await back(ned, 1)).toMatchObject({ code: 'between_games' });
  await world.advance({ ticks: end + LONG_TURN - 1 - world.tick });
  expect(game(world).position()).toContain('/6Pq/');
  expect(wrongStatues(world)).toEqual([]);
  await world.advance({ ticks: 1 });
  expect(game(world).position()).toBe(START);
  expect(game(world).result()).toBeNull();
  expect(game(world).ticksLeft()).toBe(LONG_TURN);
  expect(longGameStatues(world)).toHaveLength(32);
  expect(wrongStatues(world)).toEqual([]);
  expect(await offer(una, 'e2e4')).toEqual({ ok: true });
  expect(game(world).chronicle()).toEqual(chronicle);
}, 60_000);

scenario('R38: the tally, the chronicle and the wait for the next game are the same after a restart', async (t) => {
  const world = await boardGame(t);
  restartOn(world, { moves: ['f2f3', 'e7e5', 'g2g4'], backers: { chalk: ['7', '8', '9'], soot: [] } });
  const { ned } = await villagers(world, { ned: 'nether_cross' });
  await offer(ned, 'd8h4');
  run(world, 'longgame:advance');
  await world.advance({ ticks: 40 - (world.tick % 20) });
  const before = { chronicle: game(world).chronicle(), result: game(world).result(), left: game(world).ticksLeft(), position: game(world).position() };
  expect(before.chronicle.games).toEqual([{ number: 1, winner: 'soot', how: 'checkmate', moves: 4, backers: { chalk: 3, soot: 1 } }]);
  expect(before.result).not.toBeNull();
  world.restart();
  await world.advance({ ticks: 1 });
  const { chronicle, result, ticksLeft, position } = game(world);
  expect({ chronicle: chronicle(), result: result(), left: ticksLeft() + 1, position: position() }).toEqual(before);
  expect(carved(world)).toEqual([before.chronicle]);
  expect(wrongStatues(world)).toEqual([]);
  // The game that was over is not counted again, and the next one is the second.
  run(world, 'longgame:advance');
  expect(game(world).position()).toBe(START);
  expect(game(world).chronicle()).toEqual(before.chronicle);
});

scenario('R20, R21, R38: a stalemate and each automatic draw end the game with no winner', async (t) => {
  const world = await boardGame(t);
  const games = [
    { how: 'stalemate', saved: { start: '7k/8/6K1/8/8/8/5Q2/8 w - - 0 1' }, move: 'f2f7' },
    { how: 'material', saved: { start: '4k3/8/8/3p4/4K3/8/8/8 w - - 0 1' }, move: 'e4d5' },
    { how: 'fifty_moves', saved: { start: '4k3/8/8/8/8/8/P7/4K3 w - - 99 80' }, move: 'e1e2' },
    // The start, stood on for the third time. The first two are in the saved moves.
    { how: 'repetition', saved: { moves: ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1'] }, move: 'f6g8' },
  ];
  for (const { how, saved, move } of games) {
    world.storage.kvSet('longgame', CHRONICLE_KEY, NO_GAMES);
    restartOn(world, saved);
    const side = how === 'repetition' ? 'nether_cross' : 'upper_cross';
    const { vic } = await villagers(world, { vic: side });
    run(world, `longgame:village vic ${side}`);
    expect(await offer(vic, move), how).toEqual({ ok: true });
    run(world, 'longgame:advance');
    expect(game(world).result(), how).toEqual({ winner: null, how });
    expect(game(world).chronicle(), how).toMatchObject({ chalk: 0, soot: 0, draws: 1, games: [{ winner: null, how }] });
  }
});

scenario('a saved chronicle that does not read is left out', async (t) => {
  const world = await boardGame(t);
  world.storage.kvSet('longgame', CHRONICLE_KEY, { chalk: 'many' });
  world.restart();
  expect(game(world).chronicle()).toEqual(NO_GAMES);
});

test('the Tally Stone says who won, how, in how many moves and with how many voices', () => {
  const base = { moves: 41, backers: { chalk: 12, soot: 9 } };
  const chronicle = [
    { ...base, winner: 'chalk', how: 'checkmate' } as const,
    { ...base, winner: null, how: 'fifty_moves', moves: 1 } as const,
    { ...base, winner: 'soot', how: 'checkmate' } as const,
  ].reduce(withGame, NO_GAMES);
  expect(ChronicleSchema.parse(chronicle)).toEqual(chronicle);
  const { totals, results, empty } = tallyContent(chronicle);
  expect(totals).toEqual([{ name: 'Upper Cross', count: 1 }, { name: 'Nether Cross', count: 1 }, { name: 'Drawn', count: 1 }]);
  expect(results).toEqual([
    { text: '3. Nether Cross, checkmate', detail: '41 moves, 12 and 9' },
    { text: '2. Drawn, fifty quiet moves', detail: '1 move, 12 and 9' },
    { text: '1. Upper Cross, checkmate', detail: '41 moves, 12 and 9' },
  ]);
  expect(empty).toContain('No Long Game has ended yet');
});

test('between games the turn panel gives the result and counts down to the next', () => {
  const { hud, view } = seenBy('upper_cross', { result: { winner: 'soot', how: 'checkmate' } });
  expect(hud).toMatchObject({ status: 'Checkmate: Soot wins.', side: null, seconds: 1800 });
  expect(hud.hint).toContain('The next game starts');
  // The board takes no offers, and is still drawn.
  expect(view.state.phase).toBe('playing');
});
