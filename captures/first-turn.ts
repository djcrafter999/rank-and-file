import { capture } from '@flagstone-engine/cli';

/** The tile of a square of the Well Dispute: a1 is (21,24). */
const tileOf = (square: string): [number, number] => [
  21 + 'abcdefgh'.indexOf(square.charAt(0)),
  25 - Number(square.charAt(1)),
];

/**
 * One full turn on the Well Dispute, played with the mouse and keys as a
 * person would: the browser player offers a move and backs, two others back
 * it, the clock runs and the move is played.
 *   npx flagstone capture captures/first-turn.ts --as ann
 */
export const firstTurn = capture(async (c) => {
  const seats = { bea: 'd2', cat: 'f1', eli: 'h2', sid: 'e7', tom: 'd7' };
  const bots = {
    bea: await c.bot('bea'),
    cat: await c.bot('cat'),
    eli: await c.bot('eli'),
    sid: await c.bot('sid'),
    tom: await c.bot('tom'),
  };
  for (const [name, square] of Object.entries(seats)) await c.admin(`teleport ${name} ${tileOf(square).join(' ')}`);
  await c.admin(`teleport ${c.player.name} 24 23`);
  await c.wait(800);
  await c.shot('gathering', { clip: 'page' });
  await c.player.walkTo(...tileOf('e2'));
  await c.waitFor(async () => (await c.player.panel('turn'))?.includes('Starting') === true, {
    message: 'the countdown did not start',
  });
  await c.admin('board:start well_dispute');
  await c.waitFor(async () => (await c.player.panel('turn'))?.includes('Chalk to move') === true, {
    message: 'the match did not start',
  });
  c.record();
  await c.wait(1500);

  // Pick the pawn, then a dotted square: an offer.
  await c.player.click(...tileOf('e2'));
  await c.wait(900);
  await c.shot('picked', { clip: 'page' });
  await c.player.click(...tileOf('e4'));
  await c.waitFor(async () => (await c.player.panel('turn'))?.includes('Pawn e2 to e4') === true, {
    message: 'the offer did not show',
  });
  await c.wait(900);
  await bots.bea.intent('board:offer', { from: 'g1', to: 'f3' });
  await c.wait(900);
  // Ann changes her mind, and back again.
  await c.player.press('2');
  await c.waitFor(async () => (await c.player.panel('turn'))?.includes('backed by') === true);
  await c.wait(900);
  await c.player.press('1');
  await c.wait(700);
  await bots.cat.intent('board:back', { offer: 1 });
  await c.wait(1200);
  await c.shot('offers', { clip: 'page' });
  await bots.eli.intent('board:back', { offer: 1 });
  await c.waitFor(async () => (await c.player.panel('turn'))?.includes('Soot to move') === true, {
    message: 'the move was not played',
  });
  const [x, y] = tileOf('e4');
  const at = await c.player.at();
  c.expect(at.x === x && at.y === y, `ann should stand on e4, and stands on (${at.x}, ${at.y})`);
  await c.wait(1200);
  await c.stop('first-turn');
  await c.shot('played', { clip: 'page' });
});
