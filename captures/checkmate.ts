import { capture } from '@flagstone-engine/cli';

/** The tile of a square of the Well Dispute: a1 is (21,24). */
const tileOf = (square: string): [number, number] => [
  21 + 'abcdefgh'.indexOf(square.charAt(0)),
  25 - Number(square.charAt(1)),
];

/**
 * The last move of the four-move mate: the browser player is Chalk's queen,
 * takes on f7, and the match ends.
 *   npx flagstone capture captures/checkmate.ts --as ann
 */
export const checkmate = capture(async (c) => {
  const cat = await c.bot('cat');
  await c.bot('sid');
  await c.bot('tom');
  await c.admin('board:set well_dispute r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w');
  const seats = { [c.player.name]: 'h5', cat: 'c4', sid: 'e8', tom: 'f7' };
  for (const [name, square] of Object.entries(seats)) await c.admin(`teleport ${name} ${tileOf(square).join(' ')}`);
  await c.wait(500);
  await c.admin('board:start well_dispute');
  const says = (text: string) => async () => (await c.player.panel('turn'))?.includes(text) === true;
  await c.waitFor(says('Chalk to move'), { message: 'the match did not start' });
  c.record();
  await c.wait(1000);
  await c.player.click(...tileOf('h5'));
  await c.wait(900);
  await c.shot('queen-moves', { clip: 'page' });
  await c.player.click(...tileOf('f7'));
  await c.wait(900);
  await cat.intent('board:back', { offer: 1 });
  await c.waitFor(says('Checkmate: Chalk wins'), { message: 'the match did not end' });
  await c.wait(1200);
  await c.stop('checkmate');
  await c.shot('checkmate', { clip: 'page' });
  // The last position stays while everyone is free: Ann walks off, and a statue stands in for the queen (R29).
  await c.player.walkTo(30, 22);
  await c.wait(600);
  await c.shot('checkmate-stays', { clip: 'page' });
  await c.waitFor(says('Gathering'), { message: 'the board did not open again', timeoutMs: 20_000 });
  await c.wait(400);
  await c.shot('open-again', { clip: 'page' });
});
