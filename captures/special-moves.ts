import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from './helpers.ts';

/**
 * The special moves of chess on the Well Dispute.
 *   npx flagstone capture captures/special-moves.ts --as ann
 */
export const specialMoves = capture(async (c) => {
  // Castling: Ann is the king and Bea the rook.
  const bots = await match(c, 'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq', 'e1', { bea: 'h1', sid: 'e8' });
  const { bea } = bots;
  c.record();
  await c.player.click(...tileOf('e1'));
  await c.wait(1200);
  await c.shot('castling-picked', { clip: 'page' });
  await c.player.click(...tileOf('g1'));
  await c.wait(1500);
  await says(c, 'King e1 to g1');
  await bea.intent('board:back', { offer: 1 });
  await says(c, 'Soot to move');
  await c.wait(800);
  await c.stop('castling');
  await c.shot('castling-played', { clip: 'page' });

  // En passant: Ann takes the pawn that steps past.
  const { sid } = await match(c, 'rnbqkbnr/pppppppp/8/4P3/8/8/PPPP1PPP/RNBQKBNR b KQkq', 'e5', { bea: 'e1', sid: 'd7' }, bots);
  c.record();
  await c.wait(3000);
  await sid.intent('board:offer', { from: 'd7', to: 'd5' });
  await says(c, 'Chalk to move');
  await c.wait(700);
  await c.player.click(...tileOf('e5'));
  await c.wait(1000);
  await c.player.click(...tileOf('d6'));
  await c.wait(1200);
  await bea.intent('board:back', { offer: 1 });
  await says(c, 'Soot to move');
  await c.wait(800);
  await c.stop('en-passant');

  // Promotion: a queen or a knight, two offers of one move.
  await match(c, '6k1/3P1ppp/8/8/8/8/5PPP/6K1 w', 'd7', { bea: 'g1', sid: 'g8' }, bots);
  c.record();
  await c.player.click(...tileOf('d8'));
  await c.wait(1300);
  await c.shot('promotion-choices', { clip: 'page' });
  await c.player.click(...tileOf('d7'));
  await says(c, 'becomes Knight');
  await c.wait(800);
  await bea.intent('board:offer', { from: 'd7', to: 'd8' });
  await says(c, 'becomes Queen');
  await c.wait(1300);
  await c.shot('promotion-offers', { clip: 'page' });
  await bea.intent('board:back', { offer: 1 });
  await says(c, 'Soot to move');
  await c.wait(800);
  await c.stop('promotion');
});
