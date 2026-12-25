import type { ComponentValue } from '@flagstone-engine/sim';
import type { Place } from '../board/input.ts';
import * as chess from '../chess/rules.ts';
import type { Mine } from './shared.ts';

type MineValue = ComponentValue<typeof Mine>;

/** The turn panel's line about this player's point of order (R32). Empty except on their own side's turn, the only time it can be raised. */
export function orderNote(mine: MineValue | undefined, seat: Pick<Place, 'view' | 'side'> | null, addsMs: number): string {
  if (mine === undefined || seat === null) return '';
  const { state, position } = seat.view;
  if (state.phase !== 'turn' || position.toMove !== seat.side) return '';
  return mine.pointOfOrder ? `Need time? Press P for ${addsMs / 1000} more seconds, once a match.` : 'Point of order: spent';
}

/** The turn panel's line about this player's call (R33). Empty except on the other side's turn. */
export function callNote(
  mine: MineValue | undefined,
  seat: Pick<Place, 'view' | 'side'> | null,
  names: Readonly<Record<chess.Kind, string>>,
): string {
  if (mine === undefined || seat === null) return '';
  const { state, position } = seat.view;
  if (state.phase !== 'turn' || position.toMove === seat.side) return '';
  if (mine.call === null) return 'Which piece will they move? Click it to call it.';
  const piece = position.squares[chess.parseSquare(mine.call) ?? 0];
  return `Your call: ${piece ? names[piece.kind] : 'piece'} on ${mine.call}`;
}
