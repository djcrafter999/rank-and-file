import { z } from '@flagstone-engine/schema';
import type { Result } from '../board/records.ts';
import * as chess from '../chess/rules.ts';

/** A Long Game as the module's store keeps it (R38). The position is the start with the moves played on it. */
export const SavedGameSchema = z.strictObject({
  /** Where it began, in chess notation. */
  start: z.string(),
  /** Every move so far, as `writeMove` writes them. */
  moves: z.array(z.string()),
  /** Left of the running turn, in ticks of server running time. */
  ticksLeft: z.number().int().min(0),
  /** The turn's offers, in the order made; `by` is a character. */
  offers: z.array(z.strictObject({ move: z.string(), by: z.string(), byName: z.string() })),
  /** The number of the offer each character backs. */
  backs: z.record(z.string(), z.number().int()),
  /** Every character who has backed for each side in this game. */
  backers: z.strictObject({ chalk: z.array(z.string()), soot: z.array(z.string()) }),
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
  /** Every character who has backed for each side in this game. */
  readonly backers = { chalk: new Set<string>(), soot: new Set<string>() };
  /** How it ended (R20, R21). `ticksLeft` then counts down to the next game. */
  result: Result | null = null;
  /** How often each position of this game has stood on the board (R21). */
  private readonly stood = new Map<string, number>();
  private readonly rules: TurnRules;

  constructor(rules: TurnRules, start: string = chess.START) {
    const position = chess.readPosition(start);
    if (position === null || position.variant !== 'standard') throw new Error(`'${start}' is not a position on a big board.`);
    this.rules = rules;
    this.start = start;
    this.position = position;
    this.ticksLeft = rules.turnTicks;
    this.judge();
  }

  /** Counts the position now on the board, and ends the game if that ends it. Mate comes before any draw. */
  private judge(): void {
    const { position } = this;
    const key = chess.repetitionKey(position);
    const times = (this.stood.get(key) ?? 0) + 1;
    this.stood.set(key, times);
    const { end } = chess.statusOf(position);
    if (end !== null) this.result = { winner: end === 'checkmate' ? chess.otherSide(position.toMove) : null, how: end };
    else {
      const draw = chess.automaticDraw(position, times);
      this.result = draw === null ? null : { winner: null, how: draw };
    }
  }

  /** Why a voter has no say now, or null if they have. */
  private notNow(voter: Voter): string | null {
    if (this.result !== null) return 'between_games';
    return voter.side === this.position.toMove ? null : 'not_your_turn';
  }

  private setBack({ character, side }: Voter, number: number): void {
    this.backs.set(character, number);
    this.backers[side].add(character);
  }

  /** Reads a saved game. It throws if that is not one: a move that is not legal, say. */
  static read(rules: TurnRules, saved: unknown): LongGame {
    const { start, moves, ticksLeft, offers, backs, backers } = SavedGameSchema.parse(saved);
    const game = new LongGame(rules, start);
    const legal = (text: string): chess.Move => {
      const move = chess.readMove(text);
      if (move === null || chess.refusal(game.position, move) !== null) throw new Error(`The move ${text} can't be played.`);
      return move;
    };
    for (const text of moves) {
      if (game.result !== null) throw new Error(`The move ${text} comes after the end of the game.`);
      game.play(legal(text));
    }
    // A turn made shorter since then is not waited out at its old length.
    game.ticksLeft = Math.min(ticksLeft, rules.turnTicks);
    for (const { move, by, byName } of offers) game.offers.push({ move: legal(move), by, byName });
    for (const [character, number] of Object.entries(backs)) {
      if (game.offers[number - 1] === undefined) throw new Error(`There is no offer ${number}.`);
      game.backs.set(character, number);
    }
    for (const side of ['chalk', 'soot'] as const) for (const character of backers[side]) game.backers[side].add(character);
    return game;
  }

  save(): SavedGame {
    return {
      start: this.start,
      moves: this.moves.map(chess.writeMove),
      ticksLeft: this.ticksLeft,
      offers: this.offers.map(({ move, by, byName }) => ({ move: chess.writeMove(move), by, byName })),
      backs: Object.fromEntries(this.backs),
      backers: { chalk: [...this.backers.chalk], soot: [...this.backers.soot] },
    };
  }

  /** Offers a move and backs it (R7). Returns the reason if it is refused. */
  offer(voter: Voter, asked: chess.Move): string | null {
    const refused = this.notNow(voter);
    if (refused !== null) return refused;
    const move = chess.fullMove(this.position, asked);
    const live = this.offers.findIndex((o) => chess.sameMove(o.move, move));
    if (live >= 0) {
      this.setBack(voter, live + 1);
      return null;
    }
    const illegal = chess.refusal(this.position, move);
    if (illegal !== null) return illegal;
    if (this.offersLeft(voter.character) === 0) return 'offers_spent';
    if (this.offers.length >= this.rules.offersPerTurn) return 'offers_full';
    this.offers.push({ move, by: voter.character, byName: voter.name });
    this.setBack(voter, this.offers.length);
    return null;
  }

  /** Moves a character's back to an offer (R8). Returns the reason if it is refused. */
  back(voter: Voter, number: number): string | null {
    const refused = this.notNow(voter);
    if (refused !== null) return refused;
    if (this.offers[number - 1] === undefined) return 'no_such_offer';
    this.setBack(voter, number);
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

  /** Plays a move. Then the other side's turn starts, or the wait for the next game. */
  play(move: chess.Move): chess.Applied {
    const full = chess.fullMove(this.position, move);
    const applied = chess.applyMove(this.position, full);
    this.position = applied.position;
    this.moves.push(full);
    this.offers.length = 0;
    this.backs.clear();
    this.ticksLeft = this.rules.turnTicks;
    this.judge();
    return applied;
  }
}
