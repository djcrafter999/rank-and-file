import { z } from '@flagstone-engine/schema';
import { defineModule } from '@flagstone-engine/sim';

export const crowdModule = defineModule({
  id: 'crowd',
  version: '0.1.0',
  dependsOn: ['board', 'chat', 'flags'],
  configSchema: z.strictObject({}),
});
