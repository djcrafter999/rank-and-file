import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from './helpers.ts';

/**
 * The offer glow, then a capture that promotes with check, and a mate.
 *   npx flagstone capture captures/effects.ts --as ann
 */
export const effects = capture(async (c) => {
  await match(c, '3r3k/2P5/1R6/8/8/8/8/K5R1 w', 'c7', { sid: 'h8' });
  await c.wait(3000);
  c.record();
  await c.wait(400);
  await c.player.click(...tileOf('c7'));
  await c.player.click(...tileOf('d8'));
  await c.player.click(...tileOf('d8'));
  await c.waitFor(async () => (await c.player.panel('turn'))?.includes('Soot to move') === true, { message: 'the pawn did not promote', timeoutMs: 6000 });
  // The king has one move, which plays itself.
  await says(c, 'Chalk to move');
  await c.stop('promotion');
  await c.wait(2600);
  c.record();
  await c.player.click(...tileOf('d8'));
  await c.player.click(...tileOf('g8'));
  await c.wait(700);
  await c.shot('offer-glow', { clip: 'page' });
  await says(c, 'Checkmate');
  await c.wait(700);
  await c.shot('confetti', { clip: 'page' });
  await c.wait(2500);
  await c.stop('mate');
});
