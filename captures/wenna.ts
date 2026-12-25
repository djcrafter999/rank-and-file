import { capture } from '@flagstone-engine/cli';
import { villagers } from './helpers.ts';

/**
 * Wenna Shale tells a move and a check, and a click on her opens the Long Game's panel.
 *   npx flagstone capture captures/wenna.ts --as ann
 */
export const wenna = capture(async (c) => {
  const says = (panel: string, text: string) =>
    c.waitFor(async () => (await c.player.panel(panel))?.includes(text) === true, { message: `${panel} did not say "${text}"` });
  const { una, ned } = await villagers(c, 'upper_cross', { una: 'upper_cross', ned: 'nether_cross' });
  await una.intent('longgame:offer', { from: 'e2', to: 'e4' });
  await c.admin('longgame:advance');
  await ned.intent('longgame:offer', { from: 'f7', to: 'f6' });
  await c.admin('longgame:advance');
  await una.intent('longgame:offer', { from: 'd1', to: 'h5' });
  await c.admin('teleport ann 62 40');
  // The words of the first two moves have left the air by then.
  await c.wait(7000);
  c.record();
  await c.wait(800);
  await c.admin('longgame:advance');
  await says('longturn', 'Soot to move. Check!');
  await c.wait(1200);
  await c.shot('wenna-check', { clip: 'page' });
  await c.wait(1500);
  await c.player.click(60, 38);
  await says('longgame', 'Begun by the first clerk');
  await c.wait(1200);
  await c.stop('wenna');
  await c.shot('wenna-panel', { clip: 'page' });
});
