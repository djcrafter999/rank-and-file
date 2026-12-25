import { describe, expect, test } from 'vitest';
import {
  applyMove,
  parseSquare,
  pieceMoves,
  readMove,
  type Position,
  readPosition,
  START,
  squareName,
  startPosition,
  writeMove,
  writePosition,
} from './rules.ts';

const at = (name: string): number => {
  const s = parseSquare(name);
  if (s === null) throw new Error(`no square ${name}`);
  return s;
};
const read = (line: string): Position => {
  const p = readPosition(line);
  if (p === null) throw new Error(`not a position: ${line}`);
  return p;
};
/** Where the piece on `from` can go, sorted. */
const reach = (line: string, from: string): string =>
  pieceMoves(read(line), at(from))
    .map((m) => squareName(m.to))
    .sort()
    .join(' ');

describe('R16: how the pieces move', () => {
  test('from open squares', () => {
    expect(reach('8/8/8/8/3N4/8/8/8 w', 'd4')).toBe('b3 b5 c2 c6 e2 e6 f3 f5');
    expect(reach('8/8/8/8/3B4/8/8/8 w', 'd4')).toBe('a1 a7 b2 b6 c3 c5 e3 e5 f2 f6 g1 g7 h8');
    expect(reach('8/8/8/8/3R4/8/8/8 w', 'd4')).toBe('a4 b4 c4 d1 d2 d3 d5 d6 d7 d8 e4 f4 g4 h4');
    expect(reach('8/8/8/8/3Q4/8/8/8 w', 'd4').split(' ')).toHaveLength(27);
    expect(reach('8/8/8/8/3K4/8/8/8 w', 'd4')).toBe('c3 c4 c5 d3 d5 e3 e4 e5');
    expect(reach('8/8/8/8/8/8/8/N7 w', 'a1')).toBe('b3 c2');
    expect(reach('8/8/8/8/8/8/8/7K w', 'h1')).toBe('g1 g2 h2');
  });

  test('pieces stop at their own side and take the other', () => {
    // A ring of Chalk pawns shuts everything in but the knight.
    const ring = (piece: string) => `8/8/8/2PPP3/2P${piece}P3/2PPP3/8/8 w`;
    for (const piece of ['B', 'R', 'Q', 'K']) expect(reach(ring(piece), 'd4'), piece).toBe('');
    expect(reach(ring('N'), 'd4').split(' ')).toHaveLength(8);
    // A ring of Soot pawns can be taken, and not passed.
    const foes = (piece: string) => `8/8/8/2ppp3/2p${piece}p3/2ppp3/8/8 w`;
    expect(reach(foes('B'), 'd4')).toBe('c3 c5 e3 e5');
    expect(reach(foes('R'), 'd4')).toBe('c4 d3 d5 e4');
    expect(reach(foes('Q'), 'd4').split(' ')).toHaveLength(8);
    expect(reach(foes('K'), 'd4').split(' ')).toHaveLength(8);
    expect(reach(foes('N'), 'd4').split(' ')).toHaveLength(8);
  });

  test('pawns step one square, two from home, and take only diagonally', () => {
    expect(reach('8/8/8/8/8/8/4P3/8 w', 'e2')).toBe('e3 e4');
    expect(reach('8/8/8/8/8/4P3/8/8 w', 'e3')).toBe('e4');
    expect(reach('8/4p3/8/8/8/8/8/8 b', 'e7')).toBe('e5 e6');
    expect(reach('8/8/8/8/8/4p3/4P3/8 w', 'e2')).toBe('');
    expect(reach('8/8/8/8/4p3/8/4P3/8 w', 'e2')).toBe('e3');
    expect(reach('8/8/8/8/8/3ppp2/4P3/8 w', 'e2')).toBe('d3 f3');
    expect(reach('8/8/8/8/8/3P1P2/4P3/8 w', 'e2')).toBe('e3 e4');
    // The edge of the board does not wrap round.
    expect(reach('8/8/8/8/7p/p7/7P/8 w', 'h2')).toBe('h3');
    expect(reach('4P3/8/8/8/8/8/8/8 w', 'e8')).toBe('');
  });

  test('only the side to move moves', () => {
    expect(reach('8/8/8/8/3N4/8/8/8 b', 'd4')).toBe('');
  });
});

test('the starting position has exactly 20 moves for Chalk', () => {
  expect(pieceMoves(startPosition())).toHaveLength(20);
});

describe('positions as text', () => {
  test('a position written and read back is identical', () => {
    const lines = [
      START,
      'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1',
      '8/8/4k3/8/8/3K4/8/8 b - - 12 60',
    ];
    for (const line of lines) {
      expect(writePosition(read(line))).toBe(line);
      expect(read(writePosition(read(line)))).toEqual(read(line));
    }
  });

  test('a line that is not a position is refused', () => {
    for (const line of [
      '',
      'hello',
      '8/8/8/8/8/8/8 w',
      '9/8/8/8/8/8/8/8 w',
      '7/8/8/8/8/8/8/8 w',
      '8p/8/8/8/8/8/8/8 w',
      `${START} extra`,
      START.replace(' w ', ' x '),
    ])
      expect(readPosition(line), line).toBeNull();
  });
});

test('a move carries the piece, says what it took and passes the turn', () => {
  const quiet = applyMove(startPosition(), { from: at('g1'), to: at('f3') });
  expect(quiet).toMatchObject({ taken: null, piece: { side: 'chalk', kind: 'knight' } });
  expect(writePosition(quiet.position)).toBe('rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 1');
  const capture = applyMove(read('4k3/8/8/3p4/4P3/8/8/4K3 w - - 7 20'), { from: at('e4'), to: at('d5') });
  expect(capture.taken).toEqual({ side: 'soot', kind: 'pawn' });
  expect(writePosition(capture.position)).toBe('4k3/8/8/3P4/8/8/8/4K3 b - - 0 20');
  expect(() => applyMove(startPosition(), { from: at('e4'), to: at('e5') })).toThrow('No piece');
});

test('a move is written as one word and reads back', () => {
  for (const text of ['e2e4', 'e1g1', 'a7a8q', 'h2h1n', 'b7a8r', 'c7c8b']) {
    const move = readMove(text);
    expect(move === null ? null : writeMove(move)).toBe(text);
  }
  expect(readMove('a7a8q')).toEqual({ from: at('a7'), to: at('a8'), promotion: 'queen' });
  for (const text of ['', 'e2', 'e2e9', 'a7a8k', 'e2e4 ']) expect(readMove(text), text).toBeNull();
});
