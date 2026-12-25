/**
 * The rules of chess with no world in them (docs/design.md, R16 and on).
 * Pure functions over plain values: the server decides with them, and the
 * browser lights up squares with them.
 *
 * Not here yet: castling, en passant and promotion (milestone M2), and the
 * small boards (M4). Until M2 a pawn that reaches the last rank stays a pawn.
 */

export const KINDS = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'] as const;
export type Kind = (typeof KINDS)[number];
/** Chalk is chess's white, Soot its black. */
export type Side = 'chalk' | 'soot';

export interface Piece {
  readonly side: Side;
  readonly kind: Kind;
}

/** A square by index: a1 is 0, b1 is 1, a2 is 8, h8 is 63. */
export type SquareIndex = number;

export interface Position {
  /** 64 squares, a1 first. */
  readonly squares: readonly (Piece | null)[];
  readonly toMove: Side;
  /** Castling rights as standard notation writes them (`KQkq` or `-`). Kept, not used until M2. */
  readonly castling: string;
  /** The square an en passant capture would land on, as notation writes it. Kept, not used until M2. */
  readonly enPassant: string;
  /** Moves by either side since a capture or a pawn move. */
  readonly quietMoves: number;
  /** Starts at 1 and goes up after Soot's move. */
  readonly moveNumber: number;
}

export interface Move {
  readonly from: SquareIndex;
  readonly to: SquareIndex;
}

export interface Applied {
  readonly position: Position;
  readonly piece: Piece;
  /** The piece that stood on the destination, if any. */
  readonly taken: Piece | null;
}

export const SIZE = 8;
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const otherSide = (side: Side): Side => (side === 'chalk' ? 'soot' : 'chalk');
/** File and rank count from 0 here. */
export const fileOf = (square: SquareIndex): number => square % SIZE;
export const rankOf = (square: SquareIndex): number => Math.floor(square / SIZE);
export const squareAt = (file: number, rank: number): SquareIndex => rank * SIZE + file;

/** `e4` for a square. */
export const squareName = (square: SquareIndex): string => `${'abcdefgh'[fileOf(square)]}${rankOf(square) + 1}`;

/** The square called `e4`, or null. */
export function parseSquare(name: string): SquareIndex | null {
  const m = /^([a-h])([1-8])$/.exec(name);
  if (m === null) return null;
  return squareAt('abcdefgh'.indexOf(m[1] ?? ''), Number(m[2]) - 1);
}

const LETTERS: Readonly<Record<Kind, string>> = {
  pawn: 'p',
  knight: 'n',
  bishop: 'b',
  rook: 'r',
  queen: 'q',
  king: 'k',
};

/** Writes a position as one line of standard chess notation (FEN). */
export function writePosition(p: Position): string {
  const rows: string[] = [];
  for (let rank = SIZE - 1; rank >= 0; rank--) {
    let row = '';
    let empty = 0;
    for (let file = 0; file < SIZE; file++) {
      const piece = p.squares[squareAt(file, rank)] ?? null;
      if (piece === null) {
        empty++;
        continue;
      }
      if (empty > 0) row += empty;
      empty = 0;
      row += piece.side === 'chalk' ? LETTERS[piece.kind].toUpperCase() : LETTERS[piece.kind];
    }
    rows.push(empty > 0 ? row + empty : row);
  }
  const side = p.toMove === 'chalk' ? 'w' : 'b';
  return `${rows.join('/')} ${side} ${p.castling} ${p.enPassant} ${p.quietMoves} ${p.moveNumber}`;
}

/** Reads a line of standard chess notation. The last four fields may be left out. Null if it is not one. */
export function readPosition(line: string): Position | null {
  const [board, side = 'w', castling = '-', enPassant = '-', quiet = '0', number = '1', ...rest] = line.trim().split(/\s+/);
  if (board === undefined || rest.length > 0 || (side !== 'w' && side !== 'b')) return null;
  if (!/^(-|K?Q?k?q?)$/.test(castling) || castling === '') return null;
  if (!/^(-|[a-h][36])$/.test(enPassant) || !/^\d+$/.test(quiet) || !/^[1-9]\d*$/.test(number)) return null;
  const rows = board.split('/');
  if (rows.length !== SIZE) return null;
  const squares: (Piece | null)[] = new Array(SIZE * SIZE).fill(null);
  for (const [i, row] of rows.entries()) {
    let file = 0;
    for (const ch of row) {
      if (/[1-8]/.test(ch)) {
        file += Number(ch);
        continue;
      }
      const kind = KINDS.find((k) => LETTERS[k] === ch.toLowerCase());
      if (kind === undefined || file >= SIZE) return null;
      squares[squareAt(file, SIZE - 1 - i)] = { side: ch === ch.toLowerCase() ? 'soot' : 'chalk', kind };
      file++;
    }
    if (file !== SIZE) return null;
  }
  return {
    squares,
    toMove: side === 'w' ? 'chalk' : 'soot',
    castling,
    enPassant,
    quietMoves: Number(quiet),
    moveNumber: Number(number),
  };
}

