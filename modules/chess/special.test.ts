import { describe, expect, test } from 'vitest';
import {
  applyMove,
  insufficientMaterial,
  legalMoves,
  type Move,
  parseSquare,
  type Position,
  readPosition,
  refusal,
  repetitionKey,
  squareName,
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

describe('R18: en passant', () => {
  const START = '4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1';

  test('a pawn that has just stepped two squares can be taken as if it had stepped one', () => {
    const p = play(read(START), 'd7d5');
    expect(p.enPassant).toBe('d6');
    expect(moves(p, 'e5')).toEqual(['e6', 'd6']);
    const { position, taken, takenOn } = applyMove(p, move('e5d6'));
    expect(taken).toEqual({ side: 'soot', kind: 'pawn' });
    expect(takenOn).toBe(at('d5'));
    expect(writePosition(position)).toBe('4k3/8/3P4/8/8/8/8/4K3 b - - 0 2');
  });

  test('not one move later', () => {
    const p = play(read(START), 'd7d5', 'e1e2', 'e8e7');
    expect(refusal(p, move('e5d6'))).toBe('cannot_go_there');
    expect(moves(p, 'e5')).toEqual(['e6']);
  });

  test('not after a single step, and only by a pawn beside it', () => {
    expect(refusal(play(read('4k3/8/3p4/4P3/8/8/8/4K3 b'), 'd6d5'), move('e5d6'))).toBe('cannot_go_there');
    const p = play(read('4k3/3p4/8/4P1P1/8/8/8/4K3 b'), 'd7d5');
    expect(refusal(p, move('g5d6'))).toBe('cannot_go_there');
    // A knight may land on the square, and takes nothing.
    const n = play(read('4k3/3p4/8/8/2N5/8/8/4K3 b'), 'd7d5');
    expect(applyMove(n, move('c4d6')).taken).toBeNull();
  });

  test('not when it leaves the king attacked along the rank both pawns leave', () => {
    const p = play(read('4k3/3p4/8/K3P2r/8/8/8/8 b'), 'd7d5');
    expect(refusal(p, move('e5d6'))).toBe('king_in_check');
    expect(moves(p, 'e5')).not.toContain('d6');
  });
});

describe('R19: promotion', () => {
  test('a pawn becomes any of four pieces, by stepping or by taking, and a queen if none is named', () => {
    const p = read('3rk3/4P3/8/8/8/8/8/4K3 w');
    expect(legalMoves(p, at('e7')).map((m) => m.promotion)).toEqual(['queen', 'knight', 'rook', 'bishop']);
    const after = (promotion?: 'queen' | 'knight') =>
      applyMove(p, { ...move('e7d8'), ...(promotion && { promotion }) }).position.squares[at('d8')]?.kind;
    expect([after(), after('queen'), after('knight')]).toEqual(['queen', 'queen', 'knight']);
    const soot = read('4k3/8/8/8/8/8/p7/4K3 b');
    expect(writePosition(applyMove(soot, { ...move('a2a1'), promotion: 'rook' }).position)).toBe('4k3/8/8/8/8/8/8/r3K3 w - - 0 2');
  });

  test('no other move changes a piece', () => {
    const p = read('4k3/8/4P3/8/8/8/8/4K3 w');
    expect(applyMove(p, { ...move('e6e7'), promotion: 'rook' })).toMatchObject({ promotion: null });
  });
});

/** The published counts of positions a number of moves on (https://www.chessprogramming.org/Perft_Results). */
test('legal-move counts match the published ones for two test positions', () => {
  const count = (p: Position, depth: number): number => {
    const list = legalMoves(p);
    return depth === 1 ? list.length : list.reduce((n, m) => n + count(applyMove(p, m).position, depth - 1), 0);
  };
  // "Position 2", with castling and en passant.
  const second = read('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
  expect([1, 2, 3].map((d) => count(second, d))).toEqual([48, 2039, 97862]);
  // "Position 4", with promotions as well.
  const fourth = read('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1');
  expect([1, 2, 3].map((d) => count(fourth, d))).toEqual([6, 264, 9467]);
}, 60_000);

describe('R21: automatic draws', () => {
  test('neither side can mate with bare kings, one minor piece, or bishops all on one colour', () => {
    const short = (board: string) => insufficientMaterial(read(`${board} w`));
    for (const board of ['4k3/8/8/8/8/8/8/4K3', '4k3/8/8/8/8/8/8/4KN2', '4kb2/8/8/8/8/8/8/4K3', '4kb2/8/8/8/8/8/8/2B1K3'])
      expect(short(board), board).toBe(true);
    for (const board of [
      '4k3/8/8/8/8/8/8/4KR2',
      '4k3/8/8/8/8/8/4P3/4K3',
      '4kb2/8/8/8/8/8/8/4KB2', // bishops on both colours
      '4k3/8/8/8/8/8/8/4KNN1',
      '4kn2/8/8/8/8/8/8/4KB2',
    ])
      expect(short(board), board).toBe(false);
  });

  test('two positions are the same only with the same rights', () => {
    const key = (line: string) => repetitionKey(read(line));
    expect(key('4k3/8/8/8/8/8/8/R3K3 w Q - 0 1')).toBe(key('4k3/8/8/8/8/8/8/R3K3 w Q - 9 30'));
    expect(key('4k3/8/8/8/8/8/8/R3K3 w Q - 0 1')).not.toBe(key('4k3/8/8/8/8/8/8/R3K3 w - - 0 1'));
    expect(key('4k3/8/8/8/8/8/8/R3K3 w Q - 0 1')).not.toBe(key('4k3/8/8/8/8/8/8/R3K3 b Q - 0 1'));
    // En passant counts only if a pawn could take.
    expect(key('4k3/8/8/3pP3/8/8/8/4K3 w - d6')).not.toBe(key('4k3/8/8/3pP3/8/8/8/4K3 w - -'));
    expect(key('4k3/8/8/3p4/8/8/8/4K3 w - d6')).toBe(key('4k3/8/8/3p4/8/8/8/4K3 w - -'));
  });
});
