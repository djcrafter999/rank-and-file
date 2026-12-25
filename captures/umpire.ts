import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from './helpers.ts';

/**
 * Hob Quillon calls a match, and opens the rules when clicked.
 *   npx flagstone capture captures/umpire.ts --as ann
 */
export const umpire = capture(async (c) => {
  const { bea, sid } = await match(c, 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq', 'f3', { bea: 'c4', sid: 'c6' });
  c.record();
  await c.wait(3000);
  await c.player.click(...tileOf('f3'));
  await c.player.click(...tileOf('f7'));
  await bea.intent('board:back', { offer: 1 });
  await c.wait(900);
  await c.shot('hob', { clip: 'page' });
  await says(c, 'Checkmate');
  await c.wait(1200);
  await c.stop('hob-mate');
  await c.shot('hob-mate', { clip: 'page' });
  c.expect(sid.heard().some((l) => l.text.startsWith('Hob Quillon: ')), 'Sid did not hear Hob');
  await c.player.click(30, 20);
  await c.wait(600);
  await c.shot('hob-rules', { clip: 'page' });
  const page = await c.player.panel('rules');
  c.expect(page?.includes('Taking a piece') === true, `the rules did not open: ${page}`);
});
