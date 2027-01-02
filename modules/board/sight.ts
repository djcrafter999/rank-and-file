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
  /** The turn panel lies along the top of a page held upright (`panelAcross`). */
  readonly upright?: boolean;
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

/** What the panel's frame, its padding and its distance from the page's top and from the board take of the height. */
const PANEL_AROUND = 38;
/** The least height the panel can do with along the top, without that. */
const PANEL_LOW = 100;

/**
 * The turn panel's size along the top of the page, in CSS pixels without its
 * frame, or null where it stays in its corner. A page held upright, such as a
 * phone's, has no room beside a big board but some above it: there the panel
 * is as wide as the page and ends above the board, for a player on any square.
 * On a page too low for that it stops at the least height it can do with.
 */
export function panelAcross(view: { readonly width: number; readonly height: number; readonly tileSize: number; readonly zoom: number }): { readonly width: number; readonly height: number } | null {
  const board = FARTHEST * view.tileSize * view.zoom;
  if (view.height <= view.width || view.width / 2 - board - PANEL_ROUND >= PANEL_WIDTH.least) return null;
  return { width: Math.floor(view.width - PANEL_ROUND - 8), height: Math.floor(Math.max(PANEL_LOW, view.height / 2 - board - PANEL_AROUND)) };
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
  // Along the top the panel is off the board, and what is left to do needs a keyboard or a bigger window: a phone has neither.
  if (sight.upright === true && !clear(eye)) return '';
  if (clear(eye)) {
    const hidden = sight.chat !== null && overlap(seenFrom(board, eye), sight.chat);
    return hidden ? 'The chat is over part of the board. Press C to fold it away.' : '';
  }
  // The config's `minTiles` keeps a big board in view, but the zoom never goes below 1: only a window too small even for that gets here.
  if (!walks) return 'Your window cuts off part of the board. Zoom the page out to see all of it: hold Ctrl (Cmd on a Mac) and press minus.';
  const row = board.size / 2;
  // The columns of the stands beside the rope. The right one comes first: the turn panel is on the right, so it is clear of the board there.
  for (const [side, x] of [
    ['right', board.size + 3],
    ['left', -2],
  ] as const) {
    if (clear({ x: board.anchor.x + x + 0.5, y: board.anchor.y + row + 0.5 }))
      return `You can't see the whole board from here. Walk to the front of the stands on its ${side}, halfway along.`;
  }
  return 'This window is too small for the whole board. Make it bigger, or zoom the page out.';
}
