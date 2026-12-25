import type { ComponentValue } from '@flagstone-engine/sim';
import * as chess from '../chess/rules.ts';
import { boardLayout, localToSquare, type Point, squareToLocal } from './layout.ts';
import type { BoardRoster, BoardState, Phase } from './shared.ts';

type State = ComponentValue<typeof BoardState>;
export type RosterPlayer = ComponentValue<typeof BoardRoster>['players'][number];

/** A board as the browser knows it: what the server sent, read once. */
export interface BoardView {
  readonly state: State;
  readonly position: chess.Position;
  /** Everyone seated, in the order they were seated. */
  readonly players: readonly RosterPlayer[];
  /** The square of a king in check. */
  readonly checked: chess.SquareIndex | null;
}

export const isRunning = (phase: Phase): boolean => phase === 'turn' || phase === 'playing';

/** Reads a board's state; null if its position does not read. */
export function boardView(state: State, players: readonly RosterPlayer[] = []): BoardView | null {
  const position = chess.readPosition(state.position);
  if (position === null) return null;
  const checked = chess.inCheck(position, position.toMove) ? chess.kingSquare(position, position.toMove) : null;
  return { state, position, players, checked };
}

/** The square a map tile is on this board, or null. */
export function squareOnBoard({ state }: BoardView, tile: Point): chess.SquareIndex | null {
  const square = localToSquare(state.size, { x: tile.x - state.anchor.x, y: tile.y - state.anchor.y });
  return square === null ? null : chess.squareAt(square.file - 1, square.rank - 1);
}

/** The middle of a square on the map, in tiles. */
export function middleOf({ state }: BoardView, square: chess.SquareIndex): Point {
  const p = squareToLocal(state.size, { file: chess.fileOf(square) + 1, rank: chess.rankOf(square) + 1 });
  return { x: state.anchor.x + p.x + 0.5, y: state.anchor.y + p.y + 0.5 };
}

/** Whether a map tile is in the board's enclosure (design.md, Maps). */
export function inEnclosure({ state }: BoardView, tile: Point): boolean {
  const [x, y] = [tile.x - state.anchor.x, tile.y - state.anchor.y];
  return x >= -5 && y >= -4 && x <= state.size + 6 && y <= state.size + 5;
}

/** Whether a square holds a side's piece with no player: one that can be stepped in for (R25). */
export function isStatue({ position, players }: BoardView, square: chess.SquareIndex, side: chess.Side): boolean {
  const name = chess.squareName(square);
  return position.squares[square]?.side === side && !players.some((p) => p.square === name);
}

/** The side whose bench a map tile is on, or null. */
export function benchOf({ state }: BoardView, tile: Point): chess.Side | null {
  const { bench } = boardLayout(state.size);
  const on = (side: chess.Side): boolean =>
    bench[side].some((p) => p.x + state.anchor.x === tile.x && p.y + state.anchor.y === tile.y);
  return on('chalk') ? 'chalk' : on('soot') ? 'soot' : null;
}
