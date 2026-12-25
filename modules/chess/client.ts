import { defineClient } from '@flagstone-engine/client';
import { chessModule } from './shared.ts';

export const chess = defineClient(chessModule, () => ({}));
