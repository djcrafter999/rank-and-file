import { z } from '@flagstone-engine/schema';
import * as chess from '../chess/rules.ts';

/** A Long Game as the module's store keeps it (R38). The position is the start with the moves played on it. */
export const SavedGameSchema = z.strictObject({
  /** Where it began, in chess notation. */
  start: z.string(),
  /** Every move so far, as `writeMove` writes them. */
  moves: z.array(z.string()),
});
export type SavedGame = z.output<typeof SavedGameSchema>;

/** What bounds a turn: its length, and the caps on offers (R7). */
export interface TurnRules {
  readonly turnTicks: number;
  readonly offersPerPlayer: number;
  readonly offersPerTurn: number;
}

/** Someone who may have a say: a character, who counts whether or not they are in the world. */
export interface Voter {
  readonly character: string;
  readonly name: string;
  readonly side: chess.Side;
}

/** A move offered this turn. Its number is its place in the list, from 1. */
export interface LongOffer {
  readonly move: chess.Move;
  readonly by: string;
  readonly byName: string;
}

/** One Long Game: the position, the running turn and its votes. It knows nothing of the world, which `run.ts` keeps in step with it. */
export class LongGame {
  position: chess.Position;
  readonly start: string;
  readonly moves: chess.Move[] = [];
  /** Left of the running turn. */
  ticksLeft: number;
  /** This turn's offers, in the order made. */
  readonly offers: LongOffer[] = [];
  /** Each character's one back: the number of an offer. */
  readonly backs = new Map<string, number>();
  private readonly rules: TurnRules;

  constructor(rules: TurnRules, start: string = chess.START) {
    const position = chess.readPosition(start);
    if (position === null || position.variant !== 'standard') throw new Error(`'${start}' is not a position on a big board.`);
    this.rules = rules;
    this.start = start;
    this.position = position;
    this.ticksLeft = rules.turnTicks;
  }

  /** Reads a saved game. It throws if that is not one: a move that is not legal, say. */
  static read(rules: TurnRules, saved: unknown): LongGame {
    const { start, moves } = SavedGameSchema.parse(saved);
    const game = new LongGame(rules, start);
    for (const text of moves) {
      const move = chess.readMove(text);
      if (move === null || chess.refusal(game.position, move) !== null) throw new Error(`The move ${text} can't be played.`);
      game.play(move);
    }
    return game;
  }

  save(): SavedGame {
    return { start: this.start, moves: this.moves.map(chess.writeMove) };
  }

  /** Offers a move and backs it (R7). Returns the reason if it is refused. */
  offer(voter: Voter, asked: chess.Move): string | null {
    if (voter.side !== this.position.toMove) return 'not_your_turn';
    const move = chess.fullMove(this.position, asked);
    const live = this.offers.findIndex((o) => chess.sameMove(o.move, move));
    if (live >= 0) {
      this.backs.set(voter.character, live + 1);
      return null;
    }
    const illegal = chess.refusal(this.position, move);
    if (illegal !== null) return illegal;
    if (this.offersLeft(voter.character) === 0) return 'offers_spent';
    if (this.offers.length >= this.rules.offersPerTurn) return 'offers_full';
    this.offers.push({ move, by: voter.character, byName: voter.name });
    this.backs.set(voter.character, this.offers.length);
    return null;
  }

  /** Moves a character's back to an offer (R8). Returns the reason if it is refused. */
  back(voter: Voter, number: number): string | null {
    if (voter.side !== this.position.toMove) return 'not_your_turn';
    if (this.offers[number - 1] === undefined) return 'no_such_offer';
    this.backs.set(voter.character, number);
    return null;
  }

  offersLeft(character: string): number {
    return this.rules.offersPerPlayer - this.offers.filter((o) => o.by === character).length;
  }

  /** How many back the offer with a number. Every back weighs 1. */
  backsOn(number: number): number {
    return [...this.backs.values()].filter((n) => n === number).length;
  }

  /** The offer to play when the clock runs out: the most backed, and of those the earliest. */
  best(): LongOffer | undefined {
    const counts = this.offers.map((_, i) => this.backsOn(i + 1));
    return this.offers[counts.indexOf(Math.max(...counts))];
  }

  /** Plays a move, and starts the other side's turn. */
  play(move: chess.Move): chess.Applied {
    const full = chess.fullMove(this.position, move);
    const applied = chess.applyMove(this.position, full);
    this.position = applied.position;
    this.moves.push(full);
    this.offers.length = 0;
    this.backs.clear();
    this.ticksLeft = this.rules.turnTicks;
    return applied;
  }
}
