import { capture } from '@flagstone-engine/cli';
import { match, says } from './helpers.ts';

/**
 * A turn that can be read without colour, and a heckle from the wheel with
 * no function key. Put the pictures through a grey filter to check them.
 *   npx flagstone capture captures/without-colour.ts --as ann
 */
export const withoutColour = capture(async (c) => {
  const others = { bea: 'f1', cat: 'd1', eli: 'd2', sid: 'c6', tom: 'e8' };
  const { bea, cat, eli } = await match(c, 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq', 'f3', others);
  await bea.intent('board:offer', { from: 'f1', to: 'e2' });
  await c.wait(200);
  await eli.intent('board:offer', { from: 'd2', to: 'd4' });
  await c.wait(200);
  await cat.intent('board:back', { offer: 2 });
  await c.player.press('2');
  await says(c, 'leads 4');
  await c.wait(300);
  await c.shot('sides-and-offers', { clip: 'page' });
  // With the wheel open a number is a heckle; the back stays where it is.
  await c.player.press('g');
  await says(c, 'Press a number');
  await c.shot('wheel', { clip: 'page' });
  await c.player.press('1');
  await c.waitFor(async () => bea.heard().some((l) => l.from === 'ann' && l.text === 'Push!'), { message: 'nobody heard the wheel' });
  c.expect((await c.player.panel('turn'))?.includes('leads 4') === true, 'the number moved the back as well');
  await c.wait(300);
  await c.shot('wheel-heckle', { clip: 'page' });
});
