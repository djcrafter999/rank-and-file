import { type EntityId, z } from '@flagstone-engine/schema';
import { defineComponent, defineEvent, defineIntent, defineModule } from '@flagstone-engine/sim';
import { type BoardRecord, RecordSchema, type Result, ResultSchema } from './records.ts';
import { LINE_EVENTS, type UmpireLines, UmpireLinesSchema } from './umpire.ts';
import { type Kind, KINDS, PROMOTIONS, type Side, VARIANTS } from '../chess/rules.ts';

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
  dithersToForfeit: z.number().int().positive().default(3).describe('Dither marks that lose a side the match (R12).'),
});
export type BoardConfig = z.output<typeof BoardConfigSchema>;

/** `content/boards/<name>.json`: one board. Its place on the map is a `board_anchor`. */
export const BoardSchema = z.strictObject({
  name: z.string().min(1).describe('Shown name.'),
  history: z.string().min(1).describe('What its signpost says of it.'),
  variant: z.enum(VARIANTS).describe('The rules it plays by: chess, or Los Alamos chess on 6 by 6 squares (R36).'),
  clockMs: z.number().int().positive().describe('Length of a turn (R6).'),
  minimum: z.number().int().min(1).describe('Players a side needs on its squares before the countdown runs (R2).'),
  most: z.number().int().min(1).describe('Most players a side can seat.'),
  duskMoves: z.number().int().positive().describe('Moves by each side after which the pieces are counted (R22).'),
  umpire: z.string().min(1).describe('The figure beside the rope: the `figure` of a line set in `umpire_lines`.'),
});
export type BoardDef = z.output<typeof BoardSchema>;

/** A board on a map. It stands at the enclosure's local (0,0), the rope's north-west corner. */
export const BoardAnchorSchema = z.strictObject({
  board: z.string().min(1).describe('The board, e.g. `rank-and-file:well_dispute`.'),
});

export { type Result, ResultSchema };

/** A board's signpost. It stands wherever the map puts it and opens the board's record. */
export const BoardSignpostSchema = z.strictObject({
  board: z.string().min(1).describe('The board it is about.'),
});

/** The noticeboard at the crossroads. It opens the welcome panel. */
export const BoardNoticeboardSchema = z.strictObject({});

export const PHASES = ['gathering', 'countdown', 'turn', 'playing', 'finished'] as const;
export type Phase = (typeof PHASES)[number];

const SideSchema = z.enum(['chalk', 'soot']);
const SquareSchema = z.string().regex(/^[a-h][1-8]$/);

/** A tile of the map an event happened at, so that a particle effect or a sound can cue on it (`"at"` in their files). */
export const TileSchema = z.strictObject({ x: z.number().int(), y: z.number().int(), floor: z.number().int() });
export type Tile = z.output<typeof TileSchema>;

/** Where a player is seated: on the player's entity, for everyone who sees them. */
export const Seat = defineComponent({
  id: 'board:seat',
  schema: z.strictObject({
    /** Null when the player is not seated. */
    board: z.string().nullable(),
    side: SideSchema.nullable(),
    /** The square of the piece they are, or null on the bench (R24). */
    square: SquareSchema.nullable(),
  }),
  version: 1,
  persist: false,
  sync: 'observers',
});

/** A side's shown name. */
export const SIDE_NAMES = { chalk: 'Chalk', soot: 'Soot' } as const;

/** A result in a few words, for the turn panel. The Umpire says it in a sentence. `count` is each side's points at dusk, where they are known (R22). */
export function resultWords({ winner, how }: Result, count?: Readonly<Record<Side, number>>): string {
  const side = winner === null ? '' : SIDE_NAMES[winner];
  const loser = winner === 'chalk' ? SIDE_NAMES.soot : SIDE_NAMES.chalk;
  switch (how) {
    case 'checkmate':
      return `Checkmate: ${side} wins`;
    case 'stalemate':
      return 'Stalemate: a draw';
    case 'repetition':
      return 'Third repetition: a draw';
    case 'fifty_moves':
      return 'Fifty quiet moves: a draw';
    case 'material':
      return 'Too few pieces: a draw';
    case 'dusk':
      if (winner === null) return count === undefined ? 'Dusk, equal points: a draw' : `Dusk, ${count.chalk} points each: a draw`;
      return `Dusk: ${side} wins on points${count === undefined ? '' : `, ${Math.max(count.chalk, count.soot)} to ${Math.min(count.chalk, count.soot)}`}`;
    case 'dithers':
      return `Forfeit: ${side} wins`;
    case 'resignation':
      return `${loser} resigns: ${side} wins`;
    case 'handshake':
      return 'Hands shaken: a draw';
    case 'abandoned':
      return `${loser} has gone: ${side} wins`;
  }
}

