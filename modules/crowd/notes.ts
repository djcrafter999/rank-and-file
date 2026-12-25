import type { ComponentValue } from '@flagstone-engine/sim';
import type { Mine } from './shared.ts';

type MineValue = ComponentValue<typeof Mine>;

/** The turn panel's line about this player's point of order (R32). Empty when they are in no match. */
export const orderNote = (mine: MineValue | undefined): string =>
  mine === undefined ? '' : mine.pointOfOrder ? 'Point of order: press P to raise yours' : 'Point of order: spent';
