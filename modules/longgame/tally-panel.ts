import type { RecordContent } from '../board/record-panel.ts';
import type { Result } from '../board/records.ts';
import type { Chronicle } from './chronicle.ts';
import { VILLAGES } from './shared.ts';

const BY: Partial<Record<Result['how'], string>> = {
  checkmate: 'checkmate',
  stalemate: 'stalemate',
  repetition: 'third repetition',
  fifty_moves: 'fifty quiet moves',
  material: 'too few pieces',
};
const { upper_cross: UPPER, nether_cross: NETHER } = VILLAGES;

/** What the Tally Stone says (`rank-and-file:panel_tally`), for the panel that also shows a board's record. */
export function tallyContent({ chalk, soot, draws, games }: Chronicle): RecordContent {
  return {
    title: 'Between the villages',
    history: 'Every Long Game ever finished here, cut in stone so that nobody can remember it differently.',
    rules: `Each game lists its moves, and how many of ${UPPER.name} and of ${NETHER.name} had a say.`,
    totals: [
      { name: UPPER.name, count: chalk },
      { name: NETHER.name, count: soot },
      { name: 'Drawn', count: draws },
    ],
    results: games.map(({ number, winner, how, moves, backers }) => ({
      text: `${number}. ${winner === null ? 'Drawn' : winner === UPPER.side ? UPPER.name : NETHER.name}, ${BY[how] ?? how}`,
      detail: `${moves} ${moves === 1 ? 'move' : 'moves'}, ${backers.chalk} and ${backers.soot}`,
    })),
    empty: 'No Long Game has ended yet. Give it time.',
  };
}
