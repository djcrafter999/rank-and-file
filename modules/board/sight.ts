import type { Point } from './layout.ts';

/** A box on the screen or the map, in tiles. */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** What a player's window shows, in tiles measured from its middle, where the player is. */
export interface Sight {
  readonly window: Box;
  /** The turn panel. */
  readonly panel: Box;
  /** The chat, or null while it is folded away. */
  readonly chat: Box | null;
}

/** A board on the map. */
interface Place {
  readonly size: number;
  readonly anchor: Point;
}

const overlap = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const within = (a: Box, b: Box): boolean => a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom;

/** The squares of a board as somebody sees them whose view is centred on `eye`. */
const seenFrom = ({ size, anchor }: Place, eye: Point): Box => ({
  left: anchor.x + 1 - eye.x,
  top: anchor.y + 1 - eye.y,
  right: anchor.x + 1 + size - eye.x,
  bottom: anchor.y + 1 + size - eye.y,
});

/**
 * What to tell a player who may walk (R24) and can't see every square: where
 * to stand, or to fold the chat. Empty when the whole board is in sight.
 *
 * `eye` is the middle of the view on the map, in tiles.
 */
export function sightHint(board: Place, eye: Point, sight: Sight): string {
  const clear = (from: Point): boolean => {
    const squares = seenFrom(board, from);
    return within(squares, sight.window) && !overlap(squares, sight.panel);
  };
  if (clear(eye)) {
    const hidden = sight.chat !== null && overlap(seenFrom(board, eye), sight.chat);
    return hidden ? 'The chat is over part of the board. Press C to fold it away.' : '';
  }
  const row = board.size / 2;
  // The columns of the stands beside the rope. The right one comes first: the turn panel is on the right, so it is clear of the board there.
  for (const [side, x] of [
    ['right', board.size + 3],
    ['left', -2],
  ] as const) {
    if (clear({ x: board.anchor.x + x + 0.5, y: board.anchor.y + row + 0.5 }))
      return `You can't see the whole board from here. Walk to the middle of the stands on its ${side}.`;
  }
  return 'This window is too small for the whole board. Make it bigger, or zoom the page out.';
}