/** A live offer, as everyone near the board sees it. */
export const OfferViewSchema = z.strictObject({
  /** 1 to 9, in the order made; kept for the whole turn. */
  number: z.number().int(),
  from: SquareSchema,
  to: SquareSchema,
  /** What the pawn becomes, in an offer that promotes one (R19). */
  promotion: z.enum(PROMOTIONS).optional(),
  /** Who offered it. */
  by: z.string(),
  /** Players backing it, and what their backs weigh (R9). */
  backs: z.number().int(),
  weight: z.number().int(),
});
export type OfferView = z.output<typeof OfferViewSchema>;

/**
 * What everyone near a board knows of it. It sits on an unseen entity in
 * the middle of the board, so whoever comes into view gets it, and so does
 * a player whose client is sent the map again after a transfer.
 */
export const BoardState = defineComponent({
  id: 'board:state',
  schema: z.strictObject({
    board: z.string(),
    /** The enclosure's local (0,0) on the map, and squares a side. */
    anchor: z.strictObject({ x: z.number().int(), y: z.number().int() }),
    size: z.number().int(),
    phase: z.enum(PHASES),
    /** One line of chess notation. */
    position: z.string(),
    /** Server time in ms (`ctx.clock()` in the browser) the phase ends at, if it ends by itself. */
    endsAt: z.number().int().nullable(),
    /** Seated players a side. */
    seated: z.strictObject({ chalk: z.number().int(), soot: z.number().int() }),
    /** Dither marks a side has taken (R12). */
    dithers: z.strictObject({ chalk: z.number().int(), soot: z.number().int() }),
    /** Seated players of each side who fly the white flag, and who offer to shake hands (R23). */
    flags: z.strictObject({ chalk: z.number().int(), soot: z.number().int() }),
    shakes: z.strictObject({ chalk: z.number().int(), soot: z.number().int() }),
    offers: z.array(OfferViewSchema),
    lastMove: z.strictObject({ from: SquareSchema, to: SquareSchema }).nullable(),
    /** The result, while the board is Finished. */
    result: ResultSchema.nullable(),
  }),
  version: 1,
  persist: false,
  sync: 'observers',
});

/** What only a seated player is told: who on their own side backs what (R8). */
export const Ballot = defineComponent({
  id: 'board:ballot',
  schema: z.strictObject({
    /** The offer this player backs. */
    mine: z.number().int().nullable(),
    /** New offers this player may still make this turn. */
    offersLeft: z.number().int(),
    backs: z.array(z.strictObject({ name: z.string(), offer: z.number().int() })),
  }),
  version: 1,
  persist: false,
  sync: 'owner',
});

/** A seated player's own two switches (R23). Everyone else is told only the counts. */
export const Switches = defineComponent({
  id: 'board:switches',
  schema: z.strictObject({ flag: z.boolean(), shake: z.boolean() }),
  version: 1,
  persist: false,
  sync: 'owner',
});

/** An Umpire: a plain figure beside a board's rope that opens the rules when clicked. */
export const Umpire = defineComponent({
  id: 'board:umpire',
  schema: z.strictObject({ board: z.string() }),
  version: 1,
  persist: false,
  sync: 'observers',
});

/** A signpost: a plain figure that opens a board's record when clicked, and carries the record (R37). */
export const Signpost = defineComponent({
  id: 'board:signpost',
  schema: z.strictObject({ board: z.string(), record: RecordSchema }),
  version: 1,
  persist: false,
  sync: 'observers',
});

