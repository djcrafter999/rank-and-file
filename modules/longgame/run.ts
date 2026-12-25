import { type EntityId, z } from '@flagstone-engine/schema';
import type { PlacedOf, ServerContext } from '@flagstone-engine/server';
import { type ComponentValue, type MapInstance, Name, PlayerControlled, Position, Unsaved } from '@flagstone-engine/sim';
import { placeFigure, placeStatue, recutStatue } from '../board/figures.ts';
import { boardLayout, isInEnclosure, isInsideRope, type Point, squareToLocal } from '../board/layout.ts';
import type { Result } from '../board/records.ts';
import { resultWords, SIDE_NAMES } from '../board/shared.ts';
import type { LineEvent, UmpireLines } from '../board/umpire.ts';
import { speak } from '../board/voice.ts';
import * as chess from '../chess/rules.ts';
import { type Chronicle, ChronicleSchema, NO_GAMES, withGame } from './chronicle.ts';
import { LongGame, type TurnRules, type Voter } from './game.ts';
import type {} from '@flagstone-engine/flags/shared';
import { LongBallot, type LongGameDef, LongGameEnded, LongGameHonoured, type longgameModule, LongGameState, LongMovePlayed, type LongOfferView, Tallykeeper, VILLAGE_FLAG, VILLAGE_IDS, villageOf, VILLAGES } from './shared.ts';

type Ctx = ServerContext<typeof longgameModule>;

/** The Long Game plays ordinary chess on a big board. */
const LAYOUT = boardLayout(8);
/** Ticks between looks for strays inside the rope and for statues off their squares (R5: within a second). */
const SWEEP_EVERY = 10;
/** How often the game is saved: a crash loses no more than this. */
const SAVE_MS = 1000;
/** Where the game is in the module's store. */
export const GAME_KEY = 'game';
export const CHRONICLE_KEY = 'chronicle';
export const OWED_KEY = 'owed';
/** All three together, only while they are being written one after the other. */
export const PENDING_KEY = 'pending';

const EarnedSchema = z.strictObject({ votes: z.number().int().min(0), wins: z.number().int().min(0) });
type Earned = z.output<typeof EarnedSchema>;
/** By character. */
const OwedSchema = z.record(z.string(), EarnedSchema);

/** The Long Game on the map: its statues, and everyone who comes to it. */
export class LongGameRun {
  game: LongGame;
  /** The statue on each square. */
  readonly statues = new Map<chess.SquareIndex, EntityId>();
  /** Every game finished here. */
  chronicle: Chronicle;
  private stateEntity: EntityId | null = null;
  private sent = '';
  /** The Tallykeeper's figure and their lines. */
  private tallykeeper: EntityId | null = null;
  private readonly says: UmpireLines | undefined;
  /** What characters earned while they were away. */
  private owed: Readonly<Record<string, Earned>>;
  /** The chronicle and the honours owed as they were last written. */
  private saved: { readonly chronicle: Chronicle; readonly owed: Readonly<Record<string, Earned>> };
  private readonly ctx: Ctx;
  private readonly place: PlacedOf<{ readonly game: string }>;
  private readonly rules: TurnRules;
  /** Shown name of the game. */
  private readonly name: string;
  /** The tick the running turn ends at. */
  private endsAt: number;
  /** What each player near was last told of their own votes. */
  private readonly ballots = new Map<EntityId, string>();

  constructor(ctx: Ctx, place: PlacedOf<{ readonly game: string }>, def: LongGameDef) {
    this.ctx = ctx;
    this.place = place;
    this.name = def.name;
    const { offersPerPlayer, offersPerTurn } = ctx.use('board').config;
    this.says = ctx.use('board').linesOf(def.tallykeeper);
    if (this.says === undefined) ctx.log(`${place.props.game} names the tallykeeper '${def.tallykeeper}', who has no lines in content/umpire_lines.`);
    this.rules = { turnTicks: ctx.world.ticksFor(def.clockMs), offersPerPlayer, offersPerTurn };
    this.finishWriting();
    this.chronicle = this.read(CHRONICLE_KEY, ChronicleSchema, NO_GAMES);
    this.owed = this.read(OWED_KEY, OwedSchema, {});
    this.saved = { chronicle: this.chronicle, owed: this.owed };
    this.game = this.load();
    this.endsAt = ctx.world.tick + this.game.ticksLeft;
  }

  private load(): LongGame {
    const saved = this.ctx.store.get(GAME_KEY);
    if (saved === undefined) return new LongGame(this.rules);
    try {
      return LongGame.read(this.rules, saved);
    } catch (error) {
      this.ctx.log(`The saved Long Game does not read, so a new one starts: ${String(error)}`);
      return new LongGame(this.rules);
    }
  }

