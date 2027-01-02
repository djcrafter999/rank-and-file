import { capture } from '@flagstone-engine/cli';
import { match, tileOf } from './helpers.ts';

/** Names of 3 to 11 letters, some alike, one for each square of the two sides except e1. */
const NAMES = `Christopher Bartholomew Annabel Maximilian Wilhelmina Theo Alexandria Player1 Player2 Player3
  Player10 Ben Evangeline Montgomery Persephone Kit Alexander Alexandra Joe Ferdinand Rosalind Gwendolyn
  Benedict Cornelius Margaretha Una Sebastian Josephine Nathaniel Ophelia Zachariah`.split(/\s+/);
const SQUARES = [1, 2, 7, 8].flatMap((rank) => [...'abcdefgh'].map((file) => `${file}${rank}`)).filter((s) => s !== 'e1');

/**
 * The names over two full sides: cut short beside each other, and whole under the mouse.
 *   npx flagstone capture captures/names.ts --as ann --size 960x540
 */
export const names = capture(async (c) => {
  await match(c, 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq', 'e1', Object.fromEntries(NAMES.map((name, i) => [name, SQUARES[i] ?? 'a1'])));
  await c.player.press('c');
  // The Umpire's words about the start have gone by then.
  await c.wait(4500);
  await c.wait(600);
  await c.shot('names', { clip: 'page' });
  await c.player.click(...tileOf('b1'));
  await c.wait(300);
  await c.shot('names-pointed', { clip: 'page' });
});
