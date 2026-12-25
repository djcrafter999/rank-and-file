import type { FlagsApi } from '@flagstone-engine/flags/shared';
import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { MatchEnded, MoveBacked, MovePlayed, OfferMade, SteppedIn } from '../board/shared.ts';
import { LongGameHonoured } from '../longgame/shared.ts';
import { CalledIt, type crowdModule, type Honour, honourFlag, PointOfOrder } from './shared.ts';

/** Counts honours (R35): each goes up by 1 when the event its row of docs/content.md names happens to a player. */
export function countHonours(ctx: ServerContext<typeof crowdModule>, flags: FlagsApi): void {
  const add = (player: number | null, honour: Honour, by = 1): void => {
    if (player !== null && by > 0) flags.add(player as EntityId, honourFlag(honour), by);
  };
  ctx.on(OfferMade, (_instance, { player }) => add(player, 'offers_made'));
  ctx.on(MovePlayed, (_instance, { by, mover, loser, taken, check, mate, promotion }) => {
    add(by, 'offers_played');
    if (taken !== null) add(mover, 'captures');
    add(loser, 'times_taken');
    if (promotion !== undefined) add(mover, 'promotions');
    // A mate is a check too.
    if (check) add(mover, 'checks_given');
    if (mate) add(mover, 'mates_delivered');
  });
  ctx.on(MoveBacked, (_instance, { players }) => {
    for (const player of players) add(player, 'backed_right');
  });
  ctx.on(CalledIt, (_instance, { player }) => add(player, 'called_it'));
  ctx.on(PointOfOrder, (_instance, { player }) => add(player, 'points_of_order'));
  ctx.on(SteppedIn, (_instance, { player }) => add(player, 'stepped_in'));
  ctx.on(LongGameHonoured, (_instance, { player, votes, wins }) => {
    add(player, 'longgame_votes', votes);
    add(player, 'longgame_wins', wins);
  });
  ctx.on(MatchEnded, (_instance, { winner, players }) => {
    for (const { entity, side } of players) {
      add(entity, 'games_played');
      if (winner === null) add(entity, 'games_drawn');
      else if (winner === side) add(entity, 'games_won');
    }
  });
}