  /** Reads something else the module saves; what does not read is logged and left out. */
  private read<T>(key: string, schema: z.ZodType<T>, none: T): T {
    const saved = this.ctx.store.get(key);
    if (saved === undefined) return none;
    const read = schema.safeParse(saved);
    if (!read.success) this.ctx.log(`What is saved under '${key}' does not read, so it starts anew: ${read.error.message}`);
    return read.success ? read.data : none;
  }

  /**
   * Writes what has changed since the last time. The store writes one key at
   * a time, and a server can stop between two of them. So when more than the
   * game has changed, all of it is first written under one key, and the next
   * start finishes the job: a game is never in the chronicle and still running.
   */
  private save(): void {
    const { store } = this.ctx;
    const { chronicle, owed } = this;
    const game = this.game.save();
    if (this.saved.chronicle === chronicle && this.saved.owed === owed) {
      store.set(GAME_KEY, game);
      return;
    }
    store.set(PENDING_KEY, { [CHRONICLE_KEY]: chronicle, [OWED_KEY]: owed, [GAME_KEY]: game });
    this.finishWriting();
    this.saved = { chronicle, owed };
  }

  /** Writes out what a save has put aside, if there is any. Doing it twice does no harm. */
  private finishWriting(): void {
    const { store } = this.ctx;
    const pending = store.get(PENDING_KEY);
    if (pending === undefined) return;
    for (const [key, value] of Object.entries(pending as Record<string, unknown>)) store.set(key, value as never);
    store.delete(PENDING_KEY);
  }

  /** The map copy the board is on. The green is shared, so there is one. */
  get instance(): MapInstance {
    const instance = this.ctx.world.instance(this.place.mapId);
    if (instance === undefined) throw new Error(`Map ${this.place.mapId} is not running.`);
    return instance;
  }

  private toMap({ x, y }: Point): Point {
    return { x: this.place.entity.x + x, y: this.place.entity.y + y };
  }

  private tileOf(square: chess.SquareIndex): Point {
    return this.toMap(squareToLocal(LAYOUT.size, { file: chess.fileOf(square) + 1, rank: chess.rankOf(square) + 1 }));
  }

  /** Whether an entity stands in the Long Game's enclosure. */
  hasNear(entity: EntityId): boolean {
    const instance = this.ctx.world.instanceOf(entity);
    const at = instance?.entities.get(entity, Position);
    return at?.floor === 0 && instance === this.instance && isInEnclosure(LAYOUT, this.place.entity, at);
  }

  /** Runs every tick, after the tick's intents. */
  tick(): void {
    if (this.stateEntity === null) this.setStatues();
    this.placeTallykeeper();
    this.game.ticksLeft = this.endsAt - this.ctx.world.tick;
    if (this.game.ticksLeft <= 0) this.endTurn();
    if (this.ctx.world.tick % SWEEP_EVERY === 0) this.sweep();
    // The clock alone changes the game every tick, so it is saved every second (R38).
    if (this.ctx.world.tick % this.ctx.world.ticksFor(SAVE_MS) === 0) this.save();
    this.publish();
  }

  // The turn (R38)

  /** Who a player speaks for here, or why they have no say. */
  voter(entity: EntityId): Voter | string {
    return this.hasNear(entity) ? (this.villager(entity) ?? 'no_village') : 'not_at_the_long_game';
  }

  /** Who a player speaks for, wherever they stand, or null with no village. */
  private villager(entity: EntityId): Voter | null {
    const village = villageOf(this.ctx.use('flags').get(entity, VILLAGE_FLAG));
    if (village === null) return null;
    const { entities } = this.instance;
    return {
      character: entities.get(entity, PlayerControlled)?.characterId ?? '',
      name: entities.get(entity, Name)?.name ?? '?',
      side: VILLAGES[village].side,
    };
  }

  /** Takes back a player's back on the running turn. */
  withdraw(entity: EntityId): void {
    this.game.backs.delete(this.instance.entities.get(entity, PlayerControlled)?.characterId ?? '');
  }

