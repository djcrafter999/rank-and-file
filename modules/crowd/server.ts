import type {} from '@flagstone-engine/chat/shared';
import type {} from '@flagstone-engine/flags/shared';
import { defineServer } from '@flagstone-engine/server';
import type { EntityId } from '@flagstone-engine/schema';
import { type ComponentValue, OK, reject } from '@flagstone-engine/sim';
import { MatchStarted, MovePlayed } from '../board/shared.ts';
import type { Side } from '../chess/rules.ts';
import { countHonours } from './honours.ts';
import { CrowdMatch } from './match.ts';
import { CalledIt, CallIntent, crowdModule, HeckleIntent, heckleText, honourFlag, Mine, PointOfOrder, PointOfOrderIntent, SIDE_CHANNEL, Standing, titleOf } from './shared.ts';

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

  // Calling (R33). A call may change until the move is chosen, and only its caller is told of it.
  ctx.intent(CallIntent, (_instance, entity, { square }) => {
    // It is the other side's turn exactly when that is why the player may not act.
    const why = board.notNow(entity);
    if (why === null || why === 'forced_move') return reject('your_own_turn');
    const seat = board.seat(entity);
    const match = matches.get(seat?.board ?? '');
    if (why !== 'not_your_turn' || seat === undefined || match === undefined) return reject(why);
    const piece = board.pieceAt(seat.board, square);
    if (piece === null || piece.side === seat.side) return reject('not_their_piece');
    match.calls.set(entity, square);
    return OK;
  });

  // Every turn that does not end the match ends with a move.
  ctx.on(MovePlayed, (instance, { board: id, piece, from, to, by }) => {
    const match = matches.get(id);
    if (match === undefined) return;
    for (const [player, square] of match.calls) {
      // Someone who has left the match since has no call any more.
      if (square !== from || board.seatedAt(player) !== id) continue;
      const called = { board: id, player, piece, from, to };
      instance.events.emit(CalledIt, called);
      ctx.notify(CalledIt, called, [player]);
    }
    match.movePlayed(by === null ? undefined : board.seat(by)?.character);
    match.endTurn();
  });

  const flags = ctx.use('flags');
  countHonours(ctx, flags);

  /** Titles and ribbons on a board, for everyone near (R34). */
  const standingOf = (id: string, match: CrowdMatch): ComponentValue<typeof Standing> => {
    const seats = board.seated(id);
    const wearer = (side: Side) => {
      const seat = match.wearer(seats.filter((s) => s.side === side), ctx.config.ribbonFrom);
      return seat && { entity: seat.entity, name: seat.name };
    };
    const titles = seats.flatMap(({ entity, name }) => {
      const title = titleOf(flags.get(entity, honourFlag('offers_played')));
      return title === null ? [] : [[name, title] as const];
    });
    return { board: id, ribbons: { chalk: wearer('chalk'), soot: wearer('soot') }, titles: Object.fromEntries(titles) };
  };

  // Tells each seated player what is theirs, and everyone near who stands where, when it changes.
  const told = new Map<EntityId, string>();
  const shown = new Map<string, string>();
  ctx.system({
    id: 'crowd:tell',
    after: ['board:run'],
    run(instance) {
      const seated = new Set<EntityId>();
      for (const [id, match] of matches) {
        const about = board.stateEntity(id);
        if (about === undefined || !instance.entities.exists(about)) continue;
        const standing = standingOf(id, match);
        const words = JSON.stringify(standing);
        if (shown.get(id) !== words) {
          shown.set(id, words);
          instance.entities.set(about, Standing, standing);
        }
        for (const seat of board.seated(id)) {
          if (!instance.entities.exists(seat.entity)) continue;
          seated.add(seat.entity);
          const mine = match.mine(seat);
          const text = JSON.stringify(mine);
          if (told.get(seat.entity) === text) continue;
          told.set(seat.entity, text);
          instance.entities.set(seat.entity, Mine, mine);
        }
      }
      for (const entity of told.keys()) if (!seated.has(entity)) told.delete(entity);
    },
  });

  return {};
});
