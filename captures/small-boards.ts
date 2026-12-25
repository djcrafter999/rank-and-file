import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from './helpers.ts';

/**
 * One against one on the Goose Dispute, to mate, and the choice of a pawn on the Bridge Toll.
 *   npx flagstone capture captures/small-boards.ts --as ann
 */
export const smallBoards = capture(async (c) => {
  const goose = (square: string) => tileOf(square, 'goose_dispute');
  await c.admin(`teleport ann ${goose('d1').join(' ')}`);
  await c.wait(800);
  await c.shot('goose-gathering', { clip: 'page' });
  const { sid } = await match(c, 'rnqknr/ppppp1/3N1p/6/PPPPPP/RNQK1R b', 'd1', { sid: 'd6' }, {}, 'goose_dispute');
  await c.wait(2600);
  c.record();
  await sid.intent('board:offer', { from: 'f6', to: 'f5' });
  await says(c, 'Chalk to move');
  await c.wait(2700);
  await c.player.click(...goose('d4'));
  await c.wait(400);
  await c.shot('goose-offer', { clip: 'page' });
  await c.player.click(...goose('f5'));
  await says(c, 'Checkmate');
  await c.wait(900);
  await c.stop('goose-mate');
  await match(c, '5k/1P4/6/6/6/K5 w', 'b5', { sid: 'f6' }, { sid }, 'bridge_toll');
  await c.player.click(...tileOf('b5', 'bridge_toll'));
  await c.player.click(...tileOf('b6', 'bridge_toll'));
  await c.wait(400);
  await c.shot('bridge-promotion', { clip: 'page' });
});
