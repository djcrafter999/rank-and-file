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

  /** Offers played in this match by character, and when the last was, counted in moves (R34). */
  private readonly played = new Map<string, { readonly count: number; readonly move: number }>();
  private moves = 0;

  /** A move was played that this character offered, or nobody did. */
  movePlayed(by: string | undefined): void {
    this.moves++;
    if (by !== undefined) this.played.set(by, { count: (this.played.get(by)?.count ?? 0) + 1, move: this.moves });
  }

  /** Of one side's seated players, the one with the most offers played, if at least `from`. A tie goes to whoever got there first (R34). */
  wearer(side: readonly SeatInfo[], from: number): SeatInfo | null {
    const of = (seat: SeatInfo) => this.played.get(seat.character) ?? { count: 0, move: 0 };
    const [best] = side
      .filter((seat) => of(seat).count >= from)
      .sort((a, b) => of(b).count - of(a).count || of(a).move - of(b).move);
    return best ?? null;
  }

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
