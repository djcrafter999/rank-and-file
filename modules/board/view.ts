import type { ComponentValue } from '@flagstone-engine/sim';
import * as chess from '../chess/rules.ts';
import { localToSquare, type Point } from './layout.ts';
import type { BoardState, Phase } from './shared.ts';

type State = ComponentValue<typeof BoardState>;

/** A board as the browser knows it: what the server sent, read once. */
export interface BoardView {
  readonly state: State;
  readonly position: chess.Position;
  /** The square of a king in check. */
  readonly checked: chess.SquareIndex | null;
}

export const isRunning = (phase: Phase): boolean => phase === 'turn' || phase === 'playing';

/** Reads a board's state; null if its position does not read. */
export function boardView(state: State): BoardView | null {
  const position = chess.readPosition(state.position);
  if (position === null) return null;
  const checked = chess.inCheck(position, position.toMove) ? chess.kingSquare(position, position.toMove) : null;
  return { state, position, checked };
}

/** The square a map tile is on this board, or null. */
export function squareOnBoard({ state }: BoardView, tile: Point): chess.SquareIndex | null {
  const square = localToSquare(state.size, { x: tile.x - state.anchor.x, y: tile.y - state.anchor.y });
  return square === null ? null : chess.squareAt(square.file - 1, square.rank - 1);
}

/** Whether a map tile is in the board's enclosure (design.md, Maps). */
export function inEnclosure({ state }: BoardView, tile: Point): boolean {
  const [x, y] = [tile.x - state.anchor.x, tile.y - state.anchor.y];
  return x >= -5 && y >= -4 && x <= state.size + 6 && y <= state.size + 5;
}
