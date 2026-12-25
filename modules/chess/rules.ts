/**
 * The rules of chess with no world in them (docs/design.md, R16 and on).
 * Pure functions over plain values: the server decides with them, and the
 * browser lights up squares with them.
 */

export const KINDS = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'] as const;
export type Kind = (typeof KINDS)[number];
/** Chalk is chess's white, Soot its black. */
export type Side = 'chalk' | 'soot';

export interface Piece {
  readonly side: Side;
  readonly kind: Kind;
}

/** Chess, or the Los Alamos chess of the small boards: 6 by 6, no bishops, no pawn's double step, no castling (R36). */
export const VARIANTS = ['standard', 'los_alamos'] as const;
export type Variant = (typeof VARIANTS)[number];

/** Squares a side. */
export const VARIANT_SIZE: Readonly<Record<Variant, number>> = { standard: 8, los_alamos: 6 };

/**
 * A square by index: a1 is 0, b1 is 1, a2 is 8, h8 is 63. A small board is
 * the corner from a1 to f6 of the same grid, so a square has one index on
 * every board.
 */
export type SquareIndex = number;

export interface Position {
  readonly variant: Variant;
  /** 64 squares, a1 first. Those off a small board are always empty. */
  readonly squares: readonly (Piece | null)[];
  readonly toMove: Side;
  /** Castling rights as standard notation writes them (`KQkq` or `-`): which kings and rooks have not moved. */
  readonly castling: string;
  /** The square a pawn has just stepped over, as notation writes it (`e3` or `-`): where it may be taken en passant. */
  readonly enPassant: string;
  /** Moves by either side since a capture or a pawn move. */
  readonly quietMoves: number;
  /** Starts at 1 and goes up after Soot's move. */
  readonly moveNumber: number;
}

/** What a pawn may become, the usual choice first (R19). */
export const PROMOTIONS = ['queen', 'knight', 'rook', 'bishop'] as const;
export type Promotion = (typeof PROMOTIONS)[number];

/** What a pawn may become under a variant's rules: no bishop on a small board (R36). */
export const promotionsOf = (variant: Variant): readonly Promotion[] =>
  variant === 'standard' ? PROMOTIONS : PROMOTIONS.filter((kind) => kind !== 'bishop');

export interface Move {
  readonly from: SquareIndex;
  readonly to: SquareIndex;
  /** What a pawn that reaches the last rank becomes. Left out there, it is a queen. */
  readonly promotion?: Promotion;
}

export interface Applied {
  readonly position: Position;
  /** What moved, as it was before the move. */
  readonly piece: Piece;
  /** What a pawn became, if it did (R19). */
  readonly promotion: Promotion | null;
  /** What was taken, if anything. */
  readonly taken: Piece | null;
  /** Where it stood: the destination, except en passant (R18). */
  readonly takenOn: SquareIndex | null;
  /** In castling, the rook's own move (R17). */
  readonly rook: Move | null;
}

/** Squares in a row of the grid that indexes count on. */
const SIZE = 8;
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const SMALL_START = 'rnqknr/pppppp/6/6/PPPPPP/RNQKNR w - - 0 1';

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

/** A move as one word, `e2e4`, or `e7e8q` for a pawn that becomes a queen. */
export const writeMove = ({ from, to, promotion }: Move): string =>
  squareName(from) + squareName(to) + (promotion === undefined ? '' : LETTERS[promotion]);

/** Reads a move written that way, or null. */
export function readMove(text: string): Move | null {
  const [from, to] = [parseSquare(text.slice(0, 2)), parseSquare(text.slice(2, 4))];
  const letter = text.slice(4);
  const promotion = PROMOTIONS.find((kind) => LETTERS[kind] === letter);
  if (from === null || to === null || (letter !== '' && promotion === undefined)) return null;
  return promotion === undefined ? { from, to } : { from, to, promotion };
}

/** Whether a square is on a variant's board. */
export const isOnBoard = (variant: Variant, square: SquareIndex): boolean =>
  square >= 0 && fileOf(square) < VARIANT_SIZE[variant] && rankOf(square) < VARIANT_SIZE[variant];

