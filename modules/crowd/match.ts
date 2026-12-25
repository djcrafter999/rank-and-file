import type { EntityId } from '@flagstone-engine/schema';
import type { ComponentValue } from '@flagstone-engine/sim';
import type { SeatInfo } from '../board/shared.ts';
import type { Mine } from './shared.ts';

/** What the crowd round one match has done. In memory, like the match (R37). */
export class CrowdMatch {
  /** Characters who have raised their point of order, so leaving and coming back gives no second one (R32). */
  readonly orders = new Set<string>();
  /** The running turn has had its point of order. */
  orderThisTurn = false;

  /** Calls on the running turn: the square each player called (R33). */
  readonly calls = new Map<EntityId, string>();

  /** The running turn's move was chosen. */
  endTurn(): void {
    this.calls.clear();
    this.orderThisTurn = false;
  }

  /** What a seated player is told of their own. */
  mine(seat: SeatInfo): ComponentValue<typeof Mine> {
    return { pointOfOrder: !this.orders.has(seat.character), call: this.calls.get(seat.entity) ?? null };
  }
}
