import { z } from '@flagstone-engine/schema';
import { defineModule } from '@flagstone-engine/sim';

/** Tile tags this module gives a meaning (`tags` in a tileset). */
export const BOARD_TAGS = {
  /** The rope round a board: blocks walking, not sight. */
  rope: 'rope',
  /** A gap in the rope, closed with a rope tile while a match runs. */
  gate: 'gate',
  benchChalk: 'bench_chalk',
  benchSoot: 'bench_soot',
  /** Where spectators stand, and where strays are sent. */
  stands: 'stands',
} as const;

export const BoardConfigSchema = z.strictObject({});
export type BoardConfig = z.output<typeof BoardConfigSchema>;

/** A board on a map. It stands at the enclosure's local (0,0), the rope's north-west corner. */
export const BoardAnchorSchema = z.strictObject({
  board: z.string().min(1).describe('The board, e.g. `rank-and-file:well_dispute`.'),
});

export const boardModule = defineModule({
  id: 'board',
  version: '0.1.0',
  configSchema: BoardConfigSchema,
  entityTypes: { board_anchor: BoardAnchorSchema },
});

/** What other modules and tests get from `ctx.use('board')`. */
export interface BoardApi {
  readonly config: BoardConfig;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    board: BoardApi;
  }
}
