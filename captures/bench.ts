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
  await says(c, 'on the bench');
  // The panel says so while the move is still being played.
  await says(c, 'Chalk to move');
  await c.wait(600);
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

  // On Soot's turn Ann picks a statue and steps in for it.
  await says(c, 'Click a statue and press B');
  c.record();
  await c.wait(600);
  await c.player.click(...tileOf('a1'));
  await says(c, 'Press B to step in');
  await c.wait(900);
  await c.shot('step-in-picked', { clip: 'page' });
  await c.player.press('b');
  await c.wait(1500);
  const [x, y] = tileOf('a1');
  const at = await c.player.at();
  c.expect(at.x === x && at.y === y, `ann should stand on a1, and stands on (${at.x}, ${at.y})`);
  await c.stop('step-in');

  // Bea goes away, and a statue takes the queen's square at once.
  bea.close();
  await c.waitFor(async () => !(await c.admin('board:state well_dispute')).includes('bea'), {
    message: 'bea did not leave the match',
  });
  await c.wait(600);
  await c.shot('left', { clip: 'page' });
  // Back in the world, Bea is on the bench.
  await c.bot('bea');
  await c.wait(1000);
  await c.shot('returned', { clip: 'page' });
});
