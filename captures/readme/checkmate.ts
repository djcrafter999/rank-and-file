import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from '../helpers.ts';

/** README: a checkmate, with confetti. */
export const checkmate = capture(async (c) => {
  const others = { cat: 'c4', bea: 'e1', sid: 'e8', tom: 'f7' };
  const { cat, bea } = await match(c, 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq', 'h5', others);
  await c.player.press('c');
  await c.wait(3500);
  c.record();
  await c.wait(400);
  await c.player.click(...tileOf('h5'));
  await c.wait(900);
  await c.player.click(...tileOf('f7'));
  await c.wait(900);
  await cat.intent('board:back', { offer: 1 });
  await bea.intent('board:back', { offer: 1 });
  await says(c, 'Checkmate: Chalk wins');
  await c.wait(2800);
  await c.stop('readme-checkmate');
});