/** What a board is doing, as the noticeboard puts it. */
const NOW = ['gathering', 'countdown', 'match', 'finished'] as const;

/** The noticeboard: a plain figure that opens the welcome panel when clicked, and carries what every board is doing. */
export const Noticeboard = defineComponent({
  id: 'board:noticeboard',
  schema: z.strictObject({
    boards: z.array(
      z.strictObject({
        board: z.string(),
        now: z.enum(NOW),
        /** Seated players a side, or before a match those who stand on a starting square. */
        players: z.strictObject({ chalk: z.number().int(), soot: z.number().int() }),
        /** The gate on its south side, for the way there. */
        gate: z.strictObject({ x: z.number().int(), y: z.number().int() }),
      }),
    ),
  }),
  version: 1,
  persist: false,
  sync: 'observers',
});

/** The flag that says a character has been shown the welcome panel (docs/content.md, Honours). */
export const WELCOMED = 'rank-and-file:welcomed';

/** Sent to a character once, when they first come to the green: show the welcome panel. */
export const Welcome = defineEvent({ name: 'board:welcome', schema: z.strictObject({}), broadcast: false });

/** An Umpire, or the Long Game's Tallykeeper, says something. Sent to everyone in the enclosure, who also get it as a line of chat. */
export const UmpireSays = defineEvent({
  name: 'board:umpireSays',
  schema: z.strictObject({
    board: z.string(),
    umpire: z.number().int(),
    speaker: z.string(),
    about: z.enum(LINE_EVENTS),
    text: z.string(),
  }),
  broadcast: false,
});

/**
 * Who is seated at a board and as what, beside `BoardState` on the same
 * entity. It is apart because it changes less often than the offers.
 */
export const BoardRoster = defineComponent({
  id: 'board:roster',
  schema: z.strictObject({
    players: z.array(
      z.strictObject({
        name: z.string(),
        side: SideSchema,
        /** The square of their piece, or null on the bench. A piece no player has is a statue. */
        square: SquareSchema.nullable(),
      }),
    ),
  }),
  version: 1,
  persist: false,
  sync: 'observers',
});

/**
 * Offer a move for your side, on the board you are seated at (R7). Offering
 * a live move again backs it. A pawn that reaches the last rank becomes a
 * queen unless the offer names another piece (R19).
 */
export const OfferIntent = defineIntent({
  name: 'board:offer',
  schema: z.strictObject({ from: SquareSchema, to: SquareSchema, promotion: z.enum(PROMOTIONS).optional() }),
});

/** Put your back on an offer (R8). */
export const BackIntent = defineIntent({
  name: 'board:back',
  schema: z.strictObject({ offer: z.number().int().min(1).max(9) }),
});

/** Take a statue's place, from the bench or as a late arrival standing on a bench (R25, R26). */
export const StepInIntent = defineIntent({
  name: 'board:stepIn',
  schema: z.strictObject({ square: SquareSchema }),
});

/** Flip your white flag or your offer to shake hands (R23). */
export const SwitchIntent = defineIntent({
  name: 'board:switch',
  schema: z.strictObject({ which: z.enum(['flag', 'shake']), on: z.boolean() }),
});

/** Give up your seat for the rest of the match (R27). The browser asks first. */
export const LeaveIntent = defineIntent({ name: 'board:leave', schema: z.strictObject({}) });

/** A seated player: their entity and side. */
const PlayerSchema = z.strictObject({ entity: z.number().int(), side: SideSchema });

/** A match began and its players are seated (R3). */
export const MatchStarted = defineEvent({
  name: 'board:matchStarted',
  schema: z.strictObject({
    board: z.string(),
    players: z.array(PlayerSchema),
    /** The middle of the board. */
    at: TileSchema,
  }),
  broadcast: true,
});

