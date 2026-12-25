import { z } from '@flagstone-engine/schema';
import { defineIntent, defineModule } from '@flagstone-engine/sim';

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
});
export type CrowdConfig = z.output<typeof CrowdConfigSchema>;

/** Call out one of the heckles, inside a board's enclosure (R31). */
export const HeckleIntent = defineIntent({
  name: 'crowd:heckle',
  schema: z.strictObject({ heckle: z.string().min(1).max(100) }),
});

/** Why something the crowd does is refused, in words. */
export const REFUSALS: Readonly<Record<string, string>> = {
  not_seated: 'You are not in a match.',
  no_such_heckle: 'That is not one of the heckles.',
  not_at_a_board: 'Heckles are for the boards. Walk up to one.',
  too_soon: 'Let that one land first.',
  muted: 'You are muted.',
  flood: 'You are talking too fast.',
};

export const crowdModule = defineModule({
  id: 'crowd',
  version: '0.1.0',
  dependsOn: ['board', 'chat', 'flags'],
  configSchema: CrowdConfigSchema,
  contentTypes: { heckles: HeckleSchema },
  intents: { HeckleIntent },
});
