import { capture } from '@flagstone-engine/cli';
import { match, says } from './helpers.ts';

/**
 * A point of order: ten more seconds, once.
 *   npx flagstone capture captures/point-of-order.ts --as ann
 */
export const order = capture(async (c) => {
  await match(c, 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq', 'f3', { bea: 'f1', sid: 'c6' });
  await says(c, 'Press P for 10 more seconds');
  c.record();
  await c.wait(1200);
  await c.player.press('p');
  await says(c, 'Point of order: spent');
  await c.wait(500);
  await c.shot('point-of-order', { clip: 'page' });
  await c.wait(1500);
  await c.stop('point-of-order');
});
