import * as chess from '../chess/rules.ts';
import type { Point } from './layout.ts';
import { type BoardView, isRunning, squareOnBoard } from './view.ts';

/** What the clicks and keys of a turn need to know and do. The browser gives it; tests give it a bot. */
export interface InputHost {
  /** The board this player is seated at, if any, and their side. */
  seat(): { readonly view: BoardView; readonly side: chess.Side } | null;
  /** The tile the player stands on. */
  standing(): Point | null;
  offer(from: string, to: string, promotion?: chess.Promotion): void;
  back(offer: number): void;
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
    return chess.PROMOTIONS.map((kind, i) => ({
      square: chess.squareAt(chess.fileOf(move.to), chess.rankOf(move.to) + back * i),
      kind,
    }));
  }

  /** Where the picked piece can go. */
  get lit(): chess.SquareIndex[] {
    const from = this.selected;
    const seat = this.host.seat();
    return from === null || seat === null ? [] : [...new Set(chess.legalMoves(seat.view.position, from).map((m) => m.to))];
  }

  /** A click on a map tile. True if it meant something to the board, so nobody walks. */
  click(tile: Point): boolean {
    const seat = this.host.seat();
    if (seat === null || !isRunning(seat.view.state.phase)) return false;
    const square = squareOnBoard(seat.view, tile);
    if (square === null) return false;
    const { state, position } = seat.view;
    if (state.phase !== 'turn' || position.toMove !== seat.side) return true;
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
      if (from !== square) this.picked = { square, position: state.position };
      return true;
    }
    // With nothing picked, a click on a square your own piece can reach offers that move.
    const tileOfMine = this.host.standing();
    const own = tileOfMine === null ? null : squareOnBoard(seat.view, tileOfMine);
    if (from === null && own !== null) this.tryOffer(position, own, square);
    return true;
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
    if (seat?.view.state.offers.some((o) => o.number === number)) this.host.back(number);
  }
}
