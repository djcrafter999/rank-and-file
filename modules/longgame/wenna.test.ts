import type { Bot } from '@flagstone-engine/bots';
import { Name, Position, Sprite } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { boardGame, greenOf, lineOf, linesOf, run, said } from '../board/testing.ts';
import { type LineEvent, UmpireLinesSchema } from '../board/umpire.ts';
import { Tallykeeper } from './shared.ts';
import { offer, restartOn, villagers } from './testing.ts';

/** What Wenna speaks of (docs/content.md, Umpire line sets). */
const EVENTS = [
  'automatic_draw', 'capture', 'castling', 'check', 'checkmate', 'move_played', 'no_offer', 'promotion', 'stalemate',
] as const satisfies readonly LineEvent[];
const wenna = (about: LineEvent, words = {}) => lineOf('wenna', about, words);
const moved = (side: 'Chalk' | 'Soot', piece: string, from: string, to: string) => {
  const [village, other] = side === 'Chalk' ? ['Upper Cross', 'Soot'] : ['Nether Cross', 'Chalk'];
  return wenna('move_played', { side, other, village, piece, from, to });
};

scenario('a played move is told to the whole map, and a check only at the Long Game', async (t) => {
  const world = await boardGame(t);
  restartOn(world, { moves: ['e2e4', 'f7f6'] });
  const { una } = await villagers(world, { una: 'upper_cross' });
  const far = await world.bot('far');
  run(world, 'teleport far 56 67');
  await world.advance({ ticks: 1 });
  await offer(una, 'd1h5');
  run(world, 'longgame:advance');
  await world.advance({ ticks: 1 });
  const line = moved('Chalk', 'queen', 'd1', 'h5');
  expect(said(una)).toEqual([line, wenna('check', { side: 'Soot' })]);
  expect(said(far)).toEqual([line]);
  // They read it in the chat too, in her name.
  expect(far.heard().map((l) => l.text)).toEqual([`Wenna Shale: ${said(far)[0]}`]);
});

scenario('Wenna has a word for everything that happens at the Long Game', async (t) => {
  const world = await boardGame(t);
  /** Plays one move from a position and gives all she says of it. */
  const after = async (start: string, move: string | null, promotion?: 'queen') => {
    restartOn(world, { start });
    const village = start.includes(' w ') ? 'upper_cross' : 'nether_cross';
    const { vic } = await villagers(world, { vic: null });
    run(world, `longgame:village vic ${village}`);
    if (move !== null) expect(await offer(vic as Bot, move, promotion)).toEqual({ ok: true });
    run(world, 'longgame:advance');
    await world.advance({ ticks: 1 });
    return said(vic);
  };
  expect(await after('4k3/8/8/3p4/4P3/8/P7/4K3 w - - 0 1', 'e4d5')).toEqual([moved('Chalk', 'pawn', 'e4', 'd5'), wenna('capture', { side: 'Soot', piece: 'pawn' })]);
  expect(await after('4k2r/8/8/8/8/8/8/4K3 b k - 0 1', 'e8g8')).toEqual([moved('Soot', 'king', 'e8', 'g8'), wenna('castling', { side: 'Soot' })]);
  expect(await after('8/1P4k1/8/8/8/8/8/4K3 w - - 0 1', 'b7b8', 'queen')).toEqual([
    moved('Chalk', 'pawn', 'b7', 'b8'), wenna('promotion', { side: 'Chalk', piece: 'queen' }),
  ]);
  // One legal move, so what she picks is known.
  expect(await after('k7/7R/8/8/8/8/8/2K5 b - - 0 1', null)).toEqual([
    wenna('no_offer', { side: 'Soot', village: 'Nether Cross' }), moved('Soot', 'king', 'a8', 'b8'),
  ]);
  expect(await after('6k1/8/6K1/8/8/8/8/R7 w - - 0 1', 'a1a8')).toEqual([
    moved('Chalk', 'rook', 'a1', 'a8'), wenna('checkmate', { winner: 'Chalk', loser: 'Soot' }),
  ]);
  expect(await after('7k/8/6K1/8/8/8/5Q2/8 w - - 0 1', 'f2f7')).toEqual([moved('Chalk', 'queen', 'f2', 'f7'), wenna('stalemate')]);
  expect(await after('4k3/8/8/8/8/8/P7/4K3 w - - 99 80', 'e1e2')).toEqual([
    moved('Chalk', 'king', 'e1', 'e2'), wenna('automatic_draw', { why: linesOf('wenna').draws.fifty_moves }),
  ]);
});

scenario('Wenna stands at (60,38), once, also after a restart', async (t) => {
  const world = await boardGame(t);
  const standing = (w: TestWorld) => {
    const { entities } = greenOf(w);
    return entities.with(Tallykeeper).map((id) => {
      const { x, y } = entities.get(id, Position) ?? {};
      return { x, y, name: entities.get(id, Name)?.name, looks: entities.get(id, Sprite)?.animation };
    });
  };
  const there = [{ x: 60, y: 38, name: 'Wenna Shale', looks: 'wenna' }];
  await world.advance({ ticks: 1 });
  expect(standing(world)).toEqual(there);
  run(world, 'longgame:advance');
  world.restart();
  await world.advance({ ticks: 20 });
  expect(standing(world)).toEqual(there);
});

test('Wenna has two lines for each of the nine events, and all of them differ', () => {
  const { lines, draws } = linesOf('wenna');
  expect(Object.keys(lines).sort()).toEqual([...EVENTS]);
  for (const event of EVENTS) expect(lines[event], event).toHaveLength(2);
  const all = [...Object.values(lines).flat(), ...Object.values(draws)];
  expect(new Set(all).size).toBe(21);
});

test('a line set with words for dusk must say how the count came out', () => {
  const set = { ...linesOf('wenna'), lines: { dusk_rule: ['Dark. {result}'] } };
  expect(UmpireLinesSchema.safeParse(set).error?.issues.map((i) => i.path)).toEqual([['dusk']]);
  expect(UmpireLinesSchema.safeParse({ ...set, dusk: { won: '{winner}.', level: 'Level.' } }).success).toBe(true);
});
