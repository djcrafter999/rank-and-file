import type { Bot } from '@flagstone-engine/bots';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { describe, expect, test } from 'vitest';
import { clockText } from '../board/hud.ts';
import { boardGame, run } from '../board/testing.ts';
import * as chess from '../chess/rules.ts';
import { LongGame, type Voter } from './game.ts';
import { longGameContent } from './panel.ts';
import { LongGameSchema, LongMovePlayed } from './shared.ts';
import { back, gather, offer, seenBy, villagers, wrongStatues } from './testing.ts';
import longGame from '../../content/long_games/long_game.json' with { type: 'json' };

const game = (world: TestWorld) => world.server.modules.use('longgame');
const played = (bot: Bot) => bot.events().filter((e) => e.name === LongMovePlayed.name).map((e) => LongMovePlayed.schema.parse(e.data));
const no = (code: string) => expect.objectContaining({ ok: false, code });

scenario("R38: on Chalk's turn Upper Cross may offer and back, and nobody else", async (t) => {
  const world = await boardGame(t);
  const { una, ulf, ned, nil, out } = await villagers(world, { una: 'upper_cross', ulf: 'upper_cross', ned: 'nether_cross', nil: null, out: 'upper_cross' });
  run(world, 'teleport out 54 48');
  await world.advance({ ticks: 1 });
  expect(await offer(una, 'e2e4')).toEqual({ ok: true });
  expect(await back(ulf, 1)).toEqual({ ok: true });
  expect(game(world).offers()).toEqual([{ number: 1, from: 'e2', to: 'e4', by: 'una', backs: 2 }]);
  for (const [bot, code] of [[ned, 'not_your_turn'], [nil, 'no_village'], [out, 'not_at_the_long_game']] as const) {
    expect(await offer(bot, 'd2d4')).toEqual(no(code));
    expect(await back(bot, 1)).toEqual(no(code));
  }
  expect(game(world).offers()).toEqual([{ number: 1, from: 'e2', to: 'e4', by: 'una', backs: 2 }]);

  // After the move it is the other way round.
  run(world, 'longgame:advance');
  expect(await offer(una, 'd2d4')).toEqual(no('not_your_turn'));
  expect(await offer(ned, 'e7e5')).toEqual({ ok: true });
});

scenario('R38: with everyone behind one offer the move still waits for the half hour to end', async (t) => {
  const world = await boardGame(t);
  expect(game(world).ticksLeft()).toBe(36_000);
  const { una, ulf } = await villagers(world, { una: 'upper_cross', ulf: 'upper_cross' });
  await offer(una, 'e2e4');
  await back(ulf, 1);
  await world.advance({ ticks: 35_999 - world.tick });
  expect(game(world).ticksLeft()).toBe(1);
  expect(game(world).position()).toBe(chess.START);
  await world.advance({ ticks: 1 });
  expect(game(world).position()).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
  expect(game(world).ticksLeft()).toBe(36_000);
  expect(game(world).offers()).toEqual([]);
  expect(wrongStatues(world)).toEqual([]);
  await world.advance({ ticks: 1 });
  expect(played(una)).toEqual([{ side: 'chalk', piece: 'pawn', from: 'e2', to: 'e4', taken: null, check: false, mate: false, by: 'una' }]);
}, 60_000);

scenario('R38: a back stays when its player walks off, moves with them, and counts 1', async (t) => {
  const world = await boardGame(t);
  const { una, ulf, uma } = await villagers(world, { una: 'upper_cross', ulf: 'upper_cross', uma: 'upper_cross' });
  await offer(una, 'e2e4');
  await offer(ulf, 'd2d4');
  await back(uma, 1);
  await back(uma, 2);
  run(world, 'teleport uma 56 72');
  await world.advance({ ticks: 2 });
  expect(game(world).offers().map((o) => o.backs)).toEqual([1, 2]);
  // A live move offered again is a back.
  expect(await offer(una, 'd2d4')).toEqual({ ok: true });
  expect(game(world).offers().map((o) => o.backs)).toEqual([0, 3]);
  run(world, 'longgame:advance');
  await world.advance({ ticks: 1 });
  expect(played(una).map((m) => m.to)).toEqual(['d4']);
});

scenario('R38: a turn with no offer plays the seeded move, and marks nobody', async (t) => {
  const moves = async (seed: number) => {
    const world = await boardGame(t, { seed });
    const una = await world.bot('una');
    await gather(world, 'una');
    for (let i = 0; i < 12; i++) {
      const before = chess.readPosition(game(world).position());
      run(world, 'longgame:advance');
      expect(wrongStatues(world)).toEqual([]);
      await world.advance({ ticks: 1 });
      const last = played(una).at(-1);
      const legal = before === null ? [] : chess.legalMoves(before).map((m) => chess.squareName(m.from) + chess.squareName(m.to));
      expect(legal).toContain(`${last?.from}${last?.to}`);
      expect(last?.by).toBeNull();
    }
    expect(una.events().some((e) => e.name === 'board:dither')).toBe(false);
    return played(una).map((m) => m.from + m.to);
  };
  const first = await moves(1);
  expect(await moves(1)).toEqual(first);
  expect(await moves(2)).not.toEqual(first);
});

