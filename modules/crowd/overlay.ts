import type { EffectItem } from '@flagstone-engine/client';
import type { ComponentValue } from '@flagstone-engine/sim';
import type { Place } from '../board/input.ts';
import { badgeSpot, MARKERS, PLAYER_BADGE } from '../board/overlay.ts';
import { isStatue } from '../board/view.ts';
import { parseSquare } from '../chess/rules.ts';
import type { Mine, Standing } from './shared.ts';

/** Frames of `rank-and-file:markers`. */
const MARK = { call: 12, ribbon: 13 } as const;

/** The mark on the piece this player called (R33), beside its badge. On a player it is high on their right, clear of the ribbon and the badge. */
export function callMark(mine: ComponentValue<typeof Mine> | undefined, seat: Pick<Place, 'view'> | null): EffectItem[] {
  const square = mine?.call == null ? null : parseSquare(mine.call);
  if (square === null || seat === null || seat.view.state.phase !== 'turn') return [];
  const side = seat.view.position.squares[square]?.side;
  if (side === undefined) return [];
  const { x, y } = badgeSpot(seat.view, square, side);
  const spot = isStatue(seat.view, square, side) ? { x: x + 0.47, y } : { x: x - PLAYER_BADGE.x + 0.25, y: y - PLAYER_BADGE.y - 0.15 };
  return [{ kind: 'sprite', sprite: MARKERS, frame: MARK.call, ...spot, scale: 0.5 }];
}

/** The caller's ribbons (R34), pinned low on their left, whether they are a piece or on the bench. `where` gives a player's tile. */
export function ribbons(
  { ribbons: { chalk, soot } }: ComponentValue<typeof Standing>,
  where: (entity: number) => { readonly x: number; readonly y: number } | undefined,
): EffectItem[] {
  return [chalk, soot].flatMap((wearer) => {
    const at = wearer === null ? undefined : where(wearer.entity);
    return at === undefined ? [] : [{ kind: 'sprite' as const, sprite: MARKERS, frame: MARK.ribbon, x: at.x + 0.75, y: at.y + 0.75, scale: 0.5 }];
  });
}
