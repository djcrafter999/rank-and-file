import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from './helpers.ts';

/**
 * How matches end on the Well Dispute, besides mate.
 *   npx flagstone capture captures/endings.ts --as ann
 */
export const endings = capture(async (c) => {
  // The last piece that could give mate is taken: a draw.
  await match(c, '7k/8/8/3r4/4B3/8/8/K7 w', 'e4', { sid: 'h8' });
  await c.player.click(...tileOf('d5'));
  await says(c, 'Too few pieces: a draw');
  await c.wait(700);
  await c.shot('draw', { clip: 'page' });
});
