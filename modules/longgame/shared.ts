import { z } from '@flagstone-engine/schema';
import { defineComponent, defineIntent, defineModule } from '@flagstone-engine/sim';
import type { Side } from '../chess/rules.ts';

/** `content/long_games/<name>.json`: the board the two villages play (R38). Its place on the map is a `longgame_anchor`. */
export const LongGameSchema = z.strictObject({
  name: z.string().min(1).describe('Shown name.'),
  history: z.string().min(1).describe('What its panel says of it.'),
  clockMs: z.number().int().positive().describe('Length of a turn, in server running time (R38).'),
});
export type LongGameDef = z.output<typeof LongGameSchema>;

/** The Long Game on the map. It stands at the enclosure's local (0,0), like a `board_anchor`. */
export const LongGameAnchorSchema = z.strictObject({
  game: z.string().min(1).describe('The Long Game, e.g. `rank-and-file:long_game`.'),
});

/** The two villages, by the number their flag holds (R39). */
export const VILLAGES = {
  upper_cross: { flag: 1, name: 'Upper Cross', side: 'chalk' },
  nether_cross: { flag: 2, name: 'Nether Cross', side: 'soot' },
} as const satisfies Record<string, { flag: number; name: string; side: Side }>;
export type Village = keyof typeof VILLAGES;
export const VILLAGE_IDS = ['upper_cross', 'nether_cross'] as const satisfies readonly Village[];

/** The flag that holds a character's village (docs/content.md, Honours). */
export const VILLAGE_FLAG = 'rank-and-file:village';

/** The village a flag's value stands for, or null for a character who has not chosen. */
export const villageOf = (flag: number): Village | null => VILLAGE_IDS.find((id) => VILLAGES[id].flag === flag) ?? null;

/** One tile of a village's lectern. It opens the Long Game's panel. */
export const LecternSchema = z.strictObject({ village: z.enum(VILLAGE_IDS).describe('Whose lectern it is.') });

/** A lectern: a plain figure that opens the Long Game's panel when clicked. */
export const Lectern = defineComponent({
  id: 'longgame:lectern',
  schema: LecternSchema,
  version: 1,
  persist: false,
  sync: 'observers',
});

/** The Tally Stone. It opens the tally between the villages. */
export const TallyStoneSchema = z.strictObject({});

const SquareSchema = z.string().regex(/^[a-h][1-8]$/);

/**
 * What everyone near the Long Game knows of it. It sits on an unseen entity
 * in the middle of the board, like a match board's `board:state`.
 */
export const LongGameState = defineComponent({
  id: 'longgame:state',
  schema: z.strictObject({
    /** The enclosure's local (0,0) on the map. */
    anchor: z.strictObject({ x: z.number().int(), y: z.number().int() }),
    /** One line of chess notation. */
    position: z.string(),
    lastMove: z.strictObject({ from: SquareSchema, to: SquareSchema }).nullable(),
  }),
  version: 1,
  persist: false,
  sync: 'observers',
});

/** Choose your village, once (R39). */
export const ChooseIntent = defineIntent({
  name: 'longgame:choose',
  schema: z.strictObject({ village: z.enum(VILLAGE_IDS) }),
});

/** Why something at the Long Game is refused, in words. */
export const REFUSALS: Readonly<Record<string, string>> = {
  not_at_the_long_game: 'Walk up to the Long Game first.',
  village_chosen: 'You have chosen your village already.',
};

export const longgameModule = defineModule({
  id: 'longgame',
  version: '0.1.0',
  dependsOn: ['chess', 'board', 'chat', 'flags'],
  contentTypes: { long_games: LongGameSchema },
  entityTypes: { longgame_anchor: LongGameAnchorSchema, longgame_lectern: LecternSchema, longgame_tally_stone: TallyStoneSchema },
  components: { Lectern, LongGameState },
  intents: { ChooseIntent },
});

/** What other modules and tests get from `ctx.use('longgame')`. */
export interface LongGameApi {
  /** A character's village, or null before they have chosen (R39). */
  village(entity: number): Village | null;
  /** The position as one line of chess notation. */
  position(): string;
  /** The statue on a square (`e4`). */
  pieceOn(square: string): number | undefined;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    longgame: LongGameApi;
  }
}
