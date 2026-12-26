import { capture } from '@flagstone-engine/cli';
import { match, says } from './helpers.ts';

/**
 * What the turn panel says when a partner moves their back away from their
 * own offer, when the other side offers a draw, and at dusk. Two a side on
 * the Goose Dispute.
 *   npx flagstone capture captures/clear-moments.ts --as ann --size 960x540
 */
export const clearMoments = capture(async (c) => {
  const seats = { bea: 'a1', sid: 'd6', tom: 'a5' };
  const bots = await match(c, '3k2/ppp3/6/6/PPP3/R2K2 w - - 0 31', 'd1', seats, {}, 'goose_dispute');
  await c.player.press('c');
  // Bea offers twice, so her back leaves her first offer for the second.
  await bots.bea.intent('board:offer', { from: 'a1', to: 'b1' });
  await bots.bea.intent('board:offer', { from: 'c2', to: 'c3' });
  await says(c, 'c2 to c3');
  await c.wait(500);
  await c.shot('partner-moved', { clip: 'page' });
  for (const bot of [bots.sid, bots.tom]) await bot.intent('board:switch', { which: 'shake', on: true });
  await says(c, 'Soot offers a draw');
  await c.wait(500);
  await c.shot('draw-offered', { clip: 'page' });

  // The last move before dusk: Soot is a rook down.
  await match(c, '3k2/ppp3/6/6/PPP3/R2K2 b - - 0 40', 'd1', seats, bots, 'goose_dispute');
  await c.wait(2500);
  await bots.sid.intent('board:offer', { from: 'd6', to: 'e6' });
  await bots.tom.intent('board:back', { offer: 1 });
  await says(c, 'Dusk: Chalk wins on points');
  await c.wait(700);
  await c.shot('dusk-result', { clip: 'page' });
});