  /**
   * The clock ran out, or an admin ended the turn. The most backed offer is
   * played; with none, a legal move picked by the world's seeded generator,
   * and nobody is marked for it. Between games, the next game starts.
   */
  endTurn(): void {
    const { game, instance } = this;
    if (game.result !== null) {
      this.startGame();
      return;
    }
    const offer = game.best();
    const legal = chess.legalMoves(game.position);
    const move = offer?.move ?? legal[this.ctx.world.rng.int(0, legal.length - 1)];
    // A game with no legal move has a result.
    if (move === undefined) return;
    const voters = [...game.backs.keys()];
    const { piece, promotion, taken, takenOn, rook } = game.play(move);
    this.endsAt = this.ctx.world.tick + game.ticksLeft;
    // As on any board (R14): the taken piece leaves first, then the mover goes to its square, then in castling the rook.
    const loser = takenOn === null ? undefined : this.statues.get(takenOn);
    if (takenOn !== null) this.statues.delete(takenOn);
    if (loser !== undefined) instance.entities.destroy(loser);
    this.moveStatue(move);
    const mover = this.statues.get(move.to);
    if (promotion !== null && mover !== undefined) recutStatue(instance, mover, promotion);
    if (rook !== null) this.moveStatue(rook);
    const { position } = game;
    instance.events.emit(LongMovePlayed, {
      side: piece.side,
      piece: piece.kind,
      from: chess.squareName(move.from),
      to: chess.squareName(move.to),
      taken: taken?.kind ?? null,
      check: chess.inCheck(position, position.toMove),
      mate: chess.statusOf(position).end === 'checkmate',
      by: offer?.byName ?? null,
      ...(promotion && { promotion }),
      at: { ...this.tileOf(move.to), floor: 0 },
    });
    const side = SIDE_NAMES[piece.side];
    const village = VILLAGES[VILLAGE_IDS.find((id) => VILLAGES[id].side === piece.side) ?? 'upper_cross'].name;
    if (offer === undefined) this.announce('no_offer', { side, village });
    this.announce('move_played', {
      side,
      other: SIDE_NAMES[chess.otherSide(piece.side)],
      village,
      piece: piece.kind,
      from: chess.squareName(move.from),
      to: chess.squareName(move.to),
    });
    if (taken !== null) this.announce('capture', { side: SIDE_NAMES[taken.side], piece: taken.kind });
    if (rook !== null) this.announce('castling', { side });
    if (promotion !== null) this.announce('promotion', { side, piece: promotion });
    for (const character of voters) this.honour(character, { votes: 1, wins: 0 });
    if (game.result !== null) this.finish(game.result);
    else if (chess.inCheck(position, position.toMove)) this.announce('check', { side: SIDE_NAMES[position.toMove] });
  }

  /** The Tallykeeper says one of their lines: a move played to the whole map, everything else to the enclosure. */
  private announce(about: LineEvent, words: Readonly<Record<string, string | number>>): void {
    const figure = this.placeTallykeeper();
    if (this.says === undefined || figure === null) return;
    const all = this.instance.entities.with(PlayerControlled, Position);
    const to = about === 'move_played' ? all : all.filter((id) => this.hasNear(id));
    speak(this.ctx, this.says, { board: this.place.props.game, figure, about, words, to });
  }

  private announceResult({ winner, how }: Result): void {
    const board = this.name;
    if (winner !== null) this.announce('checkmate', { board, winner: SIDE_NAMES[winner], loser: SIDE_NAMES[chess.otherSide(winner)] });
    else if (how === 'repetition' || how === 'fifty_moves' || how === 'material')
      this.announce('automatic_draw', { board, why: this.says?.draws[how] ?? '' });
    else this.announce('stalemate', { board });
  }

  /** Puts the Tallykeeper beside the rope, where a match board has its Umpire, if they are not there. */
  private placeTallykeeper(): EntityId | null {
    const { entities } = this.instance;
    if (this.says === undefined || (this.tallykeeper !== null && entities.exists(this.tallykeeper))) return this.tallykeeper;
    const { speaker, animation } = this.says;
    const id = placeFigure(this.instance, { at: this.toMap(LAYOUT.umpire), sprite: 'rank-and-file:umpire', animation, name: speaker });
    entities.set(id, Tallykeeper, {});
    this.tallykeeper = id;
    return id;
  }

  /** Credits a character, or notes it down until they come back (R35). */
  private honour(character: string, { votes, wins }: Earned): void {
    const { world } = this.ctx;
    const player = this.ctx.players().find(({ entity }) => world.instanceOf(entity)?.entities.get(entity, PlayerControlled)?.characterId === character);
    if (player === undefined) {
      const owed = this.owed[character] ?? { votes: 0, wins: 0 };
      this.owed = { ...this.owed, [character]: { votes: owed.votes + votes, wins: owed.wins + wins } };
      return;
    }
    world.instanceOf(player.entity)?.events.emit(LongGameHonoured, { player: player.entity, votes, wins });
  }

  /** Someone came into the world: gives them what they earned while they were away. */
  settle(instance: MapInstance, entity: EntityId): void {
    const character = instance.entities.get(entity, PlayerControlled)?.characterId ?? '';
    const { [character]: owed, ...rest } = this.owed;
    if (owed === undefined) return;
    this.owed = rest;
    instance.events.emit(LongGameHonoured, { player: entity, ...owed });
  }

  /** Writes the game into the chronicle. Its last position stands until the next game (R38). */
  private finish(result: Result): void {
    const { moves, backers } = this.game;
    this.chronicle = withGame(this.chronicle, { ...result, moves: moves.length, backers: { chalk: backers.chalk.size, soot: backers.soot.size } });
    this.instance.events.emit(LongGameEnded, result);
    this.announceResult(result);
    if (result.winner !== null) for (const character of backers[result.winner]) this.honour(character, { votes: 0, wins: 1 });
  }

