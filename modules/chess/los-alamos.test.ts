import { describe, expect, test } from 'vitest';
import {
  applyMove,
  insufficientMaterial,
  legalMoves,
  parseSquare,
  type Position,
  readPosition,
  refusal,
  SMALL_START,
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
const moves = (p: Position, from?: string): string[] =>
  legalMoves(p, from === undefined ? undefined : at(from)).map((m) => squareName(m.from) + squareName(m.to));

describe('R36: Los Alamos chess', () => {
  test('starts with rook, knight, queen, king, knight, rook behind six pawns', () => {
    const start = startPosition('los_alamos');
    expect(start.variant).toBe('los_alamos');
    expect(writePosition(start)).toBe(SMALL_START);
    const row = (rank: number) => [...'abcdef'].map((file) => start.squares[at(`${file}${rank}`)]?.kind);
    expect(row(1)).toEqual(['rook', 'knight', 'queen', 'king', 'knight', 'rook']);
    expect(row(6)).toEqual(row(1));
    expect(start.squares.filter((s) => s !== null)).toHaveLength(24);
  });

  test('there are 10 moves from the start, and 100 positions after one move each', () => {
    const start = startPosition('los_alamos');
    expect(legalMoves(start)).toHaveLength(10);
    const after = legalMoves(start).flatMap((m) => {
      const { position } = applyMove(start, m);
      return legalMoves(position).map((reply) => writePosition(applyMove(position, reply).position));
    });
    expect(after).toHaveLength(100);
    expect(new Set(after).size).toBe(100);
  });

  test('a pawn steps one square only, for both sides', () => {
    const start = startPosition('los_alamos');
    expect(moves(start, 'c2')).toEqual(['c2c3']);
    expect(refusal(start, move('c2c4'))).toBe('cannot_go_there');
    const { position } = applyMove(start, move('c2c3'));
    expect(moves(position, 'c5')).toEqual(['c5c4']);
    expect(refusal(position, move('c5c3'))).toBe('cannot_go_there');
  });

  test('pieces stop at the edge of the small board', () => {
    const p = read('5k/6/6/2Q3/6/K5 w');
    expect(moves(p, 'c3').every((m) => /^c3[a-f][1-6]$/.test(m))).toBe(true);
    expect(refusal(p, move('c3g3'))).toBe('cannot_go_there');
    expect(refusal(p, move('c3c7'))).toBe('cannot_go_there');
  });

  test('castling is never offered, wherever the king and rooks stand', () => {
    for (const line of ['3k2/6/6/6/6/R2K1R w', '4k1/6/6/6/6/R3K1 w', 'r2k1r/6/6/6/6/3K2 b']) {
      const p = read(line);
      const king = p.squares.findIndex((s) => s?.kind === 'king' && s.side === p.toMove);
      for (const m of legalMoves(p, king)) expect(Math.abs((m.to % 8) - (king % 8)), line).toBeLessThanOrEqual(1);
    }
    expect(refusal(read('4k1/6/6/6/6/R3K1 w'), move('e1c1'))).toBe('cannot_go_there');
  });

  test('en passant is never offered', () => {
    // Soot's pawn has just passed beside Chalk's.
    const { position } = applyMove(read('3k2/2p3/6/1P4/6/3K2 b'), move('c5c4'));
    expect(position.enPassant).toBe('-');
    const beside = applyMove(applyMove(position, move('d1e1')).position, move('c4c3')).position;
    expect(beside.enPassant).toBe('-');
    expect(moves(beside, 'b3')).toEqual(['b3b4']);
    expect(refusal(beside, move('b3c4'))).toBe('cannot_go_there');
  });

  test('a pawn on the sixth rank becomes a queen, a rook or a knight, and a bishop is refused', () => {
    const p = read('5k/1P4/6/6/6/K5 w');
    expect(legalMoves(p, at('b5')).map((m) => m.promotion)).toEqual(['queen', 'knight', 'rook']);
    expect(refusal(p, { ...move('b5b6'), promotion: 'bishop' })).toBe('no_such_promotion');
    for (const promotion of ['queen', 'knight', 'rook'] as const) {
      expect(refusal(p, { ...move('b5b6'), promotion })).toBeNull();
      expect(applyMove(p, { ...move('b5b6'), promotion }).position.squares[at('b6')]?.kind).toBe(promotion);
    }
    expect(applyMove(p, move('b5b6')).promotion).toBe('queen');
    const soot = read('5k/6/6/6/1p4/5K b');
    expect(applyMove(soot, move('b2b1')).promotion).toBe('queen');
  });

  test('mate and stalemate at the edge of the small board', () => {
    expect(statusOf(read('R4k/6/5K/6/6/6 b'))).toEqual({ check: true, end: 'checkmate' });
    // On a big board this king could step away.
    expect(statusOf(read('5k/3Q2/6/6/6/K5 b'))).toEqual({ check: false, end: 'stalemate' });
  });

  test('too few pieces: bare kings or one knight', () => {
    const short = (board: string) => insufficientMaterial(read(`${board} w`));
    for (const board of ['5k/6/6/6/6/K5', '5k/6/6/6/6/KN4', '4nk/6/6/6/6/K5']) expect(short(board), board).toBe(true);
    for (const board of ['5k/6/6/6/6/KR4', '5k/6/6/6/P5/K5', '5k/6/6/6/6/KNN3', '4nk/6/6/6/6/KN4'])
      expect(short(board), board).toBe(false);
  });

  test('a line with what the small board leaves out is no position', () => {
    for (const line of [
      'rnbknr/pppppp/6/6/PPPPPP/RNQKNR w', // a bishop
      'rnqknr/pppppp/6/6/PPPPPP/RNQKNR w KQ',
      '3k2/6/2pP2/6/6/3K2 w - c6',
      'rnqknr/pppppp/7/6/PPPPPP/RNQKNR w',
      'rnqknr/pppppp/6/PPPPPP/RNQKNR w',
    ])
      expect(readPosition(line), line).toBeNull();
  });
});
