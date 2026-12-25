import { capture } from '@flagstone-engine/cli';
import { villagers } from './helpers.ts';

/**
 * Three Long Games to their mates, the last on camera, the Tally Stone, and the honours of a player who backed once.
 *   npx flagstone capture captures/tally.ts --as ann
 */
export const tally = capture(async (c) => {
  const says = (panel: string, text: string) =>
    c.waitFor(async () => (await c.player.panel(panel))?.includes(text) === true, { message: `${panel} did not say "${text}"` });
  const bots = await villagers(c, 'upper_cross', { una: 'upper_cross', ulf: 'upper_cross', ned: 'nether_cross', nan: 'nether_cross' });
  type Name = keyof typeof bots;
  const play = async (moves: readonly (readonly [Name, string])[]) => {
    for (const [name, move] of moves) {
      await bots[name].intent('longgame:offer', { from: move.slice(0, 2), to: move.slice(2) });
      await c.admin('longgame:advance');
    }
  };
  const FOOLS = [['una', 'f2f3'], ['ned', 'e7e5'], ['ulf', 'g2g4']] as const;
  const FOUR_MOVES = [['una', 'e2e4'], ['ned', 'e7e5'], ['ulf', 'f1c4'], ['nan', 'b8c6'], ['una', 'd1h5'], ['ned', 'g8f6']] as const;
  await play([...FOOLS, ['nan', 'd8h4']]);
  await c.admin('longgame:advance');
  await play(FOUR_MOVES);
  // The player's own voice is on the mate.
  await bots.ulf.intent('longgame:offer', { from: 'h5', to: 'f7' });
  await says('longturn', 'offered by ulf');
  await c.player.press('1');
  await c.wait(500);
  await c.admin('longgame:advance');
  await c.admin('longgame:advance');
  await play(FOOLS);
  await says('longturn', 'Soot to move');
  await bots.ned.intent('longgame:offer', { from: 'd8', to: 'h4' });
  await c.wait(500);
  c.record();
  await c.wait(1200);
  await c.admin('longgame:advance');
  await says('longturn', 'Checkmate: Soot wins');
  await c.wait(2000);
  await c.stop('long-mate');

  await c.admin('teleport ann 61 41');
  await c.wait(1200);
  await c.player.click(60, 40);
  await says('tally', '3. Nether Cross, checkmate');
  await c.wait(300);
  await c.shot('tally', { clip: 'page' });
  await c.player.click(60, 40);
  await c.player.press('h');
  await says('honours', 'Long Game wins');
  await c.wait(300);
  await c.shot('long-honours', { clip: 'page' });
});
