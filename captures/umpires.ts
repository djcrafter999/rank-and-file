import { capture } from '@flagstone-engine/cli';
import { match, says, tileOf } from './helpers.ts';

/**
 * Dame Ottoline, Pip and Old Marrow each call a check and a mate, and Pip opens the small-board rules.
 *   npx flagstone capture captures/umpires.ts --as ann
 */
export const umpires = capture(async (c) => {
  const big = { position: '8/k7/6R1/8/8/8/8/K6Q w', me: 'h1', them: 'a7', moves: ['h1h7', 'a7a8', 'g6g8'] };
  const small = { position: '6/k5/4R1/6/6/K4Q w', me: 'f1', them: 'a5', moves: ['f1f5', 'a5a6', 'e4e6'] };
  const sid = await c.bot('sid');
  for (const [name, board, m] of [['ottoline', 'hedge_dispute', big], ['pip', 'goose_dispute', small], ['marrow', 'bridge_toll', small]] as const) {
    const [check, answer, mate] = m.moves.map((move) => [move.slice(0, 2), move.slice(2)] as const);
    if (!check || !answer || !mate) throw new Error('three moves');
    const offer = async ([from, to]: readonly [string, string]) => {
      await c.player.click(...tileOf(from, board));
      await c.player.click(...tileOf(to, board));
    };
    await match(c, m.position, m.me, { sid: m.them }, { sid }, board);
    c.record();
    await c.wait(2000);
    await offer(check);
    await says(c, 'Soot to move');
    await c.wait(700);
    await c.shot(`umpire-${name}`, { clip: 'page' });
    await c.wait(2300);
    await sid.intent('board:offer', { from: answer[0], to: answer[1] });
    await says(c, 'Chalk to move');
    await c.wait(2800);
    await offer(mate);
    await says(c, 'Checkmate');
    await c.wait(1500);
    await c.stop(`umpire-${name}-mate`);
  }
  await c.admin('teleport ann 26 60');
  await c.wait(1500);
  await c.player.click(30, 55);
  await c.wait(500);
  c.expect((await c.player.panel('rules'))?.includes('Los Alamos') === true, 'the small-board page did not open');
  await c.shot('small-rules', { clip: 'page' });
});