scenario('R38, R15, R7: an offer is refused for the same reasons as on a match board', async (t) => {
  const world = await boardGame(t);
  world.storage.kvSet('longgame', 'game', { start: '4k3/4r3/8/8/8/8/P3R3/R3K2R w - - 0 1', moves: [] });
  world.restart();
  const { una, ulf } = await villagers(world, { una: 'upper_cross', ulf: 'upper_cross' });
  for (const [move, code] of [
    ['e8d8', 'not_your_piece'],
    ['d4d5', 'not_your_piece'],
    ['a2b4', 'cannot_go_there'],
    ['a1a3', 'blocked'],
    ['e2d2', 'king_in_check'],
    ['e1g1', 'castling_moved'],
  ] as const)
    expect(await offer(una, move), move).toEqual(no(code));
  expect(await back(una, 1)).toEqual(no('no_such_offer'));
  expect(game(world).offers()).toEqual([]);
  await offer(una, 'a2a3');
  await offer(una, 'a2a4');
  expect(await offer(una, 'e1d1')).toEqual(no('offers_spent'));
  expect(await offer(ulf, 'a2a4')).toEqual({ ok: true });
  expect(game(world).offers().map((o) => o.backs)).toEqual([0, 2]);
});

scenario('R38: captures, castling, en passant and promotion move the right statues', async (t) => {
  const world = await boardGame(t);
  world.storage.kvSet('longgame', 'game', { start: '1n2k3/P2p4/8/4P3/8/8/8/4K2R b K - 0 1', moves: [] });
  world.restart();
  const { una, ned } = await villagers(world, { una: 'upper_cross', ned: 'nether_cross' });
  const moves = [[ned, 'd7d5'], [una, 'e5d6'], [ned, 'e8f7'], [una, 'e1g1'], [ned, 'f7e6'], [una, 'a7b8', 'knight']] as const;
  for (const [bot, move, promotion] of moves) {
    expect(await offer(bot, move, promotion), move).toEqual({ ok: true });
    run(world, 'longgame:advance');
    expect(wrongStatues(world), move).toEqual([]);
  }
  expect(game(world).position()).toBe('1N6/8/3Pk3/8/8/8/8/5RK1 b - - 0 4');
  await world.advance({ ticks: 20 });
  expect(wrongStatues(world)).toEqual([]);
  expect(played(una).at(-1)).toMatchObject({ piece: 'pawn', taken: 'knight', promotion: 'knight' });
});

scenario('R39: a back is withdrawn when an admin changes its village', async (t) => {
  const world = await boardGame(t);
  const { una } = await villagers(world, { una: 'upper_cross' });
  await offer(una, 'e2e4');
  run(world, 'longgame:village una nether_cross');
  expect(game(world).offers().map((o) => o.backs)).toEqual([0]);
});

describe('the votes of a turn', () => {
  const rules = { turnTicks: 100, offersPerPlayer: 2, offersPerTurn: 9 };
  const voter = (character: string, side: chess.Side = 'chalk'): Voter => ({ character, name: character, side });
  const move = (text: string) => chess.readMove(text) as chess.Move;

  test('R38: a tie goes to the earliest offer', () => {
    const g = new LongGame(rules);
    g.offer(voter('a'), move('e2e4'));
    g.offer(voter('b'), move('d2d4'));
    g.offer(voter('c'), move('c2c4'));
    expect(g.best()?.by).toBe('a');
    g.back(voter('d'), 3);
    g.back(voter('e'), 2);
    expect(g.best()?.by).toBe('b');
    expect(new LongGame(rules).best()).toBeUndefined();
  });

  test('R7: a turn holds nine offers', () => {
    const g = new LongGame(rules);
    const moves = ['a2a3', 'b2b3', 'c2c3', 'd2d3', 'e2e3', 'f2f3', 'g2g3', 'h2h3', 'a2a4'];
    for (const [i, m] of moves.entries()) expect(g.offer(voter(`v${i}`), move(m))).toBeNull();
    expect(g.offer(voter('late'), move('b2b4'))).toBe('offers_full');
    expect(g.offer(voter('late'), move('a2a4'))).toBeNull();
    expect(g.backsOn(9)).toBe(2);
  });
});

describe('what the panels say', () => {
  const def = LongGameSchema.parse(longGame);
  const offers = [{ number: 1, from: 'e2', to: 'e4', by: 'una', backs: 2 }, { number: 2, from: 'g1', to: 'f3', by: 'ulf', backs: 1 }];

  test('position, clock, offers and counts, and whose back is whose', () => {
    const seen = seenBy('upper_cross', { offers, lastMove: { from: 'e7', to: 'e5' } }, { mine: 2, offersLeft: 1 });
    expect(seen.hud).toMatchObject({ title: 'The Long Game', status: 'Chalk to move.', side: 'chalk', seconds: 1800 });
    expect(seen.hud.offers).toMatchObject([
      { number: 1, text: 'Pawn e2 to e4', by: 'una', weight: 2, mine: false },
      { number: 2, text: 'Knight g1 to f3', by: 'ulf', weight: 1, mine: true },
    ]);
    const panel = longGameContent({ ...seen, def });
    expect(panel).toMatchObject({ status: 'Chalk to move.', last: ['e7', 'e5'], mayBack: true, offers: seen.hud.offers });
    expect(panel.rows).toEqual(['rnbqkbnr', 'pppppppp', '        ', '        ', '        ', '        ', 'PPPPPPPP', 'RNBQKBNR']);
  });

  test('each reader gets a hint that fits them', () => {
    expect(seenBy(null).hud.hint).toContain('Click a lectern');
    expect(seenBy('nether_cross').hud.hint).toBe('You are of Nether Cross. Upper Cross is thinking.');
    expect(seenBy('upper_cross').hud.hint).toContain('to offer');
    expect(seenBy('upper_cross', {}, { mine: 1, offersLeft: 0 }).hud.hint).toContain('Your offers are spent');
    expect(longGameContent({ ...seenBy('nether_cross', { offers }), def }).mayBack).toBe(false);
  });

  test('a long clock is in minutes', () => {
    expect([9, 60, 99, 100, 1800, 3725].map(clockText)).toEqual(['9', '60', '99', '1:40', '30:00', '1:02:05']);
  });
});
