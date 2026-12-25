import { defineServer } from '@flagstone-engine/server';
import { chessModule } from './shared.ts';

/** The rules are plain functions in `rules.ts`; the module itself only brings the `pieces` content. */
export const chess = defineServer(chessModule, () => ({}));