/** A new offer was made. Offering a live move again is a back (R7). */
export const OfferMade = defineEvent({
  name: 'board:offerMade',
  schema: z.strictObject({
    board: z.string(),
    side: SideSchema,
    player: z.number().int(),
    number: z.number().int(),
    from: SquareSchema,
    to: SquareSchema,
    promotion: z.enum(PROMOTIONS).optional(),
    /** The tile of `to`. */
    at: TileSchema,
  }),
  broadcast: true,
});

/** Someone put their back on a live offer, or moved it there. Who it was is only for their own side (R8), so this does not say. */
export const BackMoved = defineEvent({
  name: 'board:backMoved',
  schema: z.strictObject({ board: z.string(), side: SideSchema, offer: z.number().int() }),
  broadcast: true,
});

/** Who backed the move that is being played. Never sent to a client: it goes to the other modules on the server only (R8). */
export const MoveBacked = defineEvent({
  name: 'board:moveBacked',
  schema: z.strictObject({ board: z.string(), side: SideSchema, players: z.array(z.number().int()) }),
  broadcast: false,
});

/** A pawn became another piece (R19). */
export const Promotion = defineEvent({
  name: 'board:promotion',
  schema: z.strictObject({
    board: z.string(),
    side: SideSchema,
    square: SquareSchema,
    piece: z.enum(PROMOTIONS),
    /** The pawn's player, or null for a statue. */
    player: z.number().int().nullable(),
    /** The tile of `square`. */
    at: TileSchema,
  }),
  broadcast: true,
});

/** A player took a statue's place (R25, R26). */
export const SteppedIn = defineEvent({
  name: 'board:steppedIn',
  schema: z.strictObject({ board: z.string(), side: SideSchema, square: SquareSchema, player: z.number().int() }),
  broadcast: true,
});

/** A move was chosen and its pieces are being carried (R14). */
export const MovePlayed = defineEvent({
  name: 'board:movePlayed',
  schema: z.strictObject({
    board: z.string(),
    side: SideSchema,
    piece: z.enum(KINDS),
    from: SquareSchema,
    to: SquareSchema,
    /** What was taken, if anything. */
    taken: z.enum(KINDS).nullable(),
    /** The other side is in check, and whether it is mate. */
    check: z.boolean(),
    mate: z.boolean(),
    /** Who offered the move; null when the Umpire played it (R12, R13). */
    by: z.number().int().nullable(),
    /** The players who are the piece that moved (in castling the king) and the piece taken; null for a statue or none. */
    mover: z.number().int().nullable(),
    loser: z.number().int().nullable(),
    /** What a pawn became (R19). */
    promotion: z.enum(PROMOTIONS).optional(),
    /** The tile of `to`; where the taken piece stood, which en passant makes another tile; and where the king in check stands. */
    at: TileSchema,
    takenAt: TileSchema.nullable(),
    checkAt: TileSchema.nullable(),
  }),
  broadcast: true,
});

/** A side let its turn run out with no offer and took a dither mark (R12). */
export const Dither = defineEvent({
  name: 'board:dither',
  schema: z.strictObject({
    board: z.string(),
    side: SideSchema,
    marks: z.number().int(),
    /** The middle of the board. */
    at: TileSchema,
  }),
  broadcast: true,
});

/** A match ended with a result (R29). A reset by an admin has none and raises nothing. */
export const MatchEnded = defineEvent({
  name: 'board:matchEnded',
  schema: z.strictObject({
    board: z.string(),
    ...ResultSchema.shape,
    /** Everyone who was seated when it ended. */
    players: z.array(PlayerSchema),
    /** The middle of the board. */
    at: TileSchema,
  }),
  broadcast: true,
});

