import { z } from '@flagstone-engine/schema';
import * as chess from '../chess/rules.ts';

/** A Long Game as the module's store keeps it (R38). The position is the start with the moves played on it. */
export const SavedGameSchema = z.strictObject({
  /** Where it began, in chess notation. */
  start: z.string(),
  /** Every move so far, as `writeMove` writes them. */
  moves: z.array(z.string()),
});
export type SavedGame = z.output<typeof SavedGameSchema>;

/** One Long Game: the position and how it came about. It knows nothing of the world, which `run.ts` keeps in step with it. */
export class LongGame {
  position: chess.Position;
  readonly start: string;
  readonly moves: chess.Move[] = [];

  constructor(start: string = chess.START) {
    const position = chess.readPosition(start);
    if (position === null || position.variant !== 'standard') throw new Error(`'${start}' is not a position on a big board.`);
    this.start = start;
    this.position = position;
  }

  /** Reads a saved game. It throws if that is not one: a move that is not legal, say. */
  static read(saved: unknown): LongGame {
    const { start, moves } = SavedGameSchema.parse(saved);
    const game = new LongGame(start);
    for (const text of moves) {
      const move = chess.readMove(text);
      if (move === null || chess.refusal(game.position, move) !== null) throw new Error(`The move ${text} can't be played.`);
      game.play(move);
    }
    return game;
  }

  save(): SavedGame {
    return { start: this.start, moves: this.moves.map(chess.writeMove) };
  }

  play(move: chess.Move): chess.Applied {
    const full = chess.fullMove(this.position, move);
    const applied = chess.applyMove(this.position, full);
    this.position = applied.position;
    this.moves.push(full);
    return applied;
  }
}
