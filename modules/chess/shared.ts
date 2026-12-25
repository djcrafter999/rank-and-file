import { z } from '@flagstone-engine/schema';
import { defineModule } from '@flagstone-engine/sim';
import { type Kind, KINDS } from './rules.ts';

/** `content/pieces/<name>.json`: what the game shows and counts for a kind of piece. How it moves is in `rules.ts`. */
export const PieceSchema = z.strictObject({
  kind: z.enum(KINDS).describe('The chess piece this is.'),
  name: z.string().min(1).describe('Shown name.'),
  letter: z.string().length(1).describe('Shown on badges until the hats are drawn.'),
  points: z.number().int().min(0).nullable().describe('Worth under the dusk rule (R22); null for the king.'),
  badge: z.number().int().min(0).describe("Frame of `rank-and-file:badges` for Chalk; Soot's is 6 further on."),
});
export type PieceDef = z.output<typeof PieceSchema>;

export const chessModule = defineModule({
  id: 'chess',
  version: '0.1.0',
  contentTypes: { pieces: PieceSchema },
});

/** What other modules get from `ctx.use('chess')` on the server. */
export interface ChessApi {
  /** What each kind of piece counts under the dusk rule (R22); 0 for the king. */
  readonly points: Readonly<Record<Kind, number>>;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    chess: ChessApi;
  }
}
