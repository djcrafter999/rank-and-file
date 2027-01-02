import type { Point } from './layout.ts';

/** What a window needs for Escape to close it: the engine's panel handle has both. */
export interface Closable {
  readonly isOpen: boolean;
  close(): void;
}

/**
 * The game's windows, so that Escape closes the one that was opened last. The engine does this
 * itself since 1.5.0, before the game hears the key, so `closeLast` finds none open.
 */
export class Windows {
  private readonly all: Closable[] = [];
  /** The open ones, the last opened at the end. */
  private open: Closable[] = [];

  add(window: Closable): void {
    this.all.push(window);
  }

  /** Every frame: notes which windows were opened, in order. */
  watch(): void {
    this.open = this.open.filter((w) => w.isOpen);
    for (const w of this.all) if (w.isOpen && !this.open.includes(w)) this.open.push(w);
  }

  /** Closes the window that was opened last. False if none is open. */
  closeLast(): boolean {
    this.watch();
    const last = this.open.pop();
    last?.close();
    return last !== undefined;
  }
}

/** How far off a thing may stand for E to open it, in tiles: from any square of a board its Umpire or signpost is nearer. */
export const REACH = 12;

/** The nearest of some things to a tile, within reach. */
export function nearest<T extends { readonly at: Point }>(things: readonly T[], from: Point): T | null {
  const far = ({ at }: T): number => Math.hypot(at.x - from.x, at.y - from.y);
  return things.filter((t) => far(t) <= REACH).sort((a, b) => far(a) - far(b))[0] ?? null;
}
