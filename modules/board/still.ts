import type { ClientContext } from '@flagstone-engine/client';
import type { boardModule } from './shared.ts';

/** What the engine gives a module to hold its own player. */
export type WalkControls = Pick<ClientContext<typeof boardModule>, 'canStep' | 'holdWalking' | 'onFrame'>;

/**
 * Keeps this browser's player from walking while they are a piece (R4), or
 * move the marker on a board. The server refuses a piece's step anyway; this
 * keeps the client from drawing it first.
 *
 * A key that is still down when that ends does not walk until it is pressed
 * again: it was moving the marker, or was down since before the match.
 *
 * @param held whether the player stands still now
 * @returns looks again at once. It happens every frame too, but a click that puts the marker away walks in the same moment
 */
export function standStill(ctx: WalkControls, held: () => boolean): () => void {
  // The hold lets go of keys. The rule covers the time from a change to the next frame.
  ctx.canStep(() => !held());
  let end: (() => void) | null = null;
  const look = (): void => {
    if (held()) end ??= ctx.holdWalking({ resume: 'press' });
    else {
      end?.();
      end = null;
    }
  };
  ctx.onFrame(look);
  return look;
}
