import { z } from '@flagstone-engine/schema';

/** How a match ended. A draw has no winner (R12, R20 to R23, R28). */
export const ResultSchema = z.strictObject({
  winner: z.enum(['chalk', 'soot']).nullable(),
  how: z.enum(['checkmate', 'stalemate', 'repetition', 'fifty_moves', 'material', 'dusk', 'dithers', 'abandoned', 'resignation', 'handshake']),
});
export type Result = z.output<typeof ResultSchema>;

/** Results a board remembers (R37). */
export const RESULTS_KEPT = 10;

const Count = z.number().int().min(0);

/** One finished match, as the signpost lists it. */
export const PastResultSchema = z.strictObject({
  ...ResultSchema.shape,
  /** Moves played by both sides together. */
  moves: Count,
  /** Players each side had in the match, those who left included. */
  players: z.strictObject({ chalk: Count, soot: Count }),
});
export type PastResult = z.output<typeof PastResultSchema>;

/** What a board remembers of its matches (R37). It is saved in the module's store, together with the characters, so it survives a restart. */
export const RecordSchema = z.strictObject({
  /** Matches each side has won, and those drawn. */
  chalk: Count,
  soot: Count,
  draws: Count,
  /** The last results, newest first. */
  results: z.array(PastResultSchema).max(RESULTS_KEPT),
});
export type BoardRecord = z.output<typeof RecordSchema>;

export const NO_RECORD: BoardRecord = { chalk: 0, soot: 0, draws: 0, results: [] };

/** Where a board's record is in the module's store. */
export const recordKey = (board: string): string => `record:${board}`;

/** The record with one more result, which pushes the oldest off a full list. */
export function withResult(record: BoardRecord, result: PastResult): BoardRecord {
  const total = result.winner ?? 'draws';
  return { ...record, [total]: record[total] + 1, results: [result, ...record.results].slice(0, RESULTS_KEPT) };
}
