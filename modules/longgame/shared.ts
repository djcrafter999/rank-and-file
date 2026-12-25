import { z } from '@flagstone-engine/schema';
import { defineComponent, defineEvent, defineIntent, defineModule } from '@flagstone-engine/sim';
import { type Chronicle, ChronicleSchema } from './chronicle.ts';
import { type Result, ResultSchema } from '../board/records.ts';
import { TileSchema } from '../board/shared.ts';
import { KINDS, PROMOTIONS, type Side } from '../chess/rules.ts';

/** `content/long_games/<name>.json`: the board the two villages play (R38). Its place on the map is a `longgame_anchor`. */
export const LongGameSchema = z.strictObject({
  name: z.string().min(1).describe('Shown name.'),
  history: z.string().min(1).describe('What its panel says of it.'),
  clockMs: z.number().int().positive().describe('Length of a turn, in server running time (R38).'),
  tallykeeper: z.string().min(1).describe('The figure beside the rope: the `figure` of a line set in `umpire_lines`.'),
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

/** The Tally Stone: a plain figure that opens the tally when clicked, and carries the totals and the last games. */
export const TallyStone = defineComponent({
  id: 'longgame:tally',
  schema: ChronicleSchema,
  version: 1,
  persist: false,
  sync: 'observers',
});

/** The Tallykeeper: a plain figure beside the rope that opens the Long Game's panel when clicked. */
export const Tallykeeper = defineComponent({
  id: 'longgame:tallykeeper',
  schema: z.strictObject({}),
  version: 1,
  persist: false,
  sync: 'observers',
});

const SquareSchema = z.string().regex(/^[a-h][1-8]$/);

/** A live offer, as everyone near sees it. */
export const LongOfferSchema = z.strictObject({
  /** 1 to 9, in the order made. */
  number: z.number().int(),
  from: SquareSchema,
  to: SquareSchema,
  promotion: z.enum(PROMOTIONS).optional(),
  /** Who offered it. */
  by: z.string(),
  /** How many back it. */
  backs: z.number().int(),
});
export type LongOfferView = z.output<typeof LongOfferSchema>;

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
    /** Server time in ms the turn ends at. */
    endsAt: z.number(),
    offers: z.array(LongOfferSchema),
    lastMove: z.strictObject({ from: SquareSchema, to: SquareSchema }).nullable(),
    /** How the game ended. Then `endsAt` is when the next one starts. */
    result: ResultSchema.nullable(),
  }),
  version: 1,
  persist: false,
  sync: 'observers',
});

/** What only a player with a village is told: their own back, and the offers they have left this turn. */
export const LongBallot = defineComponent({
  id: 'longgame:ballot',
  schema: z.strictObject({ mine: z.number().int().nullable(), offersLeft: z.number().int() }),
  version: 1,
  persist: false,
  sync: 'owner',
});

/** Offer a move for your village's side, from inside the enclosure (R38). A live move offered again is a back. */
export const LongOfferIntent = defineIntent({
  name: 'longgame:offer',
  schema: z.strictObject({ from: SquareSchema, to: SquareSchema, promotion: z.enum(PROMOTIONS).optional() }),
});

/** Put your back on an offer. */
export const LongBackIntent = defineIntent({
  name: 'longgame:back',
  schema: z.strictObject({ offer: z.number().int().min(1).max(9) }),
});

/** A Long Game move was played. */
export const LongMovePlayed = defineEvent({
  name: 'longgame:movePlayed',
  schema: z.strictObject({
    side: z.enum(['chalk', 'soot']),
    piece: z.enum(KINDS),
    from: SquareSchema,
    to: SquareSchema,
    /** What was taken, if anything. */
    taken: z.enum(KINDS).nullable(),
    /** The other side is in check, and whether it is mate. */
    check: z.boolean(),
    mate: z.boolean(),
    /** Who offered it, or null when the Tallykeeper chose it. */
    by: z.string().nullable(),
    /** What a pawn became (R19). */
    promotion: z.enum(PROMOTIONS).optional(),
    /** The tile of `to`. */
    at: TileSchema,
  }),
  broadcast: true,
});

/** A Long Game ended (R38). The next one starts one turn length later. */
export const LongGameEnded = defineEvent({
  name: 'longgame:ended',
  schema: z.strictObject({ ...ResultSchema.shape }),
  broadcast: true,
});

/**
 * What a player has earned at the Long Game: turns in which they held a back
 * when the move was played, and games their village won with their voice in it
 * (R35). It is raised when it happens, or when a character who was away comes
 * back. Never sent to a client: it goes to the other modules on the server.
 */
export const LongGameHonoured = defineEvent({
  name: 'longgame:honoured',
  schema: z.strictObject({ player: z.number().int(), votes: z.number().int(), wins: z.number().int() }),
  broadcast: false,
});

/** Choose your village, once (R39). */
export const ChooseIntent = defineIntent({
  name: 'longgame:choose',
  schema: z.strictObject({ village: z.enum(VILLAGE_IDS) }),
});

/** Why something at the Long Game is refused, in words. The reasons it shares with the match boards are in the `board` module. */
export const REFUSALS: Readonly<Record<string, string>> = {
  not_at_the_long_game: 'Walk up to the Long Game first.',
  between_games: 'This game is over. The next one starts when the clock runs out.',
  no_village: 'Choose your village at a lectern first.',
  not_your_turn: "It is the other village's turn.",
  village_chosen: 'You have chosen your village already.',
};

export const longgameModule = defineModule({
  id: 'longgame',
  version: '0.1.0',
  dependsOn: ['chess', 'board', 'chat', 'flags'],
  contentTypes: { long_games: LongGameSchema },
  entityTypes: { longgame_anchor: LongGameAnchorSchema, longgame_lectern: LecternSchema, longgame_tally_stone: TallyStoneSchema },
  components: { Lectern, LongGameState, LongBallot, TallyStone, Tallykeeper },
  intents: { ChooseIntent, LongOfferIntent, LongBackIntent },
  events: { LongMovePlayed, LongGameEnded, LongGameHonoured },
});

/** What other modules and tests get from `ctx.use('longgame')`. */
export interface LongGameApi {
  /** A character's village, or null before they have chosen (R39). */
  village(entity: number): Village | null;
  /** The position as one line of chess notation. */
  position(): string;
  /** How the game ended, while the next one is waited for. */
  result(): Result | null;
  /** Every Long Game finished on this server. */
  chronicle(): Chronicle;
  /** Ticks left of the running turn, or until the next game. */
  ticksLeft(): number;
  /** The live offers, as everyone near sees them. */
  offers(): readonly LongOfferView[];
  /** The statue on a square (`e4`). */
  pieceOn(square: string): number | undefined;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    longgame: LongGameApi;
  }
}
