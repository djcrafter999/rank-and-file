import { describe, expect, test } from 'vitest';
import { applyMove, legalMoves, type Move, parseSquare, type Position, readPosition, refusal, squareName, writePosition } from './rules.ts';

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
const move = (text: string): Move => ({ from: at(text.slice(0, 2)), to: at(text.slice(2, 4)) });
const moves = (p: Position, from: string): string[] => legalMoves(p, at(from)).map((m) => squareName(m.to));
const play = (p: Position, ...list: string[]): Position =>
  list.reduce((now, m) => {
    expect(refusal(now, move(m)), m).toBeNull();
    return applyMove(now, move(m)).position;
  }, p);

describe('R17: castling', () => {
  const OPEN = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R';
  /** Whether each side's castling is listed among the legal moves, and why it is refused if not. */
  const castle = (line: string, text: string): string | null => {
    const p = read(line);
    const why = refusal(p, move(text));
    expect(moves(p, text.slice(0, 2)).includes(text.slice(2)), text).toBe(why === null);
    return why;
  };

  test('both sides may castle both ways, and the rook goes to the other side of the king', () => {
    expect(writePosition(play(read(`${OPEN} w KQkq`), 'e1g1', 'e8c8'))).toBe(
      '2kr3r/pppppppp/8/8/8/8/PPPPPPPP/R4RK1 w - - 2 2',
    );
    expect(writePosition(play(read(`${OPEN} w KQkq`), 'e1c1', 'e8g8'))).toBe(
      'r4rk1/pppppppp/8/8/8/8/PPPPPPPP/2KR3R w - - 2 2',
    );
    expect(applyMove(read(`${OPEN} w KQkq`), move('e1g1')).rook).toEqual(move('h1f1'));
    expect(applyMove(read(`${OPEN} w KQkq`), move('e1f1')).rook).toBeNull();
  });

  test('not after the king has moved, even back again', () => {
    const p = play(read(`${OPEN} w KQkq`), 'e1d1', 'a7a6', 'd1e1', 'a6a5');
    expect(p.castling).toBe('kq');
    expect(refusal(p, move('e1g1'))).toBe('castling_moved');
    expect(refusal(p, move('e1c1'))).toBe('castling_moved');
  });

  test('not with a rook that has moved or was taken, and still with the other', () => {
    const p = play(read(`${OPEN} w KQkq`), 'h1g1', 'a7a6', 'g1h1', 'a6a5');
    expect(refusal(p, move('e1g1'))).toBe('castling_moved');
    expect(refusal(p, move('e1c1'))).toBeNull();
    // A new rook in the corner is not the one that stood there.
    const taken = play(read('4k3/8/8/8/8/6n1/8/R3K2R b KQ'), 'g3h1');
    expect(taken.castling).toBe('Q');
    expect(castle('4k3/8/8/8/8/8/8/R3K3 w KQ', 'e1g1')).toBe('castling_moved');
  });

  test('not with a piece between, the one beside the rook too', () => {
    expect(castle('4k3/8/8/8/8/8/8/R3KB1R w KQ', 'e1g1')).toBe('blocked');
    expect(castle('4k3/8/8/8/8/8/8/R3K1NR w KQ', 'e1g1')).toBe('blocked');
    expect(castle('4k3/8/8/8/8/8/8/RN2K2R w KQ', 'e1c1')).toBe('blocked');
    expect(castle('4k3/8/8/8/8/8/8/R2qK2R w KQ', 'e1c1')).toBe('blocked');
  });

  test('not out of, through or into check, though the rook may pass an attacked square', () => {
    expect(castle('4k3/8/8/8/4r3/8/8/R3K2R w KQ', 'e1g1')).toBe('castling_attacked'); // in check
    expect(castle('4k3/8/8/8/5r2/8/8/R3K2R w KQ', 'e1g1')).toBe('castling_attacked'); // through f1
    expect(castle('4k3/8/8/8/6r1/8/8/R3K2R w KQ', 'e1g1')).toBe('castling_attacked'); // onto g1
    expect(castle('4k3/8/8/8/3r4/8/8/R3K2R w KQ', 'e1c1')).toBe('castling_attacked'); // through d1
    expect(castle('4k3/8/8/8/2r5/8/8/R3K2R w KQ', 'e1c1')).toBe('castling_attacked'); // onto c1
    expect(castle('4k3/8/8/8/1r6/8/8/R3K2R w KQ', 'e1c1')).toBeNull(); // only the rook passes b1
    expect(castle('4k3/8/8/8/7r/8/8/R3K2R w KQ', 'e1g1')).toBeNull(); // only the rook is attacked
  });
});
