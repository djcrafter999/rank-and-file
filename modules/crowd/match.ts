import type { ComponentValue } from '@flagstone-engine/sim';
import type { SeatInfo } from '../board/shared.ts';
import type { Mine } from './shared.ts';

/** What the crowd round one match has done. In memory, like the match (R37). */
export class CrowdMatch {
  /** Characters who have raised their point of order, so leaving and coming back gives no second one (R32). */
  readonly orders = new Set<string>();
  /** The running turn has had its point of order. */
  orderThisTurn = false;

  /** The running turn's move was chosen. */
  endTurn(): void {
    this.orderThisTurn = false;
  }

  /** What a seated player is told of their own. */
  mine(seat: SeatInfo): ComponentValue<typeof Mine> {
    return { pointOfOrder: !this.orders.has(seat.character) };
  }
}
