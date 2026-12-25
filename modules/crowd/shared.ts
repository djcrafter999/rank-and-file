import { z } from '@flagstone-engine/schema';
import { KINDS } from '../chess/rules.ts';
import { defineComponent, defineEvent, defineIntent, defineModule } from '@flagstone-engine/sim';

/** The chat channel of one side of one match (R30). Its ID starts with the module's, as the chat module asks. */
export const SIDE_CHANNEL = 'crowd:side';

/** Keys a heckle may have. */
const HECKLE_KEYS = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8'] as const;

/** `content/heckles/<name>.json`: one canned call (R31). */
export const HeckleSchema = z.strictObject({
  key: z.enum(HECKLE_KEYS).describe('The key that calls it.'),
  text: z.string().min(1).max(40).describe('What is said, over the head and in local chat.'),
  smallBoardText: z.string().min(1).max(40).optional().describe('What is said instead at a small board, which has no bishops.'),
});
export type Heckle = z.output<typeof HeckleSchema>;

/** What a heckle says at a board of `size` squares a side. */
export const heckleText = ({ text, smallBoardText }: Heckle, size: number): string =>
  size < 8 ? (smallBoardText ?? text) : text;

export const CrowdConfigSchema = z.strictObject({
  heckleGapMs: z.number().int().positive().default(3000).describe('From one heckle of a player to their next (R31).'),
  ribbonFrom: z.number().int().positive().default(2).describe('Offers played in a match before the ribbon may be worn (R34).'),
  pointOfOrderMs: z.number().int().positive().default(10_000).describe('What a point of order adds to the clock (R32).'),
});
export type CrowdConfig = z.output<typeof CrowdConfigSchema>;

/** Call out one of the heckles, inside a board's enclosure (R31). */
export const HeckleIntent = defineIntent({
  name: 'crowd:heckle',
  schema: z.strictObject({ heckle: z.string().min(1).max(100) }),
});

/** Raise a point of order: more time for your own side's turn (R32). */
export const PointOfOrderIntent = defineIntent({ name: 'crowd:pointOfOrder', schema: z.strictObject({}) });

/** Someone raised a point of order. */
export const PointOfOrder = defineEvent({
  name: 'crowd:orderRaised',
  schema: z.strictObject({ board: z.string(), side: z.enum(['chalk', 'soot']), player: z.number().int() }),
  broadcast: true,
});

const SquareSchema = z.string().regex(/^[a-h][1-8]$/);

/** A seated player, or null for nobody. */
const WearerSchema = z.strictObject({ entity: z.number().int(), name: z.string() }).nullable();

/** Call one of the other side's pieces on their turn: the one you think will move (R33). */
export const CallIntent = defineIntent({ name: 'crowd:call', schema: z.strictObject({ square: SquareSchema }) });

/** The piece a player called is the one that moved. Sent only to them. */
export const CalledIt = defineEvent({
  name: 'crowd:calledIt',
  schema: z.strictObject({
    board: z.string(),
    player: z.number().int(),
    piece: z.enum(KINDS),
    from: SquareSchema,
    to: SquareSchema,
  }),
  broadcast: false,
});

/** What only a seated player is told of their own part in the crowd. */
export const Mine = defineComponent({
  id: 'crowd:mine',
  schema: z.strictObject({
    /** They still have their point of order this match (R32). */
    pointOfOrder: z.boolean(),
    /** The square of the piece they called this turn (R33). */
    call: SquareSchema.nullable(),
  }),
  version: 1,
  persist: false,
  sync: 'owner',
});

/** What is counted for each character (R35), with the words the honours panel uses. The rows are those of docs/content.md. */
export const HONOURS = {
  games_played: 'Matches finished',
  games_won: 'Wins',
  games_drawn: 'Draws',
  offers_made: 'Offers',
  offers_played: 'Offers played',
  backed_right: 'Good backs',
  captures: 'Captures',
  times_taken: 'Times taken',
  promotions: 'Promotions',
  checks_given: 'Checks',
  mates_delivered: 'Mates',
  called_it: 'Calls made right',
  points_of_order: 'Points of order',
  stepped_in: 'Statues replaced',
  longgame_votes: 'Long Game turns',
  longgame_wins: 'Long Game wins',
} as const;
export type Honour = keyof typeof HONOURS;

/** The flag an honour is saved in. */
export const honourFlag = (honour: Honour): string => `rank-and-file:${honour}`;

/** Titles (docs/content.md), by offers played, highest first. They give no power. */
export const TITLES = [
  { id: 'rank-and-file:title_voice', name: 'Voice of the Green', needs: 250 },
  { id: 'rank-and-file:title_caller', name: 'Caller', needs: 50 },
  { id: 'rank-and-file:title_loud', name: 'Loud', needs: 10 },
] as const;

/** The title that so many offers played has earned, or null. */
export const titleOf = (offersPlayed: number): string | null =>
  TITLES.find((t) => offersPlayed >= t.needs)?.name ?? null;

/** What everyone near a board is told of its players' standing. It sits on the board's state entity. */
export const Standing = defineComponent({
  id: 'crowd:standing',
  schema: z.strictObject({
    board: z.string(),
    /** Who wears each side's ribbon (R34). */
    ribbons: z.strictObject({ chalk: WearerSchema, soot: WearerSchema }),
    /** Titles by player name, of the seated players who have one. */
    titles: z.record(z.string(), z.string()),
  }),
  version: 1,
  persist: false,
  sync: 'observers',
});

/** Why something the crowd does is refused, in words. */
export const REFUSALS: Readonly<Record<string, string>> = {
  not_seated: 'You are not in a match.',
  not_your_turn: "A point of order is for your own side's turn.",
  move_being_played: 'A move is being played.',
  forced_move: 'There is only one legal move, so there is nothing to talk over.',
  no_match: 'No match is running.',
  your_own_turn: 'Call a piece on the other side\'s turn.',
  not_their_piece: 'That is not one of their pieces.',
  order_spent: 'You have raised your point of order for this match.',
  order_taken: 'This turn has had its point of order.',
  no_such_heckle: 'That is not one of the heckles.',
  not_at_a_board: 'Heckles are for the boards. Walk up to one.',
  too_soon: 'Let that one land first.',
  muted: 'You are muted.',
  flood: 'You are talking too fast.',
};

export const crowdModule = defineModule({
  id: 'crowd',
  version: '0.1.0',
  dependsOn: ['chess', 'board', 'longgame', 'chat', 'flags'],
  configSchema: CrowdConfigSchema,
  contentTypes: { heckles: HeckleSchema },
  components: { Mine, Standing },
  intents: { HeckleIntent, PointOfOrderIntent, CallIntent },
  events: { PointOfOrder, CalledIt },
});
