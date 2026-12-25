import { capture } from '@flagstone-engine/cli';

/**
 * The Long Game's stone board from its stands, with the lecterns and the Tally Stone.
 *   npx flagstone capture captures/stone-board.ts --as ann
 */
export const stoneBoard = capture(async (c) => {
  await c.admin('teleport ann 48 38');
  await c.waitFor(async () => (await c.player.at()).x === 48, { message: 'Ann did not arrive' });
  await c.wait(1200);
  await c.shot('stone-board');
});
