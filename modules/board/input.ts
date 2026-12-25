import * as chess from '../chess/rules.ts';
import type { Point } from './layout.ts';
import { type BoardView, isRunning, isStatue, squareOnBoard } from './view.ts';

/** What the clicks and keys of a turn need to know and do. The browser gives it; tests give it a bot. */
export interface InputHost {
  /**
   * This player's place in a match: seated as a piece or on the bench, or a
   * late arrival who stands on a side's bench and may only step in (R26).
   */
  seat(): Place | null;
  /** The tile the player stands on. */
  standing(): Point | null;
  offer(from: string, to: string, promotion?: chess.Promotion): void;
  back(offer: number): void;
  stepIn(square: string): void;
  /** A click that offers nothing, and why: a code of `REFUSALS`. */
  refused?(code: string): void;
  /** A click on one of the other side's pieces on their turn (R33). */
  call?(square: string): void;
}

export interface Place {
  readonly view: BoardView;
  readonly side: chess.Side;
  readonly as: 'piece' | 'bench' | 'late';
}

/** Turns clicks and number keys into offers and backs (design.md, UI and controls). */
export class BoardInput {
  private readonly host: InputHost;
  /** A pawn's move to the last rank, waiting for the piece it becomes (R19). */
  private promoting: { readonly move: chess.Move; readonly position: string } | null = null;
  private picked: { readonly square: chess.SquareIndex; readonly position: string } | null = null;

  constructor(host: InputHost) {
    this.host = host;
  }

  /** The square picked for an offer. It is let go when the position changes. */
  get selected(): chess.SquareIndex | null {
    if (this.picked === null) return null;
    const seat = this.host.seat();
    if (seat === null || seat.view.state.phase !== 'turn' || seat.view.state.position !== this.picked.position)
      this.picked = null;
    return this.picked?.square ?? null;
  }

  /** The pieces a pawn may become and the square to click for each: the queen on the last rank, the others behind it. */
  get choices(): { readonly square: chess.SquareIndex; readonly kind: chess.Promotion }[] {
    if (this.promoting === null) return [];
    const { move, position } = this.promoting;
    const seat = this.host.seat();
    if (seat === null || seat.view.state.phase !== 'turn' || seat.view.state.position !== position) {
      this.promoting = null;
      return [];
    }
    const back = chess.rankOf(move.to) === 0 ? 1 : -1;
    return chess.promotionsOf(seat.view.position.variant).map((kind, i) => ({
      square: chess.squareAt(chess.fileOf(move.to), chess.rankOf(move.to) + back * i),
      kind,
    }));
  }

  /** Where the picked piece can go. */
  get lit(): chess.SquareIndex[] {
    const from = this.selected;
    const seat = this.host.seat();
    return from === null || seat === null || seat.as === 'late' ? [] : [...new Set(chess.legalMoves(seat.view.position, from).map((m) => m.to))];
  }

  /** A click on a map tile. True if it meant something to the board, so nobody walks. */
  click(tile: Point): boolean {
    const seat = this.host.seat();
    if (seat === null || !isRunning(seat.view.state.phase)) return false;
    const square = squareOnBoard(seat.view, tile);
    if (square === null) return false;
    const { state, position } = seat.view;
    if (state.phase !== 'turn') return true;
    if (position.toMove !== seat.side || seat.as === 'late') {
      const theirs = position.squares[square]?.side === chess.otherSide(seat.side);
      if (theirs && seat.as !== 'late' && position.toMove !== seat.side) {
        this.picked = null;
        this.host.call?.(chess.squareName(square));
        return true;
      }
      // Nothing to offer, but a statue may be picked to step in for.
      const again = this.selected === square;
      this.picked =
        seat.as !== 'piece' && !again && isStatue(seat.view, square, seat.side) ? { square, position: state.position } : null;
      return true;
    }
    const choice = this.choices.find((c) => c.square === square);
    const move = this.promoting?.move;
    if (move !== undefined) {
      // Any other click lets the choice go.
      this.promoting = null;
      if (choice !== undefined) this.host.offer(chess.squareName(move.from), chess.squareName(move.to), choice.kind);
      return true;
    }
    const from = this.selected;
    this.picked = null;
    if (from !== null && this.tryOffer(position, from, square)) return true;
    if (position.squares[square]?.side === seat.side) {
      // A second click on the picked piece lets it go.
      if (from === square) return true;
      this.picked = { square, position: state.position };
      // From the bench it may be picked to step in for, moves or none.
      if (this.lit.length === 0 && this.statue === null) this.host.refused?.('no_moves');
      return true;
    }
    if (from !== null) {
      this.host.refused?.(chess.refusal(position, { from, to: square }) ?? 'cannot_go_there');
      return true;
    }
    // With nothing picked, a click on a square your own piece can reach offers that move.
    const tileOfMine = this.host.standing();
    const own = tileOfMine === null ? null : squareOnBoard(seat.view, tileOfMine);
    if (own === null || !this.tryOffer(position, own, square)) this.host.refused?.('pick_first');
    return true;
  }

  /** The picked statue, if this player may take its place (R25, R26). */
  get statue(): chess.SquareIndex | null {
    const square = this.selected;
    const seat = this.host.seat();
    if (square === null || seat === null || seat.as === 'piece') return null;
    return isStatue(seat.view, square, seat.side) ? square : null;
  }

  /** The B key: steps in for the picked statue. */
  stepIn(): void {
    const square = this.statue;
    if (square === null) return;
    this.picked = null;
    this.host.stepIn(chess.squareName(square));
  }

  private tryOffer(position: chess.Position, from: chess.SquareIndex, to: chess.SquareIndex): boolean {
    if (!chess.legalMoves(position, from).some((m) => m.to === to)) return false;
    if (chess.promotes(position, { from, to }))
      this.promoting = { move: { from, to }, position: chess.writePosition(position) };
    else this.host.offer(chess.squareName(from), chess.squareName(to));
    return true;
  }

  /** A number key: backs the offer with that number, if there is one. */
  key(number: number): void {
    const seat = this.host.seat();
    if (seat?.as !== 'late' && seat?.view.state.offers.some((o) => o.number === number)) this.host.back(number);
  }
}
