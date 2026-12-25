import { z } from '@flagstone-engine/schema';
import { defineModule } from '@flagstone-engine/sim';

/** The chat channel of one side of one match (R30). Its ID starts with the module's, as the chat module asks. */
export const SIDE_CHANNEL = 'crowd:side';

/** Why something the crowd does is refused, in words. */
export const REFUSALS: Readonly<Record<string, string>> = {
  not_seated: 'You are not in a match.',
};

export const crowdModule = defineModule({
  id: 'crowd',
  version: '0.1.0',
  dependsOn: ['board', 'chat', 'flags'],
  configSchema: z.strictObject({}),
});
