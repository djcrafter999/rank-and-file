import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from '../helpers.ts';

/** README: a promotion. */
export const promotion = capture(async (c) => {
  const { bea } = await match(c, '6k1/3P1ppp/8/8/8/8/5PPP/6K1 w', 'd7', { bea: 'g1', sid: 'g8' });
  await c.player.press('c');
  await c.wait(3500);
  c.record();
  await c.wait(400);
  await c.player.click(...tileOf('d8'));
  await c.wait(1400);
  await c.player.click(...tileOf('d8'));
  await says(c, 'becomes Queen');
  await c.wait(900);
  await bea.intent('board:back', { offer: 1 });
  await says(c, 'Checkmate: Chalk wins');
  await c.wait(1500);
  await c.stop('readme-promotion');
});
