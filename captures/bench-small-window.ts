import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from './helpers.ts';

/**
 * A small window: Ann is taken, and the panel says where the whole board is
 * in sight. From there Ann offers a move on its far side.
 *   npx flagstone capture captures/bench-small-window.ts --as ann
 */
export const benchSmallWindow = capture(async (c) => {
  const { sid } = await match(c, 'r2qk3/ppp2ppp/8/3p4/4P3/8/PPP4P/R2QK2R b', 'e4', { bea: 'd1', sid: 'd5' });
  await c.wait(2000);
  c.record();
  await sid.intent('board:offer', { from: 'd5', to: 'e4' });
  await says(c, 'You are on the bench');
  await says(c, 'Walk to the front row of the stands on its right');
  await c.wait(1000);
  await c.shot('bench-small-window', { clip: 'page' });
  // The stands are under the panel at first, so the way there is round the corner of the board.
  await c.player.walkTo(31, 30);
  await c.player.walkTo(31, 23);
  await c.player.walkTo(31, 20);
  await says(c, 'Press C to fold it away');
  await c.wait(1000);
  await c.player.press('c');
  await c.waitFor(async () => (await c.player.panel('turn'))?.includes('fold it away') === false, { message: 'the panel still asks to fold the chat' });
  // The queen goes from the near side of the board to the far one.
  await c.player.click(...tileOf('d1'));
  await c.wait(600);
  await c.player.click(...tileOf('d8'));
  await says(c, 'offered by ann');
  await c.wait(1000);
  await c.shot('bench-small-window-stands', { clip: 'page' });
  await c.stop('bench-small-window');
});
