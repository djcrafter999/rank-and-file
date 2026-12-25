import { z } from '@flagstone-engine/schema';
import { ResultSchema } from '../board/records.ts';

const Count = z.number().int().min(0);

/** One finished Long Game. */
export const FinishedGameSchema = z.strictObject({
  /** 1 for the first game on this server. */
  number: z.number().int().min(1),
  ...ResultSchema.shape,
  /** Moves played by both sides together. */
  moves: Count,
  /** Characters who backed at least once for each village. */
  backers: z.strictObject({ chalk: Count, soot: Count }),
});
export type FinishedGame = z.output<typeof FinishedGameSchema>;

/** Every Long Game finished on this server, and the count between the villages (R38). It is saved in the module's store. */
export const ChronicleSchema = z.strictObject({
  /** Games each side has won, and those drawn. */
  chalk: Count,
  soot: Count,
  draws: Count,
  /** Newest first. */
  games: z.array(FinishedGameSchema),
});
export type Chronicle = z.output<typeof ChronicleSchema>;

export const NO_GAMES: Chronicle = { chalk: 0, soot: 0, draws: 0, games: [] };

/** The chronicle with one more game. */
export function withGame(chronicle: Chronicle, game: Omit<FinishedGame, 'number'>): Chronicle {
  const total = game.winner ?? 'draws';
  return { ...chronicle, [total]: chronicle[total] + 1, games: [{ number: chronicle.games.length + 1, ...game }, ...chronicle.games] };
}
