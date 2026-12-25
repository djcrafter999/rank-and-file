import { capture } from '@flagstone-engine/cli';
import { match } from './helpers.ts';

/**
 * Heckles over heads, and the rules page about speaking up.
 *   npx flagstone capture captures/heckles.ts --as ann
 */
export const heckles = capture(async (c) => {
  const others = { bea: 'f1', cat: 'd1', sid: 'c6', tom: 'e8' };
  const { bea, sid, tom } = await match(c, 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq', 'f3', others);
  const eve = await c.bot('eve');
  await c.admin('teleport eve 18 21');
  await c.wait(600);
  const heckle = (bot: typeof bea, name: string) => bot.intent('crowd:heckle', { heckle: `rank-and-file:heckle_${name}` });
  c.record();
  await c.wait(400);
  await c.player.press('F3');
  await c.wait(500);
  await heckle(eve, 'take_it');
  await c.wait(400);
  await heckle(sid, 'mind_out');
  await heckle(tom, 'hold');
  await c.wait(400);
  await heckle(bea, 'whose_idea');
  await c.wait(200);
  await c.shot('heckles', { clip: 'page' });
  c.expect(eve.heard().some((l) => l.from === 'ann' && l.text === 'Not me!'), 'eve did not hear ann');
  await c.wait(2500);
  await c.stop('heckles');
});
