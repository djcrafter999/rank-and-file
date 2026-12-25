import { capture } from '@flagstone-engine/cli';
import { match, says } from './helpers.ts';

const CHALK = { bea: 'd1', cat: 'a1', dan: 'h1', eli: 'b1', fay: 'c1', gus: 'f1', hal: 'g1', ivy: 'a2', jon: 'b2', kit: 'c2', lou: 'd2', max: 'e2', nan: 'f2', ott: 'g2', pam: 'h2' };

/**
 * A full side with as many offers as a turn holds: all nine and the panel's
 * buttons fit beside the board, and the Players panel keeps its own.
 *   npx flagstone capture captures/nine-offers.ts --as ann --size 960x540
 */
export const nineOffers = capture(async (c) => {
  const bots = await match(c, 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq', 'e1', { ...CHALK, sid: 'e7' });
  await c.player.press('c');
  c.record();
  const offers = ['e2e4', 'd2d4', 'c2c4', 'g1f3', 'b1c3', 'f2f4', 'g2g3', 'b2b3', 'a2a4'];
  const by = [bots.max, bots.lou, bots.kit, bots.hal, bots.eli, bots.nan, bots.ott, bots.jon, bots.ivy];
  for (const [i, move] of offers.entries()) await by[i]?.intent('board:offer', { from: move.slice(0, 2), to: move.slice(2) });
  for (const bot of [bots.bea, bots.cat, bots.dan]) await bot.intent('board:back', { offer: 1 });
  await c.player.press('4');
  await says(c, 'your back');
  await c.wait(600);
  await c.shot('nine-offers', { clip: 'page' });
  // The Players panel lists 16 a side, and its buttons are in sight.
  await c.player.press('r');
  await c.wait(600);
  await c.shot('full-roster', { clip: 'page' });
  await c.stop('nine-offers');
});