/** Writes a position as one line of standard chess notation (FEN). A small board has 6 rows of 6. */
export function writePosition(p: Position): string {
  const size = VARIANT_SIZE[p.variant];
  const rows: string[] = [];
  for (let rank = size - 1; rank >= 0; rank--) {
    let row = '';
    let empty = 0;
    for (let file = 0; file < size; file++) {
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

/**
 * Reads a line of standard chess notation; the number of rows tells the
 * variant. The last four fields may be left out. Null if it is not one, or
 * has what a small board's rules leave out (R36).
 */
export function readPosition(line: string): Position | null {
  const [board, side = 'w', castling = '-', enPassant = '-', quiet = '0', number = '1', ...rest] = line.trim().split(/\s+/);
  if (board === undefined || rest.length > 0 || (side !== 'w' && side !== 'b')) return null;
  if (!/^(-|K?Q?k?q?)$/.test(castling) || castling === '') return null;
  if (!/^(-|[a-h][36])$/.test(enPassant) || !/^\d+$/.test(quiet) || !/^[1-9]\d*$/.test(number)) return null;
  const rows = board.split('/');
  const variant = VARIANTS.find((v) => VARIANT_SIZE[v] === rows.length);
  if (variant === undefined || (variant === 'los_alamos' && (castling !== '-' || enPassant !== '-'))) return null;
  const size = rows.length;
  const squares: (Piece | null)[] = new Array(SIZE * SIZE).fill(null);
  for (const [i, row] of rows.entries()) {
    let file = 0;
    for (const ch of row) {
      if (/[1-8]/.test(ch)) {
        file += Number(ch);
        continue;
      }
      const kind = KINDS.find((k) => LETTERS[k] === ch.toLowerCase());
      if (kind === undefined || file >= size || (variant === 'los_alamos' && kind === 'bishop')) return null;
      squares[squareAt(file, size - 1 - i)] = { side: ch === ch.toLowerCase() ? 'soot' : 'chalk', kind };
      file++;
    }
    if (file !== size) return null;
  }
  return {
    variant,
    squares,
    toMove: side === 'w' ? 'chalk' : 'soot',
    castling,
    enPassant,
    quietMoves: Number(quiet),
    moveNumber: Number(number),
  };
}

/** The position every match of a variant starts from. */
export function startPosition(variant: Variant = 'standard'): Position {
  const p = readPosition(variant === 'standard' ? START : SMALL_START);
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

/** A position's pieces, and the board they stand on. */
type Pieces = Pick<Position, 'variant' | 'squares'>;

/** Squares a piece could step to by its own movement, stopping at pieces, ignoring check. */
function reach({ variant, squares }: Pieces, from: SquareIndex, piece: Piece): SquareIndex[] {
  const size = VARIANT_SIZE[variant];
  const onBoard = (file: number, rank: number): boolean => file >= 0 && rank >= 0 && file < size && rank < size;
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
      const home = piece.side === 'chalk' ? 1 : size - 2;
      if (onBoard(f, r + up) && !squares[squareAt(f, r + up)]) {
        out.push(squareAt(f, r + up));
        if (variant === 'standard' && r === home && !squares[squareAt(f, r + 2 * up)]) out.push(squareAt(f, r + 2 * up));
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
      slide(DIAGONAL, size);
      break;
    case 'rook':
      slide(ORTHOGONAL, size);
      break;
    case 'queen':
      slide([...ORTHOGONAL, ...DIAGONAL], size);
      break;
    case 'king':
      slide([...ORTHOGONAL, ...DIAGONAL], 1);
      break;
  }
  return out;
}

interface Castling {
  readonly right: string;
  readonly side: Side;
  readonly king: Move;
  readonly rook: Move;
  /** Every square between the king and the rook. */
  readonly between: readonly SquareIndex[];
  /** Where the king stands, passes and lands. */
  readonly path: readonly SquareIndex[];
}

/** The four ways to castle (R17), written as the king's two-square move. */
const CASTLINGS: readonly Castling[] = (['chalk', 'soot'] as const).flatMap((side) => {
  const rank = side === 'chalk' ? 0 : SIZE - 1;
  const at = (file: number): SquareIndex => squareAt(file, rank);
  return [
    { right: 'k', king: { from: at(4), to: at(6) }, rook: { from: at(7), to: at(5) }, between: [at(5), at(6)], path: [at(4), at(5), at(6)] },
    { right: 'q', king: { from: at(4), to: at(2) }, rook: { from: at(0), to: at(3) }, between: [at(1), at(2), at(3)], path: [at(4), at(3), at(2)] },
  ].map((c) => ({ ...c, side, right: side === 'chalk' ? c.right.toUpperCase() : c.right }));
});

/** The castling a move is, if it is a king's two-square move from its first square. There is none on a small board (R36). */
function castlingOf({ variant, squares }: Pieces, { from, to }: Move): Castling | undefined {
  const piece = squares[from];
  if (variant !== 'standard' || piece?.kind !== 'king') return undefined;
  return CASTLINGS.find((c) => c.side === piece.side && c.king.from === from && c.king.to === to);
}

/** Why a side may not castle that way, or null if it may (R17). */
function castlingRefusal(p: Position, c: Castling): Refusal | null {
  const rook = p.squares[c.rook.from];
  if (!p.castling.includes(c.right) || rook?.kind !== 'rook' || rook.side !== c.side) return 'castling_moved';
  if (c.between.some((s) => p.squares[s])) return 'blocked';
  return c.path.some((s) => isAttacked(p, s, otherSide(c.side))) ? 'castling_attacked' : null;
}

/** The square of the pawn a move takes en passant, or null if it is no such move (R18). */
function enPassantOn(p: Position, { from, to }: Move): SquareIndex | null {
  const piece = p.squares[from];
  if (piece?.kind !== 'pawn' || piece.side !== p.toMove || p.squares[to] || squareName(to) !== p.enPassant) return null;
  const up = piece.side === 'chalk' ? 1 : -1;
  if (rankOf(to) !== rankOf(from) + up || Math.abs(fileOf(to) - fileOf(from)) !== 1) return null;
  const passed = squareAt(fileOf(to), rankOf(from));
  const pawn = p.squares[passed];
  return pawn?.kind === 'pawn' && pawn.side !== piece.side ? passed : null;
}

/** Whether a move takes a pawn to the last rank (R19). */
export function promotes(p: Position, { from, to }: Move): boolean {
  const piece = p.squares[from];
  return piece?.kind === 'pawn' && rankOf(to) === (piece.side === 'chalk' ? VARIANT_SIZE[p.variant] - 1 : 0);
}

/** A move as the rules list it: a queen where a promotion names no piece, and no choice where there is none (R19). */
export function fullMove(p: Position, { from, to, promotion = 'queen' }: Move): Move {
  return promotes(p, { from, to }) ? { from, to, promotion } : { from, to };
}

export const sameMove = (a: Move, b: Move): boolean => a.from === b.from && a.to === b.to && a.promotion === b.promotion;

/** Moves of the side to move by piece movement alone, ignoring check, castling and en passant (R16). In a fixed order: a1 first. */
export function pieceMoves(p: Position, from?: SquareIndex): Move[] {
  const out: Move[] = [];
  for (const [square, piece] of p.squares.entries()) {
    if (piece === null || piece.side !== p.toMove || (from !== undefined && from !== square)) continue;
    for (const to of reach(p, square, piece))
      if (promotes(p, { from: square, to })) for (const promotion of promotionsOf(p.variant)) out.push({ from: square, to, promotion });
      else out.push({ from: square, to });
  }
  return out;
}

/** Plays a move and returns the next position. The move must be one the rules list; only its from-square is checked. */
export function applyMove(p: Position, move: Move): Applied {
  const { from, to, promotion = null } = fullMove(p, move);
  const piece = p.squares[from] ?? null;
  if (piece === null) throw new Error(`No piece stands on ${squareName(from)}.`);
  const takenOn = enPassantOn(p, { from, to }) ?? (p.squares[to] ? to : null);
  const taken = takenOn === null ? null : (p.squares[takenOn] ?? null);
  const twoSteps = piece.kind === 'pawn' && Math.abs(to - from) === 2 * SIZE;
  const rook = castlingOf(p, { from, to })?.rook ?? null;
  const squares = [...p.squares];
  squares[from] = null;
  if (takenOn !== null) squares[takenOn] = null;
  squares[to] = promotion === null ? piece : { side: piece.side, kind: promotion };
  if (rook !== null) {
    squares[rook.to] = squares[rook.from] ?? null;
    squares[rook.from] = null;
  }
  return {
    piece,
    promotion,
    taken,
    takenOn,
    rook,
    position: {
      variant: p.variant,
      squares,
      toMove: otherSide(p.toMove),
      castling: castlingAfter(p.castling, from, to),
      enPassant: twoSteps ? squareName((from + to) / 2) : '-',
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

/** Whether a piece of `by` attacks the square. */
export function isAttacked(p: Pieces, square: SquareIndex, by: Side): boolean {
  // Look back from the square: a piece attacks it if the same kind standing here would reach that piece.
  const me = otherSide(by);
  for (const kind of KINDS)
    for (const to of reach(p, square, { side: me, kind })) {
      const there = p.squares[to] ?? null;
      if (there?.side === by && there.kind === kind) return true;
    }
  return false;
}

/** The square of a side's king, or null if it has none (some test positions). */
export function kingSquare(p: Position, side: Side): SquareIndex | null {
  const i = p.squares.findIndex((s) => s?.kind === 'king' && s.side === side);
  return i < 0 ? null : i;
}

/** Whether a side's king is attacked. */
export function inCheck(p: Position, side: Side): boolean {
  const king = kingSquare(p, side);
  return king !== null && isAttacked(p, king, otherSide(side));
}

const leavesKingAttacked = (p: Position, move: Move): boolean => inCheck(applyMove(p, move).position, p.toMove);

/** Every legal move of the side to move, or of one of its pieces, in a fixed order (R15). */
export function legalMoves(p: Position, from?: SquareIndex): Move[] {
  const target = parseSquare(p.enPassant);
  const passing = [...p.squares.keys()]
    .filter((s) => target !== null && (from === undefined || from === s))
    .map((s) => ({ from: s, to: target ?? s }))
    .filter((m) => enPassantOn(p, m) !== null);
  const moves = [...pieceMoves(p, from), ...passing].filter((m) => !leavesKingAttacked(p, m));
  for (const c of CASTLINGS)
    if (
      c.side === p.toMove &&
      (from === undefined || from === c.king.from) &&
      castlingOf(p, c.king) !== undefined &&
      castlingRefusal(p, c) === null
    )
      moves.push(c.king);
  return moves;
}

/** Why a move is refused (R15). */
export type Refusal =
  | 'not_your_piece'
  | 'cannot_go_there'
  | 'blocked'
  | 'king_in_check'
  | 'castling_moved'
  | 'castling_attacked'
  | 'no_such_promotion';

/** Why a move is not legal for the side to move, or null if it is. */
export function refusal(p: Position, move: Move): Refusal | null {
  const piece = p.squares[move.from] ?? null;
  if (piece === null || piece.side !== p.toMove) return 'not_your_piece';
  if (promotes(p, move) && move.promotion !== undefined && !promotionsOf(p.variant).includes(move.promotion))
    return 'no_such_promotion';
  if (reach(p, move.from, piece).includes(move.to) || enPassantOn(p, move) !== null)
    return leavesKingAttacked(p, move) ? 'king_in_check' : null;
  const castling = castlingOf(p, move);
  if (castling !== undefined) return castlingRefusal(p, castling);
  // Could it go there if nothing else stood on the board?
  const alone: (Piece | null)[] = new Array(SIZE * SIZE).fill(null);
  alone[move.from] = piece;
  return reach({ variant: p.variant, squares: alone }, move.from, piece).includes(move.to) ? 'blocked' : 'cannot_go_there';
}

export interface Status {
  /** The side to move is in check. */
  readonly check: boolean;
  /** How the game is over, if it is (R20). */
  readonly end: 'checkmate' | 'stalemate' | null;
}

/** What a position means for the side to move (R20). */
export function statusOf(p: Position): Status {
  const check = inCheck(p, p.toMove);
  if (legalMoves(p).length > 0) return { check, end: null };
  return { check, end: check ? 'checkmate' : 'stalemate' };
}

/** The same for two positions that count as one for repetition: pieces, side to move, castling and en passant rights (R21). */
export function repetitionKey(p: Position): string {
  const [board, side, castling] = writePosition(p).split(' ');
  // The right to take en passant counts only if a pawn could use it.
  const passing = p.enPassant !== '-' && legalMoves(p).some((m) => enPassantOn(p, m) !== null);
  return `${board} ${side} ${castling} ${passing ? p.enPassant : '-'}`;
}

/** Neither side can give mate: bare kings, one knight or bishop, or bishops all on one colour (R21). On a small board: bare kings or one knight. */
export function insufficientMaterial(p: Position): boolean {
  const others = [...p.squares.entries()].flatMap(([square, piece]) =>
    piece === null || piece.kind === 'king' ? [] : [{ square, kind: piece.kind }],
  );
  if (others.length <= 1) return others.every((o) => o.kind === 'knight' || o.kind === 'bishop');
  const colour = (square: SquareIndex): number => (fileOf(square) + rankOf(square)) % 2;
  return others.every((o) => o.kind === 'bishop' && colour(o.square) === colour(others[0]?.square ?? 0));
}

export type AutomaticDraw = 'repetition' | 'fifty_moves' | 'material';

/** Why a position is drawn at once, or null (R21). `times` is how often it has stood on the board, this time included. */
export function automaticDraw(p: Position, times: number): AutomaticDraw | null {
  if (insufficientMaterial(p)) return 'material';
  if (times >= 3) return 'repetition';
  // Counted by either side's moves: 50 each.
  return p.quietMoves >= 100 ? 'fifty_moves' : null;
}

/** What a side's pieces are worth together, at the points given for each kind (R22). */
export const material = (p: Position, side: Side, points: Readonly<Record<Kind, number>>): number =>
  p.squares.reduce((n, piece) => n + (piece?.side === side ? points[piece.kind] : 0), 0);