/** Why an offer, a back or stepping in is refused, in words. The chess reasons are in the `chess` module. */
export const REFUSALS: Readonly<Record<string, string>> = {
  not_seated: 'You are not in this match.',
  not_your_turn: "It is the other side's turn.",
  move_being_played: 'A move is being played.',
  forced_move: 'There is only one legal move, so it is played without a vote.',
  no_match: 'No match is running.',
  offers_spent: 'You have made both your offers this turn.',
  offers_full: 'This turn already holds nine offers.',
  no_such_offer: 'There is no offer with that number.',
  not_your_piece: 'That is not one of your pieces.',
  cannot_go_there: 'That piece cannot go there.',
  no_moves: 'That piece has no legal move this turn. Try another.',
  pick_first: "Click one of your side's pieces first, then a dotted square.",
  pieces_do_not_walk: "Pieces don't walk. Yours is carried when its move is played.",
  blocked: 'Something is in the way.',
  king_in_check: 'That leaves your king in check.',
  castling_moved: 'The king or that rook has already moved, so they cannot castle.',
  not_a_statue: 'There is no statue there to step in for.',
  already_a_piece: 'You already have a piece.',
  not_on_bench: "Stand on a side's bench to join that side.",
  unseated: 'A moderator took you out of this match. You may join the next one.',
  bench_first: "The players on that side's bench go first.",
  no_such_promotion: 'There are no bishops on this board. A pawn becomes a queen, a rook or a knight.',
  castling_attacked: 'The king cannot castle out of, through or into check.',
};

export const boardModule = defineModule({
  id: 'board',
  version: '0.1.0',
  dependsOn: ['chess', 'chat', 'flags', 'particles', 'audio'],
  configSchema: BoardConfigSchema,
  contentTypes: { boards: BoardSchema, umpire_lines: UmpireLinesSchema },
  entityTypes: { board_anchor: BoardAnchorSchema, board_signpost: BoardSignpostSchema, board_noticeboard: BoardNoticeboardSchema },
  components: { Seat, BoardState, BoardRoster, Ballot, Switches, Umpire, Signpost, Noticeboard },
  intents: { OfferIntent, BackIntent, StepInIntent, SwitchIntent, LeaveIntent },
  events: { MatchStarted, OfferMade, BackMoved, MoveBacked, MovePlayed, Promotion, SteppedIn, Dither, MatchEnded, UmpireSays, Welcome },
});

/** A player's place in a match, as other modules see it. */
export interface SeatInfo {
  readonly entity: EntityId;
  readonly name: string;
  /** Their character, which stays the same when they leave the world and come back. */
  readonly character: string;
  readonly board: string;
  readonly side: Side;
  /** The square of the piece they are, or null on the bench (R24). */
  readonly square: string | null;
}

/** What other modules and tests get from `ctx.use('board')`. */
export interface BoardApi {
  readonly config: BoardConfig;
  /** IDs of the boards on the maps. */
  boards(): readonly string[];
  /** A board's phase, or undefined for a board that is not on a map. */
  phase(board: string): Phase | undefined;
  /** A board's position as one line of chess notation. */
  position(board: string): string | undefined;
  /** What a board remembers of its matches (R37). */
  record(board: string): BoardRecord | undefined;
  /** The live offers, as everyone near sees them. */
  offers(board: string): readonly OfferView[];
  /** The entity on a square (`e4`): a player or a statue. */
  pieceOn(board: string, square: string): number | undefined;
  /** The board an entity is seated at. */
  seatedAt(entity: number): string | undefined;
  /** An entity's place in the match they are seated at. */
  seat(entity: number): SeatInfo | undefined;
  /** The unseen entity that holds a board's state. Another module may put its own component for everyone near on it. */
  stateEntity(board: string): EntityId | undefined;
  /** The board whose enclosure an entity stands in, and its squares a side. */
  enclosure(entity: number): { readonly board: string; readonly size: number } | undefined;
  /** The piece on a square, a player or a statue. */
  pieceAt(board: string, square: string): { readonly kind: Kind; readonly side: Side } | null;
  /** Why a player may not act on their side's turn now (a code of `REFUSALS`), or null if they may. */
  notNow(entity: number): string | null;
  /** Adds time to the clock of the turn that is running, for a point of order (R32). The Umpire says so. */
  extendTurn(board: string, ms: number): void;
  /** What a figure says, by its `figure` in `umpire_lines`, for a module with a figure of its own that speaks. */
  linesOf(figure: string): UmpireLines | undefined;
  /** Everyone seated at a board, on the board and on the benches, in the order they were seated. */
  seated(board: string): readonly SeatInfo[];
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    board: BoardApi;
  }
}
