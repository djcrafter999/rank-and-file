import type { EffectItem } from '@flagstone-engine/client';
import type { ComponentValue } from '@flagstone-engine/sim';
import type { Place } from '../board/input.ts';
import { MARKERS } from '../board/overlay.ts';
import { middleOf } from '../board/view.ts';
import { parseSquare } from '../chess/rules.ts';
import type { Mine } from './shared.ts';

/** Frames of `rank-and-file:markers`. */
const MARK = { call: 12 } as const;

/** The mark on the piece this player called (R33), in the corner the badge leaves free. */
export function callMark(mine: ComponentValue<typeof Mine> | undefined, seat: Pick<Place, 'view'> | null): EffectItem[] {
  const square = mine?.call == null ? null : parseSquare(mine.call);
  if (square === null || seat === null || seat.view.state.phase !== 'turn') return [];
  const { x, y } = middleOf(seat.view, square);
  return [{ kind: 'sprite', sprite: MARKERS, frame: MARK.call, x: x - 0.26, y: y - 0.26, scale: 0.6 }];
}
