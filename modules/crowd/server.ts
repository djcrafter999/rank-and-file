import type {} from '@flagstone-engine/chat/shared';
import { defineServer } from '@flagstone-engine/server';
import type { EntityId } from '@flagstone-engine/schema';
import { OK, reject } from '@flagstone-engine/sim';
import type {} from '../board/shared.ts';
import { crowdModule, HeckleIntent, heckleText, SIDE_CHANNEL } from './shared.ts';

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

  return {};
});
