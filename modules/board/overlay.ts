import type { EffectItem } from '@flagstone-engine/client';
import * as chess from '../chess/rules.ts';
import { squareToLocal } from './layout.ts';
import { placeOf } from './hud.ts';
import { type BoardView, isStatue, middleOf } from './view.ts';

/** Frames of `rank-and-file:markers`. */
const MARK = { disc: 0, lastMove: 10, lit: 11, check: 14 } as const;
/** The arrow heads, one for each way a piece can go: clockwise from east, each with its point in the middle of its frame. */
export const HEADS = [0, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31] as const;
export const MARKERS = 'rank-and-file:markers';
export const BADGES = 'rank-and-file:badges';

const SIDE_COLOR: Readonly<Record<chess.Side, number>> = { chalk: 0x8fb8dc, soot: 0xb5532d };
const MINE = 0xf2c14e;
const OTHER = 0xffffff;
const CHECK = 0xe8483a;
/** How far from the middle of its square an offer's arrow starts, so that it is clear of the name over the piece's head. */
const CLEAR_OF_NAME = 0.5;
/** Pips shown at most under an offer's number; the turn list has the exact count. */
const MAX_PIPS = 8;

/**
 * How far above the middle of its square a player's badge floats, in tiles (half a tile over their head), and how far
 * below it a statue has its own. Both are whole pixels of a 32 pixel tile, so the picture stays sharp.
 */
export const BADGE_UP = 26 / 32;
export const STATUE_BADGE_DOWN = 6 / 32;
export const STATUE_BADGE_ASIDE = 14 / 32;

/** Where the badge of the piece on a square is during a match. */
export function badgeSpot(view: BoardView, square: chess.SquareIndex, side: chess.Side): { x: number; y: number } {
  const { x, y } = middleOf(view, square);
  if (!isStatue(view, square, side)) return { x, y: y - BADGE_UP };
  // A player right in front of a statue has their badge at the same height, so the statue's moves over.
  const front = chess.squareAt(chess.fileOf(square), chess.rankOf(square) - 1);
  const piece = view.position.squares[front];
  const covered = piece != null && !isStatue(view, front, piece.side);
  return { x: covered ? x - STATUE_BADGE_ASIDE : x, y: y + STATUE_BADGE_DOWN };
}

export interface OverlayInput {
  readonly view: BoardView;
  /** Badge frame of each kind for Chalk; Soot's is 6 further on. */
  readonly badges: Readonly<Record<chess.Kind, number>>;
  /** The square picked for an offer, and where that piece can go. */
  readonly selected: chess.SquareIndex | null;
  readonly lit: readonly chess.SquareIndex[];
  /** What a pawn may become, and the square to click for each (R19). */
  readonly choices?: readonly { readonly square: chess.SquareIndex; readonly kind: chess.Kind }[];
  /** The offer this player backs. */
  readonly mine: number | null;
}

