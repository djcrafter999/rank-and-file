import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf, villagers } from './helpers.ts';

/**
 * A player with no mouse: a move offered, a promotion, a call, the windows, and an offer in the Long Game.
 *   npx flagstone capture captures/keyboard.ts --as ann
 */
export const keyboard = capture(async (c) => {
  const press = async (...keys: string[]): Promise<void> => {
    for (const key of keys) {
      await c.player.press(key);
      await c.wait(160);
    }
  };
  const isOpen = async (id: string): Promise<boolean> => (await c.player.panel(id)) !== null;
  const stands = async (square: string): Promise<void> => {
    const [x, y] = tileOf(square);
    const at = await c.player.at();
    c.expect(at.x === x && at.y === y, `ann should stand on ${square}, and stands on (${at.x}, ${at.y})`);
  };

  // A new character's first window.
  await c.waitFor(() => isOpen('welcome'), { message: 'the welcome panel did not open' });
  await c.wait(500);
  await c.shot('welcome', { clip: 'page' });
  await press('Escape');
  c.expect(!(await isOpen('welcome')), 'Escape did not close the welcome panel');
  await press('e');
  c.expect(await isOpen('welcome'), 'E did not open the noticeboard');
  await press('Escape');

  // Ann, on e2, offers the knight's move.
  const bots = await match(c, 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq', 'e2', { bea: 'd2', sid: 'e7' });
  c.record();
  await c.wait(600);
  await press('ArrowDown', 'ArrowRight', 'ArrowRight', 'Space');
  await c.wait(600);
  await c.shot('picked', { clip: 'page' });
  await press('ArrowUp', 'ArrowUp', 'ArrowLeft', 'Space');
  await says(c, 'Knight g1 to f3');
  await c.wait(500);
  await c.shot('offered', { clip: 'page' });
  await c.wait(600);
  await stands('e2');
  await bots.bea.intent('board:back', { offer: 1 });
  await says(c, 'Which piece will they move?');
  await c.wait(400);

  // On Soot's turn she calls the pawn on e7.
  await press('ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowLeft', 'Space');
  await says(c, 'Your call: Pawn on e7');
  await c.wait(900);
  await c.stop('offer-and-call');
  await c.shot('called', { clip: 'page' });

  // The nearest thing to read, the Umpire or the signpost, and Escape.
  await press('e');
  c.expect((await isOpen('rules')) || (await isOpen('record')), 'E opened nothing beside the board');
  await c.wait(400);
  await c.shot('near', { clip: 'page' });
  await press('r');
  c.expect(await isOpen('roster'), 'R did not open the Players panel');
  await press('Escape');
  c.expect(!(await isOpen('roster')), 'Escape did not close the panel opened last');
  c.expect((await isOpen('rules')) || (await isOpen('record')), 'Escape closed two windows at once');
  await press('Escape');
  c.expect(!(await isOpen('rules')) && !(await isOpen('record')), 'Escape did not close the last window');

  // A pawn to the last rank, and a knight.
  await match(c, '6k1/3P1ppp/8/8/8/8/5PPP/6K1 w', 'd7', { bea: 'g1', sid: 'g8' }, bots);
  c.record();
  await c.wait(500);
  await press('ArrowUp', 'Space');
  await c.wait(700);
  await press('ArrowDown');
  await c.shot('promotion', { clip: 'page' });
  await c.wait(400);
  await press('Space');
  await says(c, 'becomes Knight');
  await c.wait(900);
  await c.stop('promotion');

  // Beside the Long Game players walk, so Space brings the marker out and Escape puts it away.
  await c.admin('board:reset well_dispute');
  await villagers(c, 'upper_cross', { cat: 'nether_cross' });
  await press('e');
  c.expect((await isOpen('longgame')) || (await isOpen('tally')), 'E opened nothing beside the Long Game');
  await press('Escape');
  const before = await c.player.at();
  await press('Space');
  await c.wait(300);
  await c.shot('long-game', { clip: 'page' });
  await press('ArrowRight', 'ArrowDown');
  const during = await c.player.at();
  c.expect(before.x === during.x && before.y === during.y, 'the arrows walked while the marker was out');
  await press('Escape', 'ArrowUp');
  await c.wait(600);
  const after = await c.player.at();
  c.expect(after.y !== before.y, 'the arrows did not walk after Escape');
});
