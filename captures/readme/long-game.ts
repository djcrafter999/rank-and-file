import { capture } from '@flagstone-engine/cli';
import { longTile, villagers } from '../helpers.ts';

/** README: a move of the Long Game. */
export const longGame = capture(async (c) => {
  const says = (text: string) =>
    c.waitFor(async () => (await c.player.panel('longturn'))?.includes(text) === true, { message: `the panel did not say "${text}"` });
  const { ulf, una } = await villagers(c, 'upper_cross', { ulf: 'upper_cross', una: 'upper_cross', ned: 'nether_cross' });
  await c.player.press('c');
  await c.wait(400);
  c.record();
  await c.wait(400);
  await c.player.click(...longTile('e2'));
  await c.wait(900);
  await c.player.click(...longTile('e4'));
  await says('offered by ann');
  await c.wait(700);
  await ulf.intent('longgame:offer', { from: 'g1', to: 'f3' });
  await c.wait(900);
  await una.intent('longgame:back', { offer: 1 });
  await c.wait(900);
  // The half hour is over.
  await c.admin('longgame:advance');
  await says('Soot to move');
  await c.wait(2000);
  await c.stop('readme-long-game');
});
