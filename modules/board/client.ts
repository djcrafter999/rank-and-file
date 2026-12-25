import { defineClient } from '@flagstone-engine/client';
import { boardModule } from './shared.ts';

export const board = defineClient(boardModule, () => ({}));
