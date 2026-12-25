import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from './helpers.ts';

/**
 * The caller's ribbon, titles in the Players panel, and the honours panel.
 *   npx flagstone capture captures/standing.ts --as ann
 */
export const standing = capture(async (c) => {
  const { bea, sid, tom } = await match(c, 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq', 'f3', {
    bea: 'f1',
    sid: 'c6',
    tom: 'e8',
  });
  const played = { ann: 9, bea: 57, sid: 250, tom: 12 };
  for (const [name, n] of Object.entries(played)) await c.admin(`flags:set ${name} rank-and-file:offers_played ${n}`);
  // Ann's offers are played twice, and Sid's once.
  const turn = async (from: string, to: string) => {
    await c.wait(2800);
    await c.player.click(...tileOf(from));
    await c.player.click(...tileOf(to));
    await says(c, 'offered by ann');
    await bea.intent('board:back', { offer: 1 });
    await says(c, 'Soot to move', 5000);
  };
  await turn('d2', 'd4');
  await c.wait(2800);
  await sid.intent('board:offer', { from: 'e5', to: 'd4' });
  await tom.intent('board:back', { offer: 1 });
  await says(c, 'Chalk to move', 5000);
  await turn('f3', 'd4');
  await c.player.press('r');
  await says(c, 'Soot to move');
  await c.wait(600);
  await c.shot('ribbon', { clip: 'page' });
  await c.player.press('r');
  await c.player.press('h');
  await c.wait(400);
  await c.shot('honours', { clip: 'page' });
});
