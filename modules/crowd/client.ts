import { defineClient } from '@flagstone-engine/client';
import { crowdModule } from './shared.ts';

export const crowd = defineClient(crowdModule, () => ({}));
