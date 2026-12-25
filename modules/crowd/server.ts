import type {} from '@flagstone-engine/chat/shared';
import { defineServer } from '@flagstone-engine/server';
import type { EntityId } from '@flagstone-engine/schema';
import { OK, reject } from '@flagstone-engine/sim';
import { MatchStarted, MovePlayed } from '../board/shared.ts';
import { CrowdMatch } from './match.ts';
import { crowdModule, HeckleIntent, heckleText, Mine, PointOfOrder, PointOfOrderIntent, SIDE_CHANNEL } from './shared.ts';

export const crowd = defineServer(crowdModule, (ctx) => {
  const board = ctx.use('board');
  const chat = ctx.use('chat');

  // The side channel (R30): the seated players of the sender's side in the sender's match.
  chat.channel({
    id: SIDE_CHANNEL,
    label: 'Side',
    audience: (_instance, sender) => {
      const seat = board.seat(sender);
      if (seat === undefined) return { reject: 'not_seated' };
      return board.seated(seat.board).filter((s) => s.side === seat.side).map((s) => s.entity);
    },
  });

  // Heckles (R31), said on the local channel as the player.
  const heckles = ctx.content('heckles');
  const gap = ctx.world.ticksFor(ctx.config.heckleGapMs);
  const lastHeckle = new Map<EntityId, number>();
  ctx.intent(HeckleIntent, (instance, entity, { heckle: id }) => {
    const heckle = heckles.get(id);
    if (heckle === undefined) return reject('no_such_heckle');
    const at = board.enclosure(entity);
    if (at === undefined) return reject('not_at_a_board');
    const { tick } = ctx.world;
    if (tick - (lastHeckle.get(entity) ?? Number.NEGATIVE_INFINITY) < gap) return reject('too_soon');
    const said = chat.say(instance, entity, 'local', heckleText(heckle, at.size));
    if (!said.ok) return reject(said.code);
    lastHeckle.set(entity, tick);
    return OK;
  });
  ctx.onPlayerLeave((_instance, entity) => {
    lastHeckle.delete(entity);
  });

  /** The match on each board, from its start until the next one starts. */
  const matches = new Map<string, CrowdMatch>();
  ctx.on(MatchStarted, (_instance, { board: id }) => matches.set(id, new CrowdMatch()));

  // Points of order (R32): one a match for each player, and one a turn.
  ctx.intent(PointOfOrderIntent, (instance, entity) => {
    const refused = board.notNow(entity);
    const seat = board.seat(entity);
    const match = matches.get(seat?.board ?? '');
    if (refused !== null || seat === undefined || match === undefined) return reject(refused ?? 'not_seated');
    if (match.orders.has(seat.character)) return reject('order_spent');
    if (match.orderThisTurn) return reject('order_taken');
    match.orders.add(seat.character);
    match.orderThisTurn = true;
    board.extendTurn(seat.board, ctx.config.pointOfOrderMs);
    instance.events.emit(PointOfOrder, { board: seat.board, side: seat.side, player: entity });
    return OK;
  });

  // Every turn that does not end the match ends with a move.
  ctx.on(MovePlayed, (_instance, { board: id }) => matches.get(id)?.endTurn());

  // Tells each seated player what is theirs, when it changes.
  const told = new Map<EntityId, string>();
  ctx.system({
    id: 'crowd:tell',
    after: ['board:run'],
    run(instance) {
      const seated = new Set<EntityId>();
      for (const [id, match] of matches)
        for (const seat of board.seated(id)) {
          if (!instance.entities.exists(seat.entity)) continue;
          seated.add(seat.entity);
          const mine = match.mine(seat);
          const text = JSON.stringify(mine);
          if (told.get(seat.entity) === text) continue;
          told.set(seat.entity, text);
          instance.entities.set(seat.entity, Mine, mine);
        }
      for (const entity of told.keys()) if (!seated.has(entity)) told.delete(entity);
    },
  });

  return {};
});
