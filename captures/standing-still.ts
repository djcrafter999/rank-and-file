import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from './helpers.ts';

/**
 * A piece stands still (R4): with a walking key down since before the match, with one pressed in it, and while typing a W.
 *   npx flagstone capture captures/standing-still.ts --as ann
 */
export const standingStill = capture(async (c) => {
  const stands = async (square: string, when: string): Promise<void> => {
    const [x, y] = tileOf(square);
    const at = await c.player.at();
    c.expect(at.x === x && at.y === y, `${when}, ann should stand on ${square}, and stands on (${at.x}, ${at.y})`);
  };
  const turn = async (): Promise<string> => (await c.player.panel('turn')) ?? '';
  await c.player.press('Escape');

  // Ann is on d4, with free squares all round. Without a match the key does walk her.
  const position = 'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR w KQkq';
  const bots = await match(c, position, 'd4', { bea: 'e2', sid: 'e7' });
  await c.admin('board:reset well_dispute');
  await c.wait(600);
  const before = await c.player.at();
  await c.player.hold('w', 700);
  await c.wait(400);
  c.expect((await c.player.at()).y < before.y, 'W did not walk before the match');

  // W is down when the match starts. Cal stands in the way until then, and the start takes them off the empty square.
  await c.bot('cal');
  await c.admin(`board:set well_dispute ${position}`);
  await c.admin(`teleport cal ${tileOf('d5').join(' ')}`);
  await c.admin(`teleport ann ${tileOf('d4').join(' ')}`);
  await c.wait(400);
  const held = c.player.hold('w', 4000);
  await c.wait(600);
  await c.admin('board:start well_dispute');
  await says(c, 'Chalk to move');
  await c.wait(1500);
  await stands('d4', 'with W down since before the match');
  // Nor does it walk her when the match ends.
  await c.admin('board:reset well_dispute');
  await c.wait(800);
  await stands('d4', 'with W still down after the match');
  await held;

  // Pressed in the match, the same key moves the marker.
  await match(c, position, 'd4', { bea: 'e2', sid: 'e7' }, bots);
  c.record();
  await c.wait(400);
  await c.player.hold('w', 1200);
  await stands('d4', 'with W held');
  await says(c, 'Pieces do not walk');
  await c.player.press('ArrowUp');
  await c.player.press('ArrowRight');
  await c.wait(700);
  await c.stop('marker');
  await c.shot('marker', { clip: 'page' });
  await stands('d4', 'after the arrows');

  // A W typed to the side is a letter.
  await c.player.press('y');
  for (const key of ['w', 'a', 's', 'd']) await c.player.press(key);
  await c.wait(300);
  await c.shot('typing', { clip: 'page' });
  await c.player.press('Enter');
  await c.wait(500);
  await stands('d4', 'after typing');
  c.expect((await turn()).includes('Chalk to move'), 'the match did not go on');
});
