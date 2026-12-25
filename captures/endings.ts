import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from './helpers.ts';

/**
 * How matches end on the Well Dispute, besides mate.
 *   npx flagstone capture captures/endings.ts --as ann
 */
export const endings = capture(async (c) => {
  // The last piece that could give mate is taken: a draw.
  const bots = await match(c, '7k/8/8/3r4/4B3/8/8/K7 w', 'e4', { sid: 'h8' });
  await c.player.click(...tileOf('d5'));
  await says(c, 'Too few pieces: a draw');
  await c.wait(700);
  await c.shot('draw', { clip: 'page' });

  // The last move before dusk: Soot is a rook down.
  await match(c, '4k3/pppp4/8/8/8/8/PPPP4/R3K3 b - - 0 60', 'e1', { sid: 'e8' }, bots);
  await c.shot('dusk-near', { clip: 'page' });
  await c.wait(2500);
  await bots.sid.intent('board:offer', { from: 'e8', to: 'e7' });
  await says(c, 'Dusk: Chalk wins on points');
  await c.wait(700);
  await c.shot('dusk', { clip: 'page' });

  // Nobody offers a move, so the Umpire plays one.
  await match(c, 'r3k3/8/pppppppp/8/8/PPPPPPPP/8/R3K3 w', 'e1', { sid: 'e8' }, bots);
  await says(c, 'Dither marks (of 3): Chalk 1', 40_000);
  await says(c, 'Soot to move');
  await c.shot('dither', { clip: 'page' });
});
