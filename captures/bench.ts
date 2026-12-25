import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from './helpers.ts';

/**
 * The bench: Ann is taken and argues on from there.
 *   npx flagstone capture captures/bench.ts --as ann
 */
export const bench = capture(async (c) => {
  const { sid, bea } = await match(c, 'r2qk3/ppp2ppp/8/3p4/4P3/8/PPP2PPP/R2QK3 b', 'e4', { bea: 'd1', sid: 'd5' });
  c.record();
  await c.wait(2500);
  await sid.intent('board:offer', { from: 'd5', to: 'e4' });
  await says(c, 'You are on the bench');
  await c.wait(1000);
  // Ann offers the queen's move from the bench, and Bea backs it.
  await c.player.click(...tileOf('d1'));
  await c.wait(800);
  await c.player.click(...tileOf('d4'));
  await says(c, 'offered by ann');
  await c.wait(1000);
  await c.shot('bench', { clip: 'page' });
  await bea.intent('board:back', { offer: 1 });
  await c.wait(2500);
  await c.stop('bench');
});
