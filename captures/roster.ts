import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from './helpers.ts';

/**
 * The Players panel, white flags and handshakes.
 *   npx flagstone capture captures/roster.ts --as ann
 */
export const roster = capture(async (c) => {
  const others = { bea: 'd1', cat: 'f1', dan: 'h2', sid: 'e8', tom: 'd5', uma: 'c6' };
  const bots = await match(c, 'r1bqkbnr/ppp1pppp/2n5/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq', 'e4', others);
  await c.wait(2500);
  await c.player.click(...tileOf('e4'));
  await c.player.click(...tileOf('d5'));
  for (const bot of [bots.bea, bots.cat]) await bot.intent('board:back', { offer: 1 });
  await says(c, 'Soot to move');
  await bots.sid.intent('board:switch', { which: 'flag', on: true });
  await bots.bea.intent('board:switch', { which: 'shake', on: true });
  await c.player.press('r');
  await says(c, 'White flags');
  await c.wait(500);
  await c.shot('roster', { clip: 'page' });
  await bots.tom.intent('board:switch', { which: 'flag', on: true });
  await says(c, 'Soot resigns');
  await c.wait(500);
  await c.shot('resigned', { clip: 'page' });
});
