import * as chess from '../chess/rules.ts';
import type { Point } from './layout.ts';
import { type BoardView, middleOf } from './view.ts';

/** What glows where an offer goes, by the side that made it. */
const GLOW: Readonly<Record<chess.Side, string>> = { chalk: 'rank-and-file:offer_glow', soot: 'rank-and-file:offer_glow_soot' };
/** Time between two particles of a glow: six a second. */
const GLOW_EVERY_MS = 1000 / 6;
/** What falls over the board at a mate. */
export const CONFETTI = ['rank-and-file:mate_confetti', 'rank-and-file:mate_confetti_soot'] as const;

/** Whether this player's system asks for less motion. It is asked each time, since the setting can change while the page is open. */
export const wantsLessMotion = (): boolean => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** The particles to let go between two moments: one in turn on every square that a live offer goes to, in the side's colour. */
export function glows(view: BoardView, before: number, now: number): { readonly id: string; readonly at: Point & { readonly floor: number } }[] {
  if (view.state.phase !== 'turn') return [];
  return [...new Set(view.state.offers.map((o) => o.to))].flatMap((to) => {
    const square = chess.parseSquare(to);
    if (square === null) return [];
    // Each square has its own moment, so that the board doesn't pulse.
    const beat = (ms: number): number => Math.floor(ms / GLOW_EVERY_MS + square * 0.37);
    if (beat(before) === beat(now)) return [];
    const { x, y } = middleOf(view, square);
    return [{ id: GLOW[view.position.toMove], at: { x: x - 0.5, y: y - 0.5, floor: 0 } }];
  });
}
