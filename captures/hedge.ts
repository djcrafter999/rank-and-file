import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from './helpers.ts';

/**
 * A turn on the Hedge Dispute, with its full minute.
 *   npx flagstone capture captures/hedge.ts --as ann
 */
export const hedge = capture(async (c) => {
  const { bea } = await match(
    c,
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq',
    'e2',
    { bea: 'd2', cat: 'g1', sid: 'e7', tom: 'd7' },
    {},
    'hedge_dispute',
  );
  await c.player.click(...tileOf('e2', 'hedge_dispute'));
  await c.player.click(...tileOf('e4', 'hedge_dispute'));
  await says(c, 'offered by ann');
  await bea.intent('board:offer', { from: 'd2', to: 'd4' });
  await c.wait(500);
  await c.shot('hedge', { clip: 'page' });
});
