import type { Side } from '../chess/rules.ts';

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A square of a board: file 1 is the west column (a), rank 1 the south row. */
export interface Square {
  readonly file: number;
  readonly rank: number;
}

/** Where everything of a board enclosure is, as offsets from the board's anchor (design.md, Maps). */
export interface BoardLayout {
  /** Squares a side: 8 or 6. */
  readonly size: number;
  /** The rope ring without its gates. */
  readonly rope: readonly Point[];
  readonly gates: readonly Point[];
  readonly bench: Readonly<Record<Side, readonly Point[]>>;
  readonly stands: readonly Point[];
  /** Where the Umpire stands. */
  readonly umpire: Point;
  readonly signpost: Point;
  /** The enclosure's corners, both included. */
  readonly enclosure: { readonly from: Point; readonly to: Point };
}

function cells(x0: number, y0: number, x1: number, y1: number): Point[] {
  const out: Point[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push({ x, y });
  return out;
}

/** The layout of a board of `size` squares a side. */
export function boardLayout(size: number): BoardLayout {
  const far = size + 1;
  const mid = size / 2;
  const gates = [0, far].flatMap((y) => [
    { x: mid, y },
    { x: mid + 1, y },
  ]);
  const ring = cells(0, 0, far, far).filter((p) => p.x === 0 || p.y === 0 || p.x === far || p.y === far);
  return {
    size,
    rope: ring.filter((p) => !gates.some((g) => g.x === p.x && g.y === p.y)),
    gates,
    bench: { chalk: cells(1, size + 3, size, size + 4), soot: cells(1, -3, size, -2) },
    stands: [...cells(-4, 0, -2, far), ...cells(size + 3, 0, size + 5, far)],
    umpire: { x: size + 2, y: mid },
    signpost: { x: -1, y: size + 2 },
    enclosure: { from: { x: -5, y: -4 }, to: { x: size + 6, y: size + 5 } },
  };
}

/** A square's tile, as an offset from the anchor. */
export const squareToLocal = (size: number, { file, rank }: Square): Point => ({ x: file, y: size + 1 - rank });

/** The square at an offset from the anchor, or null outside the squares. */
export function localToSquare(size: number, { x, y }: Point): Square | null {
  if (x < 1 || y < 1 || x > size || y > size) return null;
  return { file: x, rank: size + 1 - y };
}

/** Whether a square is dark. a1 is. */
export const isDark = ({ file, rank }: Square): boolean => (file + rank) % 2 === 0;

/** Whether a map tile is in the enclosure of a board that stands at `anchor`: the board, its benches, its stands and the grass between. */
export function isInEnclosure({ enclosure: { from, to } }: BoardLayout, anchor: Point, tile: Point): boolean {
  const [x, y] = [tile.x - anchor.x, tile.y - anchor.y];
  return x >= from.x && x <= to.x && y >= from.y && y <= to.y;
}

/** Whether a map tile is inside the rope of a board that stands at `anchor`: the squares, the rope itself and the gates. */
export function isInsideRope({ size }: BoardLayout, anchor: Point, tile: Point): boolean {
  const [x, y] = [tile.x - anchor.x, tile.y - anchor.y];
  return x >= 0 && y >= 0 && x <= size + 1 && y <= size + 1;
}
