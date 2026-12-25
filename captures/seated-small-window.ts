import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from './helpers.ts';

/**
 * A small window: from each corner of a big board, every other corner can be clicked.
 *   npx flagstone capture captures/seated-small-window.ts --as ann
 */
export const seatedSmallWindow = capture(async (c) => {
  const bots = {};
  const corners = ['h8', 'a1', 'a8', 'h1'];
  for (const [i, corner] of corners.entries()) {
    await match(c, 'R6R/8/3k4/8/8/3K4/8/R6R b', corner, { bea: 'd3', sid: 'd6' }, bots);
    if (i === 0) {
      await says(c, 'Press C to fold it away');
      await c.player.press('c');
      await c.wait(500);
    }
    await c.shot(`seated-${corner}`, { clip: 'page' });
    // A click on a tile that a panel covers, or that is out of the window, fails the capture.
    for (const other of corners) if (other !== corner) await c.player.click(...tileOf(other));
    c.expect((await c.player.panel('turn'))?.includes('cuts off') === false, `the board should be in sight from ${corner}`);
  }
});
