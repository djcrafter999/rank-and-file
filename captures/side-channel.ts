import { capture } from '@flagstone-engine/cli';
import { match, says } from './helpers.ts';

/**
 * Key Y types to the side channel.
 *   npx flagstone capture captures/side-channel.ts --as ann
 */
export const side = capture(async (c) => {
  const { bea, sid } = await match(c, 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq', 'f3', { bea: 'f1', sid: 'c6' });
  await c.wait(500);
  await bea.say('Knight takes. Trust me.', 'crowd:side');
  await sid.say('They are after the pawn.', 'crowd:side');
  await c.wait(400);
  await c.player.press('y');
  for (const key of 'no wait') await c.player.press(key === ' ' ? 'Space' : key);
  await c.wait(300);
  await c.shot('side-typing', { clip: 'page' });
  await c.player.press('Enter');
  await c.wait(700);
  c.expect(bea.heard().some((l) => l.channel === 'crowd:side' && l.text === 'no wait'), 'bea did not hear ann');
  c.expect(!sid.heard().some((l) => l.text === 'no wait'), 'sid heard ann');
  await says(c, 'Chalk to move');
  await c.shot('side-sent', { clip: 'page' });
});