  private startGame(): void {
    this.game = new LongGame(this.rules);
    this.endsAt = this.ctx.world.tick + this.game.ticksLeft;
    this.setStatues();
  }

  private moveStatue({ from, to }: chess.Move): void {
    const statue = this.statues.get(from);
    if (statue === undefined) return;
    this.statues.delete(from);
    this.statues.set(to, statue);
    this.putOnSquare(statue, to);
  }

  private putOnSquare(statue: EntityId, square: chess.SquareIndex): void {
    const at = this.instance.entities.get(statue, Position);
    const { x, y } = this.tileOf(square);
    if (at !== undefined && (at.x !== x || at.y !== y)) this.instance.entities.set(statue, Position, { ...at, x, y });
  }

  offerViews(): LongOfferView[] {
    return this.game.offers.map(({ move, byName }, i) => ({
      number: i + 1,
      from: chess.squareName(move.from),
      to: chess.squareName(move.to),
      ...(move.promotion && { promotion: move.promotion }),
      by: byName,
      backs: this.game.backsOn(i + 1),
    }));
  }

  /** The game in a few lines of text, for the admin commands. */
  describe(): string {
    const { position, moves, ticksLeft, result } = this.game;
    return [
      `position: ${chess.writePosition(position)}`,
      `moves: ${moves.length}${result === null ? '' : `. ${resultWords(result)}`}`,
      `clock: ${(ticksLeft / this.ctx.world.tickRate).toFixed(1)} s`,
      ...this.offerViews().map((o) => `offer ${o.number}: ${o.from}${o.to}${o.promotion ? ` ${o.promotion}` : ''} by ${o.by}, ${o.backs} back(s)`),
    ].join('\n');
  }

  /** Puts a statue on every square that holds a piece, in place of those that stood there. */
  private setStatues(): void {
    for (const statue of this.statues.values()) this.instance.entities.destroy(statue);
    this.statues.clear();
    for (const [square, piece] of this.game.position.squares.entries())
      if (piece !== null) this.statues.set(square, placeStatue(this.instance, this.tileOf(square), piece));
  }

  /** Carries everyone inside the rope to the stands (R5, R38), and puts back any statue an admin has moved. */
  private sweep(): void {
    const { entities } = this.instance;
    const free = LAYOUT.stands.map((p) => this.toMap(p)).filter((p) => this.instance.isFree(p.x, p.y, 0));
    for (const id of entities.with(PlayerControlled, Position)) {
      const at = entities.get(id, Position);
      if (at?.floor !== 0 || !isInsideRope(LAYOUT, this.place.entity, at)) continue;
      // With every tile taken, the engine finds the nearest free one beside them.
      const to = free.shift() ?? this.toMap({ x: -3, y: 5 });
      this.instance.requestTransfer(id, { map: this.place.mapId, ...to, floor: 0 });
    }
    for (const [square, statue] of this.statues) this.putOnSquare(statue, square);
  }

  /** Sends the game's state to everyone near, and to each player with a village their own votes, when they have changed. */
  private publish(): void {
    const { entities } = this.instance;
    if (this.stateEntity === null || !entities.exists(this.stateEntity)) {
      this.stateEntity = entities.create();
      entities.set(this.stateEntity, Position, { ...this.toMap({ x: LAYOUT.size / 2, y: LAYOUT.size / 2 }), floor: 0, facing: 'south' });
      entities.set(this.stateEntity, Unsaved, {});
      this.sent = '';
    }
    const { position, moves } = this.game;
    const last = moves.at(-1);
    const state: ComponentValue<typeof LongGameState> = {
      anchor: this.toMap({ x: 0, y: 0 }),
      position: chess.writePosition(position),
      endsAt: (this.endsAt * 1000) / this.ctx.world.tickRate,
      offers: this.offerViews(),
      lastMove: last === undefined ? null : { from: chess.squareName(last.from), to: chess.squareName(last.to) },
      result: this.game.result,
    };
    const text = JSON.stringify(state);
    if (text !== this.sent) entities.set(this.stateEntity, LongGameState, state);
    this.sent = text;
    for (const id of entities.with(PlayerControlled)) {
      const voter = this.villager(id);
      if (voter === null) continue;
      const ballot = { mine: this.game.backs.get(voter.character) ?? null, offersLeft: this.game.offersLeft(voter.character) };
      const words = JSON.stringify(ballot);
      if (this.ballots.get(id) === words && entities.has(id, LongBallot)) continue;
      this.ballots.set(id, words);
      entities.set(id, LongBallot, ballot);
    }
    for (const id of this.ballots.keys()) if (!entities.exists(id)) this.ballots.delete(id);
  }
}
