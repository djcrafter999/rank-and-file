import { isTyping } from '@flagstone-engine/client';
import * as chess from '../chess/rules.ts';
import type { Point } from './layout.ts';
import { type BoardView, middleOf } from './view.ts';

/** A board that can be played with the marker: a match board, or the Long Game's. */
export interface CursorHost {
  /** The board whose squares this player may click now, or null. */
  view(): BoardView | null;
  /** Whether the player can walk there. Then Space brings the marker out, and the arrows walk until it does. */
  walks(): boolean;
  /** The tile the player stands on. */
  standing(): Point | null;
  /** What a click of the mouse on that tile does. */
  click(tile: Point): void;
  /** Shows a line on the page. */
  tell(text: string): void;
}

/** What the marker's keys are, told when it comes out. */
export const CURSOR_HINTS = {
  piece: 'Pieces do not walk. The arrows move your marker, and Space clicks there.',
  walker: 'The arrows move your marker, and Space clicks there. Esc: walk again.',
} as const;

/** One step of each walking key, in files and ranks. */
const STEPS: Readonly<Record<string, readonly [number, number]>> = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

/** A marker on the board that the keyboard moves, and one key that clicks there (design.md, UI and controls). */
export class BoardCursor {
  private readonly hosts: CursorHost[] = [];
  private marked: { readonly board: string; readonly walks: boolean; readonly square: chess.SquareIndex } | null = null;

  add(host: CursorHost): void {
    this.hosts.push(host);
  }

  /** Where the marker is, or null while it is away. It goes when the board, or the player's place at it, changes. */
  private get spot(): { readonly host: CursorHost; readonly view: BoardView; readonly square: chess.SquareIndex } | null {
    if (this.marked === null) return null;
    const now = this.host();
    if (now === null || now.view.state.board !== this.marked.board || now.host.walks() !== this.marked.walks) {
      this.marked = null;
      return null;
    }
    return { ...now, square: this.marked.square };
  }

  /** Whether the marker is on a board, so that the arrows move it. */
  get out(): boolean {
    return this.spot !== null;
  }

  /** The marker's square on a board, or null. */
  on(board: string): chess.SquareIndex | null {
    const spot = this.spot;
    return spot?.view.state.board === board ? spot.square : null;
  }

  /** A walking key: one square that way. For a piece it brings the marker out too. */
  move(code: string): void {
    const step = STEPS[code];
    if (step === undefined) return;
    if (!this.out) this.bringOut();
    const spot = this.spot;
    if (spot === null) return;
    const last = spot.view.state.size - 1;
    const within = (n: number): number => Math.min(Math.max(n, 0), last);
    this.mark(spot, chess.squareAt(within(chess.fileOf(spot.square) + step[0]), within(chess.rankOf(spot.square) + step[1])));
  }

  /** The Space key: a click on the marker's square, or brings the marker out. True if it did either. */
  act(): boolean {
    const spot = this.spot;
    if (spot === null) return this.bringOut();
    const { x, y } = middleOf(spot.view, spot.square);
    spot.host.click({ x: Math.floor(x), y: Math.floor(y) });
    return true;
  }

  /** Puts the marker away. True if it was out. */
  hide(): boolean {
    const was = this.out;
    this.marked = null;
    return was;
  }

  private host(): { readonly host: CursorHost; readonly view: BoardView } | null {
    for (const host of this.hosts) {
      const view = host.view();
      if (view !== null) return { host, view };
    }
    return null;
  }

  private mark({ host, view }: { readonly host: CursorHost; readonly view: BoardView }, square: chess.SquareIndex): void {
    this.marked = { board: view.state.board, walks: host.walks(), square };
  }

  /** The marker comes out on the player's own square, or on the nearest one to where they stand. */
  private bringOut(): boolean {
    const now = this.host();
    if (now === null) return false;
    const { anchor, size } = now.view.state;
    const at = now.host.standing() ?? { x: anchor.x + 1, y: anchor.y + size };
    const within = (n: number): number => Math.min(Math.max(n, 0), size - 1);
    this.mark(now, chess.squareAt(within(at.x - anchor.x - 1), within(anchor.y + size - at.y)));
    now.host.tell(now.host.walks() ? CURSOR_HINTS.walker : CURSOR_HINTS.piece);
    return true;
  }
}

/**
 * Listens for the walking keys, which move the marker while their player stands still. The engine keeps
 * them for walking, so `ctx.bind` never gets them.
 *
 * @param moves whether they move the marker now
 * @param pressed runs once for each press
 */
export function markerKeys(page: EventTarget, moves: () => boolean, pressed: (code: string) => void): void {
  page.addEventListener('keydown', (event) => {
    const { code, repeat, target } = event as KeyboardEvent;
    if (code in STEPS && !repeat && !isTyping(target) && moves()) pressed(code);
  });
}

/**
 * Listens for Space. The engine's `ctx.bind` keeps a key it knows from the page, and a button that
 * has the keyboard must still be pressed with Space, so this one is heard here.
 *
 * @param act does what the key does. True if it did something, so that the page does not scroll
 */
export function spaceKey(page: EventTarget, act: () => boolean): void {
  page.addEventListener('keydown', (event) => {
    const { code, repeat, target } = event as KeyboardEvent;
    if (code !== 'Space' || repeat) return;
    if ((target as Partial<Element> | null)?.matches?.('input, textarea, select, button, a, [contenteditable]') === true) return;
    if (act()) event.preventDefault();
  });
}
