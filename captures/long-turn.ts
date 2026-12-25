import { capture } from '@flagstone-engine/cli';
import { longTile, villagers } from './helpers.ts';

/**
 * A turn of the Long Game: an offer by clicks, a back by key, the lectern's panel, and the move.
 *   npx flagstone capture captures/long-turn.ts --as ann
 */
export const longTurn = capture(async (c) => {
  const says = (panel: string, text: string) =>
    c.waitFor(async () => (await c.player.panel(panel))?.includes(text) === true, { message: `${panel} did not say "${text}"` });
  const { ulf, uma, una } = await villagers(c, 'upper_cross', { ulf: 'upper_cross', uma: 'upper_cross', una: 'upper_cross', ned: 'nether_cross' });
  await ulf.intent('longgame:offer', { from: 'g1', to: 'f3' });
  await una.intent('longgame:back', { offer: 1 });
  await c.player.click(...longTile('e2'));
  await c.wait(300);
  await c.player.click(...longTile('e4'));
  await says('longturn', 'offered by ann');
  await uma.intent('longgame:offer', { from: 'd2', to: 'd4' });
  await c.wait(400);
  await c.shot('long-turn', { clip: 'page' });
  await c.player.press('1');
  await c.wait(500);
  await c.shot('long-back', { clip: 'page' });

  // The panel, from the lectern.
  await c.admin('teleport ann 53 46');
  await c.wait(1200);
  await c.player.click(54, 45);
  await says('longgame', 'offered by ulf');
  await c.wait(300);
  await c.shot('long-panel', { clip: 'page' });
  await c.player.click(54, 45);

  await c.admin('teleport ann 48 39');
  await c.wait(1200);
  c.record();
  await c.wait(1200);
  await c.admin('longgame:advance');
  await says('longturn', 'Soot to move');
  await c.wait(2000);
  await c.stop('long-move');
});