/** What is drawn over a board, in tiles, bottom first. */
export function overlay({ view, badges, selected, lit, choices = [], mine }: OverlayInput): EffectItem[] {
  const { state, position } = view;
  const out: EffectItem[] = [];
  const corner = (square: chess.SquareIndex): { x: number; y: number } => {
    const p = squareToLocal(state.size, { file: chess.fileOf(square) + 1, rank: chess.rankOf(square) + 1 });
    return { x: state.anchor.x + p.x, y: state.anchor.y + p.y };
  };
  const middle = (square: chess.SquareIndex) => middleOf(view, square);
  const square = (name: string): chess.SquareIndex => chess.parseSquare(name) ?? 0;
  /** A square's outline, inside its edges. */
  const frame = (at: chess.SquareIndex, color: number, alpha: number, width = 0.07): void => {
    const { x, y } = corner(at);
    out.push(
      { kind: 'rect', x, y, w: 1, h: width, color, alpha },
      { kind: 'rect', x, y: y + 1 - width, w: 1, h: width, color, alpha },
      { kind: 'rect', x, y: y + width, w: width, h: 1 - 2 * width, color, alpha },
      { kind: 'rect', x: x + 1 - width, y: y + width, w: width, h: 1 - 2 * width, color, alpha },
    );
  };

  if (state.phase === 'finished') return out;
  const gathering = state.phase === 'gathering' || state.phase === 'countdown';

  if (state.lastMove !== null && !gathering)
    for (const name of [state.lastMove.from, state.lastMove.to]) {
      const { x, y } = corner(square(name));
      out.push({ kind: 'rect', x, y, w: 1, h: 1, color: MINE, alpha: 0.25 });
      out.push({ kind: 'sprite', sprite: MARKERS, frame: MARK.lastMove, ...middle(square(name)) });
    }

  if (view.checked !== null && !gathering)
    out.push({ kind: 'sprite', sprite: MARKERS, frame: MARK.check, ...middle(view.checked), tint: CHECK });

  if (selected !== null) frame(selected, 0x3fa34d, 1, 0.09);
  for (const s of lit) out.push({ kind: 'sprite', sprite: MARKERS, frame: MARK.lit, ...middle(s) });

  // While Gathering the badge fills its empty square. A player's floats over their head, with room for their name under it.
  // A statue has no name and shows it on its robe, so that it covers nobody in the rank behind.
  for (const [s, piece] of position.squares.entries()) {
    if (piece === null) continue;
    const badge = badges[piece.kind] + (piece.side === 'chalk' ? 0 : 6);
    if (gathering) frame(s, SIDE_COLOR[piece.side], 0.9, 0.06);
    out.push({ kind: 'sprite', sprite: BADGES, frame: badge, ...(gathering ? middle(s) : badgeSpot(view, s, piece.side)) });
  }

  for (const offer of state.offers) {
    const from = middle(square(offer.from));
    const to = middle(square(offer.to));
    const color = offer.number === mine ? MINE : OTHER;
    // The offer in front has a broader arrow and a ring round its number, so its colour is not needed to find it.
    const leads = state.offers.length > 1 && placeOf(offer, state.offers) === 'leads';
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const [dx, dy] = [(to.x - from.x) / length, (to.y - from.y) / length];
    const start = { x1: from.x + dx * CLEAR_OF_NAME, y1: from.y + dy * CLEAR_OF_NAME };
    // The line ends inside the head, whose point is a little past the middle of the square.
    const end = { x2: to.x - dx * 0.15, y2: to.y - dy * 0.15 };
    out.push({ kind: 'line', ...start, ...end, color: 0x2a1c12, width: leads ? 0.27 : 0.17, alpha: 0.7 });
    out.push({ kind: 'line', ...start, ...end, color, width: leads ? 0.2 : 0.1 });
    const way = (Math.round((Math.atan2(dy, dx) / Math.PI) * 8) + 16) % 16;
    out.push({ kind: 'sprite', sprite: MARKERS, frame: HEADS[way] ?? 0, x: to.x + dx * 0.1, y: to.y + dy * 0.1, tint: color });
    // The number sits on the arrow, nearer its head, so two offers of one piece keep apart.
    // Offers of one move that differ in the new piece stand side by side across it.
    const twins = state.offers.filter((o) => o.from === offer.from && o.to === offer.to);
    const aside = (twins.indexOf(offer) - (twins.length - 1) / 2) * 0.62;
    const along = Math.min(length * 0.62, length - 0.5);
    const disc = { x: from.x + dx * along - dy * aside, y: from.y + dy * along + dx * aside };
    if (offer.promotion !== undefined) {
      const frame = badges[offer.promotion] + (position.toMove === 'chalk' ? 0 : 6);
      out.push({ kind: 'sprite', sprite: BADGES, frame, x: disc.x, y: disc.y - 0.6 });
    }
    if (leads) {
      out.push({ kind: 'circle', ...disc, r: 0.46, color: 0x2a1c12 });
      out.push({ kind: 'circle', ...disc, r: 0.42, color: OTHER });
    }
    out.push({ kind: 'sprite', sprite: MARKERS, frame: MARK.disc + offer.number, ...disc, scale: 0.8 });
    const pips = Math.min(offer.weight, MAX_PIPS);
    for (let i = 0; i < pips; i++) {
      const x = disc.x + (i - (pips - 1) / 2) * 0.13;
      out.push({ kind: 'circle', x, y: disc.y + 0.4, r: 0.065, color: 0x1c1c1c });
      out.push({ kind: 'circle', x, y: disc.y + 0.4, r: 0.045, color });
    }
  }
  for (const { square: s, kind } of choices) {
    const { x, y } = corner(s);
    out.push({ kind: 'rect', x, y, w: 1, h: 1, color: 0x1c1a16, alpha: 0.85 });
    frame(s, MINE, 1);
    out.push({ kind: 'sprite', sprite: BADGES, frame: badges[kind] + (position.toMove === 'chalk' ? 0 : 6), ...middle(s), scale: 1.5 });
  }
  return out;
}
