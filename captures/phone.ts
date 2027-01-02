import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from './helpers.ts';

/**
 * A page as narrow as a phone's: the turn panel lies along the top, off the
 * board, and gives no advice that a phone can't follow.
 *   npx flagstone capture captures/phone.ts --as ann --size 390x844
 */
export const phone = capture(async (c) => {
  const bots = await match(c, 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq', 'e1', { bea: 'f1', cat: 'd2', dan: 'e2', sid: 'd7' });
  await bots.bea.intent('board:offer', { from: 'g1', to: 'f3' });
  await bots.cat.intent('board:offer', { from: 'd2', to: 'd4' });
  await bots.dan.intent('board:offer', { from: 'e2', to: 'e4' });
  await c.player.press('2');
  await says(c, 'your back');
  await c.wait(600);
  await c.shot('phone', { clip: 'page' });
  c.expect((await c.player.panel('turn'))?.includes('cuts off') === false, 'the panel should not say to zoom the page out');
  // A click on a tile that a panel covers fails the capture: the far rank is in sight.
  for (const square of ['b8', 'e8', 'g8']) await c.player.click(...tileOf(square));
});
