import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from '../helpers.ts';

/** README: a full turn with an argument. */
export const turn = capture(async (c) => {
  const others = { bea: 'f1', cat: 'd1', eli: 'd2', sid: 'c6', tom: 'e8' };
  const { bea, cat, eli, sid } = await match(c, 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq', 'f3', others);
  await c.player.press('c');
  // Let the Umpire finish first.
  await c.wait(3500);
  c.record();
  await c.wait(400);
  await c.player.click(...tileOf('f3'));
  await c.wait(900);
  await c.player.click(...tileOf('e5'));
  await says(c, 'offered by ann');
  await eli.say('It is defended!', 'local');
  await c.wait(1200);
  await bea.intent('board:offer', { from: 'f1', to: 'b5' });
  await cat.say('Bishop. Bishop!', 'local');
  await cat.intent('board:back', { offer: 2 });
  await c.wait(1000);
  await sid.intent('crowd:heckle', { heckle: 'rank-and-file:heckle_take_it' });
  await c.wait(1200);
  // Ann is talked round, and more than half the side agrees.
  await c.player.press('F3');
  await c.wait(900);
  await c.player.press('2');
  await says(c, 'Soot to move');
  await c.wait(1800);
  await c.stop('readme-turn');
});
