import { defineServer } from '@flagstone-engine/server';
import { crowdModule } from './shared.ts';

export const crowd = defineServer(crowdModule, () => ({}));
