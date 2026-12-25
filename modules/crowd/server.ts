import type {} from '@flagstone-engine/chat/shared';
import { defineServer } from '@flagstone-engine/server';
import type {} from '../board/shared.ts';
import { crowdModule, SIDE_CHANNEL } from './shared.ts';

export const crowd = defineServer(crowdModule, (ctx) => {
  const board = ctx.use('board');

  // The side channel (R30): the seated players of the sender's side in the sender's match.
  ctx.use('chat').channel({
    id: SIDE_CHANNEL,
    label: 'Side',
    audience: (_instance, sender) => {
      const seat = board.seat(sender);
      if (seat === undefined) return { reject: 'not_seated' };
      return board.seated(seat.board).filter((s) => s.side === seat.side).map((s) => s.entity);
    },
  });

  return {};
});
