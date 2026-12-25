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

/** The turn panel's width without its frame, in CSS pixels: what it likes, and the least it can do with. */
const PANEL_WIDTH = { most: 270, least: 200 } as const;
/** What the panel's frame, its padding and its distance from the window's edge take. */
const PANEL_ROUND = 40;
/** From the middle of a corner square of a big board to the far side of the board, in tiles. */
const FARTHEST = 7.5;

/**
 * How wide the turn panel may be, in CSS pixels, to stay beside a big board
 * for a player on any square of it. In a window too narrow for that it stops
 * at the least it can do with.
 */
export function panelWidth(view: { readonly width: number; readonly tileSize: number; readonly zoom: number }): number {
  const beside = view.width / 2 - FARTHEST * view.tileSize * view.zoom - PANEL_ROUND;
  return Math.floor(Math.max(PANEL_WIDTH.least, Math.min(PANEL_WIDTH.most, beside)));
}

/**
 * What to tell a player who can't see every square: where to stand, if they
 * may walk (R24), or to fold the chat. Empty when the whole board is in sight.
 *
 * `eye` is the middle of the view on the map, in tiles.
 */
export function sightHint(board: Place, eye: Point, sight: Sight, walks: boolean): string {
  const clear = (from: Point): boolean => {
    const squares = seenFrom(board, from);
    return within(squares, sight.window) && !overlap(squares, sight.panel);
  };
  if (clear(eye)) {
    const hidden = sight.chat !== null && overlap(seenFrom(board, eye), sight.chat);
    return hidden ? 'The chat is over part of the board. Press C to fold it away.' : '';
  }
  // ENGINE-GAP: https://github.com/djcrafter999/rank-and-file/issues/158. Remove when a game can say how many tiles its view must show.
  if (!walks) return 'Your window cuts off part of the board. Zoom the page out to see all of it: hold Ctrl (Cmd on a Mac) and press minus.';
  const row = board.size / 2;
  // The columns of the stands beside the rope. The right one comes first: the turn panel is on the right, so it is clear of the board there.
  for (const [side, x] of [
    ['right', board.size + 3],
    ['left', -2],
  ] as const) {
    if (clear({ x: board.anchor.x + x + 0.5, y: board.anchor.y + row + 0.5 }))
      return `You can't see the whole board from here. Walk to the front row of the stands on its ${side}, halfway along.`;
  }
  return 'This window is too small for the whole board. Make it bigger, or zoom the page out.';
}
