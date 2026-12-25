import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from './helpers.ts';

/**
 * Ann calls the piece Soot is about to move, and gets it right.
 *   npx flagstone capture captures/calling.ts --as ann
 */
export const calling = capture(async (c) => {
  const { sid } = await match(c, 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq', 'f3', { bea: 'f1', sid: 'c6' });
  await says(c, 'Which piece will they move?');
  c.record();
  await c.wait(1500);
  await c.player.click(...tileOf('f8'));
  await says(c, 'Your call: Bishop on f8');
  await c.wait(900);
  await c.player.click(...tileOf('g8'));
  await says(c, 'Your call: Knight on g8');
  await c.wait(600);
  await c.shot('call', { clip: 'page' });
  await sid.intent('board:offer', { from: 'g8', to: 'f6' });
  await says(c, 'You called it');
  await c.wait(600);
  await c.shot('called-it', { clip: 'page' });
  await c.wait(1500);
  await c.stop('calling');
});
