import { z } from '@flagstone-engine/schema';
import { defineComponent, defineModule } from '@flagstone-engine/sim';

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

const ms = (value: number, about: string) => z.number().int().positive().default(value).describe(about);

/** Settings every board shares (docs/content.md, Boards). */
export const BoardConfigSchema = z.strictObject({
  countdownMs: ms(20_000, 'From both sides reaching the minimum to the start (R2).'),
  earlyPlayMs: ms(3000, 'An offer is never played earlier in a turn than this (R10).'),
  forcedMoveMs: ms(3000, 'How long the only legal move waits (R13).'),
  playMs: ms(1500, 'How long a played move takes (R14).'),
  resetMs: ms(15_000, 'From the end of a match to Gathering (R29).'),
  offersPerPlayer: z.number().int().positive().default(2).describe('New offers one player may make in a turn (R7).'),
  offersPerTurn: z.number().int().min(1).max(9).default(9).describe('Different offers a turn holds (R7).'),
});
export type BoardConfig = z.output<typeof BoardConfigSchema>;

/** `content/boards/<name>.json`: one board. Its place on the map is a `board_anchor`. */
export const BoardSchema = z.strictObject({
  name: z.string().min(1).describe('Shown name.'),
  variant: z.enum(['standard']).describe('The rules it plays by. Los Alamos comes with the small boards in M4.'),
  clockMs: z.number().int().positive().describe('Length of a turn (R6).'),
  minimum: z.number().int().min(1).describe('Players a side needs on its squares before the countdown runs (R2).'),
  most: z.number().int().min(1).describe('Most players a side can seat.'),
  duskMoves: z.number().int().positive().describe('Moves by each side after which the pieces are counted (R22, from M2).'),
  umpire: z.string().min(1).describe('The figure beside the rope (from M3).'),
});
export type BoardDef = z.output<typeof BoardSchema>;

/** Squares a side, by variant. */
export const VARIANT_SIZE: Readonly<Record<BoardDef['variant'], number>> = { standard: 8 };

/** A board on a map. It stands at the enclosure's local (0,0), the rope's north-west corner. */
export const BoardAnchorSchema = z.strictObject({
  board: z.string().min(1).describe('The board, e.g. `rank-and-file:well_dispute`.'),
});

export const PHASES = ['gathering', 'countdown', 'turn', 'playing', 'finished'] as const;
export type Phase = (typeof PHASES)[number];

const SideSchema = z.enum(['chalk', 'soot']);

/** Where a player is seated: on the player's entity, for everyone who sees them. */
export const Seat = defineComponent({
  id: 'board:seat',
  schema: z.strictObject({
    /** Null when the player is not seated. */
    board: z.string().nullable(),
    side: SideSchema.nullable(),
  }),
  version: 1,
  persist: false,
  sync: 'observers',
});

export const boardModule = defineModule({
  id: 'board',
  version: '0.1.0',
  dependsOn: ['chess', 'chat'],
  configSchema: BoardConfigSchema,
  contentTypes: { boards: BoardSchema },
  entityTypes: { board_anchor: BoardAnchorSchema },
  components: { Seat },
});

/** What other modules and tests get from `ctx.use('board')`. */
export interface BoardApi {
  readonly config: BoardConfig;
  /** IDs of the boards on the maps. */
  boards(): readonly string[];
  /** A board's phase, or undefined for a board that is not on a map. */
  phase(board: string): Phase | undefined;
  /** A board's position as one line of chess notation. */
  position(board: string): string | undefined;
  /** The entity on a square (`e4`): a player or a statue. */
  pieceOn(board: string, square: string): number | undefined;
  /** The board an entity is seated at. */
  seatedAt(entity: number): string | undefined;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    board: BoardApi;
  }
}