/** The position every standard match starts from. */
export function startPosition(): Position {
  const p = readPosition(START);
  if (p === null) throw new Error('The starting position does not read.');
  return p;
}

const ORTHOGONAL = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;
const DIAGONAL = [
  [1, 1],
  [1, -1],
  [-1, -1],
  [-1, 1],
] as const;
const KNIGHT = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
] as const;

const onBoard = (file: number, rank: number): boolean => file >= 0 && rank >= 0 && file < SIZE && rank < SIZE;

/** Squares a piece could step to by its own movement, stopping at pieces, ignoring check. */
function reach(squares: Position['squares'], from: SquareIndex, piece: Piece): SquareIndex[] {
  const out: SquareIndex[] = [];
  const f = fileOf(from);
  const r = rankOf(from);
  const slide = (steps: readonly (readonly [number, number])[], far: number): void => {
    for (const [df, dr] of steps)
      for (let n = 1; n <= far && onBoard(f + df * n, r + dr * n); n++) {
        const to = squareAt(f + df * n, r + dr * n);
        const there = squares[to] ?? null;
        if (there?.side !== piece.side) out.push(to);
        if (there !== null) break;
      }
  };
  switch (piece.kind) {
    case 'pawn': {
      const up = piece.side === 'chalk' ? 1 : -1;
      const home = piece.side === 'chalk' ? 1 : SIZE - 2;
      if (onBoard(f, r + up) && !squares[squareAt(f, r + up)]) {
        out.push(squareAt(f, r + up));
        if (r === home && !squares[squareAt(f, r + 2 * up)]) out.push(squareAt(f, r + 2 * up));
      }
      for (const df of [-1, 1]) {
        if (!onBoard(f + df, r + up)) continue;
        const there = squares[squareAt(f + df, r + up)] ?? null;
        if (there !== null && there.side !== piece.side) out.push(squareAt(f + df, r + up));
      }
      break;
    }
    case 'knight':
      slide(KNIGHT, 1);
      break;
    case 'bishop':
      slide(DIAGONAL, SIZE);
      break;
    case 'rook':
      slide(ORTHOGONAL, SIZE);
      break;
    case 'queen':
      slide([...ORTHOGONAL, ...DIAGONAL], SIZE);
      break;
    case 'king':
      slide([...ORTHOGONAL, ...DIAGONAL], 1);
      break;
  }
  return out;
}

/** Moves of the side to move by piece movement alone, ignoring check (R16). In a fixed order: a1 first. */
export function pieceMoves(p: Position, from?: SquareIndex): Move[] {
  const out: Move[] = [];
  for (const [square, piece] of p.squares.entries()) {
    if (piece === null || piece.side !== p.toMove || (from !== undefined && from !== square)) continue;
    for (const to of reach(p.squares, square, piece)) out.push({ from: square, to });
  }
  return out;
}

/** Plays a move and returns the next position. The move must be one the rules list; only its from-square is checked. */
export function applyMove(p: Position, { from, to }: Move): Applied {
  const piece = p.squares[from] ?? null;
  if (piece === null) throw new Error(`No piece stands on ${squareName(from)}.`);
  const taken = p.squares[to] ?? null;
  const squares = [...p.squares];
  squares[from] = null;
  squares[to] = piece;
  return {
    piece,
    taken,
    position: {
      squares,
      toMove: otherSide(p.toMove),
      castling: castlingAfter(p.castling, from, to),
      enPassant: '-',
      quietMoves: taken !== null || piece.kind === 'pawn' ? 0 : p.quietMoves + 1,
      moveNumber: p.moveNumber + (p.toMove === 'soot' ? 1 : 0),
    },
  };
}

/** A king or rook that leaves its corner, or a rook taken there, gives up its castling rights. */
function castlingAfter(rights: string, from: SquareIndex, to: SquareIndex): string {
  const lost: Readonly<Record<string, string>> = { a1: 'Q', h1: 'K', e1: 'KQ', a8: 'q', h8: 'k', e8: 'kq' };
  const gone = (lost[squareName(from)] ?? '') + (lost[squareName(to)] ?? '');
  const left = [...rights].filter((c) => c !== '-' && !gone.includes(c)).join('');
  return left === '' ? '-' : left;
}
