import type { EffectItem } from '@flagstone-engine/client';
import * as chess from '../chess/rules.ts';
import { squareToLocal } from './layout.ts';
import { type BoardView, isStatue } from './view.ts';

/** Frames of `rank-and-file:markers`. */
const MARK = { disc: 0, lastMove: 10, lit: 11, check: 14 } as const;
export const MARKERS = 'rank-and-file:markers';
export const BADGES = 'rank-and-file:badges';

const SIDE_COLOR: Readonly<Record<chess.Side, number>> = { chalk: 0x8fb8dc, soot: 0xb5532d };
const MINE = 0xf2c14e;
const OTHER = 0xffffff;
/** Pips shown at most under an offer's number; the turn list has the exact count. */
const MAX_PIPS = 8;

/**
 * How far above the middle of its square a player's badge floats, in tiles (half a tile over their head), and how far
 * below it a statue has its own. Both are whole pixels of a 32 pixel tile, so the picture stays sharp.
 */
export const BADGE_UP = 26 / 32;
export const STATUE_BADGE_DOWN = 6 / 32;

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
  const middle = (square: chess.SquareIndex): { x: number; y: number } => {
    const p = corner(square);
    return { x: p.x + 0.5, y: p.y + 0.5 };
  };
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
      frame(square(name), MINE, 0.8);
    }

  if (view.checked !== null && !gathering)
    out.push({ kind: 'sprite', sprite: MARKERS, frame: MARK.check, ...middle(view.checked) });

  if (selected !== null) frame(selected, 0x3fa34d, 1, 0.09);
  for (const s of lit) out.push({ kind: 'sprite', sprite: MARKERS, frame: MARK.lit, ...middle(s) });

  // While Gathering the badge fills its empty square. A player's floats over their head, with room for their name under it.
  // A statue has no name and shows it on its robe, so that it covers nobody in the rank behind.
  for (const [s, piece] of position.squares.entries()) {
    if (piece === null) continue;
    const badge = badges[piece.kind] + (piece.side === 'chalk' ? 0 : 6);
    if (gathering) frame(s, SIDE_COLOR[piece.side], 0.9, 0.06);
    const { x, y } = middle(s);
    out.push({ kind: 'sprite', sprite: BADGES, frame: badge, x, y: gathering ? y : isStatue(view, s, piece.side) ? y + STATUE_BADGE_DOWN : y - BADGE_UP });
  }

  for (const offer of state.offers) {
    const from = middle(square(offer.from));
    const to = middle(square(offer.to));
    const color = offer.number === mine ? MINE : OTHER;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const [dx, dy] = [(to.x - from.x) / length, (to.y - from.y) / length];
    const line = (x1: number, y1: number, x2: number, y2: number): void => {
      out.push({ kind: 'line', x1, y1, x2, y2, color: 0x1c1c1c, width: 0.17, alpha: 0.55 });
      out.push({ kind: 'line', x1, y1, x2, y2, color, width: 0.1, alpha: 0.95 });
    };
    const tip = { x: to.x - dx * 0.1, y: to.y - dy * 0.1 };
    line(from.x, from.y, tip.x, tip.y);
    line(tip.x, tip.y, tip.x - dx * 0.28 - dy * 0.2, tip.y - dy * 0.28 + dx * 0.2);
    line(tip.x, tip.y, tip.x - dx * 0.28 + dy * 0.2, tip.y - dy * 0.28 - dx * 0.2);
    // The number sits on the arrow, nearer its head, so two offers of one piece keep apart.
    // Offers of one move that differ in the new piece stand side by side across it.
    const twins = state.offers.filter((o) => o.from === offer.from && o.to === offer.to);
    const aside = (twins.indexOf(offer) - (twins.length - 1) / 2) * 0.62;
    const disc = { x: from.x + dx * length * 0.62 - dy * aside, y: from.y + dy * length * 0.62 + dx * aside };
    if (offer.promotion !== undefined) {
      const frame = badges[offer.promotion] + (position.toMove === 'chalk' ? 0 : 6);
      out.push({ kind: 'sprite', sprite: BADGES, frame, x: disc.x, y: disc.y - 0.6 });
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
