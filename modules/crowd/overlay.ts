import type { EffectItem } from '@flagstone-engine/client';
import type { ComponentValue } from '@flagstone-engine/sim';
import type { Place } from '../board/input.ts';
import { MARKERS } from '../board/overlay.ts';
import { middleOf } from '../board/view.ts';
import { parseSquare } from '../chess/rules.ts';
import type { Mine, Standing } from './shared.ts';

/** Frames of `rank-and-file:markers`. */
const MARK = { call: 12, ribbon: 13 } as const;

/** The mark on the piece this player called (R33), in the corner the badge leaves free. */
export function callMark(mine: ComponentValue<typeof Mine> | undefined, seat: Pick<Place, 'view'> | null): EffectItem[] {
  const square = mine?.call == null ? null : parseSquare(mine.call);
  if (square === null || seat === null || seat.view.state.phase !== 'turn') return [];
  const { x, y } = middleOf(seat.view, square);
  return [{ kind: 'sprite', sprite: MARKERS, frame: MARK.call, x: x - 0.26, y: y - 0.26, scale: 0.6 }];
}

/** The caller's ribbons (R34), beside the badge of a piece and at the same place on someone on the bench. `where` gives a player's tile. */
export function ribbons(
  { ribbons: { chalk, soot } }: ComponentValue<typeof Standing>,
  where: (entity: number) => { readonly x: number; readonly y: number } | undefined,
): EffectItem[] {
  return [chalk, soot].flatMap((wearer) => {
    const at = wearer === null ? undefined : where(wearer.entity);
    return at === undefined ? [] : [{ kind: 'sprite' as const, sprite: MARKERS, frame: MARK.ribbon, x: at.x + 0.22, y: at.y + 0.74, scale: 0.75 }];
  });
}
