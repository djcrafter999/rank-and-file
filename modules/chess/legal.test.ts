import { describe, expect, test } from 'vitest';
import {
  applyMove,
  legalMoves,
  parseSquare,
  type Position,
  readPosition,
  refusal,
  squareName,
  startPosition,
  statusOf,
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
const move = (text: string) => ({ from: at(text.slice(0, 2)), to: at(text.slice(2)) });
const play = (p: Position, ...moves: string[]): Position =>
  moves.reduce((now, m) => {
    expect(refusal(now, move(m)), m).toBeNull();
    return applyMove(now, move(m)).position;
  }, p);
const reach = (p: Position, from: string): string =>
  legalMoves(p, at(from))
    .map((m) => squareName(m.to))
    .sort()
    .join(' ');

describe('R15: only legal moves', () => {
  test('a pinned piece cannot leave its line', () => {
    const p = read('4r2k/8/8/8/8/8/4R3/4K3 w');
    expect(reach(p, 'e2')).toBe('e3 e4 e5 e6 e7 e8');
    expect(reach(read('4r2k/8/8/8/8/8/4N3/4K3 w'), 'e2')).toBe('');
    expect(reach(read('7k/8/8/8/7b/8/5P2/4K3 w'), 'f2')).toBe('');
  });

  test('a king cannot step onto an attacked square, nor next to the other king', () => {
    expect(reach(read('3r3k/8/8/8/8/8/8/4K3 w'), 'e1')).toBe('e2 f1 f2');
    expect(reach(read('8/8/8/8/8/4k3/8/4K3 w'), 'e1')).toBe('d1 f1');
    // It cannot back away along the line it is attacked on.
    expect(reach(read('7k/8/8/8/r3K3/8/8/8 w'), 'e4')).toBe('d3 d5 e3 e5 f3 f5');
    // A pawn attacks diagonally, not forward.
    expect(reach(read('7k/8/8/8/4p3/8/4K3/8 w'), 'e2')).toBe('d1 d2 e1 e3 f1 f2');
  });

  test('a check must be answered', () => {
    const p = read('4r2k/8/8/8/8/8/3P1P2/R3K2B w');
    expect(legalMoves(p).map((m) => squareName(m.from) + squareName(m.to)).sort()).toEqual(['e1d1', 'e1f1', 'h1e4']);
  });

  test('each refusal has its reason', () => {
    const start = startPosition();
    expect(refusal(start, move('e7e5'))).toBe('not_your_piece');
    expect(refusal(start, move('e4e5'))).toBe('not_your_piece');
    expect(refusal(start, move('e2e5'))).toBe('cannot_go_there');
    expect(refusal(start, move('e2d3'))).toBe('cannot_go_there');
    expect(refusal(start, move('e2e2'))).toBe('cannot_go_there');
    expect(refusal(start, move('a1a4'))).toBe('blocked');
    expect(refusal(start, move('a1a2'))).toBe('blocked');
    expect(refusal(read('7k/8/8/8/8/4p3/4P3/4K3 w'), move('e2e4'))).toBe('blocked');
    expect(refusal(read('4r2k/8/8/8/8/8/4N3/4K3 w'), move('e2c3'))).toBe('king_in_check');
    expect(refusal(start, move('e2e4'))).toBeNull();
  });
});

describe('R20: check, checkmate and stalemate', () => {
  test('the four-move mate', () => {
    const p = play(startPosition(), 'e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7');
    expect(writePosition(p)).toBe('r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4');
    expect(statusOf(p)).toEqual({ check: true, end: 'checkmate' });
  });

  test('a stalemate has no legal moves and no check', () => {
    const p = read('7k/5Q2/6K1/8/8/8/8/8 b');
    expect(legalMoves(p)).toEqual([]);
    expect(statusOf(p)).toEqual({ check: false, end: 'stalemate' });
  });

  test('a check that can be answered is only a check', () => {
    expect(statusOf(read('4r2k/8/8/8/8/8/8/4K3 w'))).toEqual({ check: true, end: null });
    expect(statusOf(startPosition())).toEqual({ check: false, end: null });
  });
});

test('there are 400 positions after one move each, and 8,902 after three', () => {
  const count = (p: Position, depth: number): number =>
    depth === 0 ? 1 : legalMoves(p).reduce((n, m) => n + count(applyMove(p, m).position, depth - 1), 0);
  expect(count(startPosition(), 2)).toBe(400);
  expect(count(startPosition(), 3)).toBe(8902);
});
