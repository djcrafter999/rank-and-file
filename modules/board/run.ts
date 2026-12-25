import type { EntityId, MapId } from '@flagstone-engine/schema';
import type {} from '@flagstone-engine/audio/shared';
import type {} from '@flagstone-engine/chat/shared';
import type {} from '@flagstone-engine/particles/shared';
import type { ServerContext } from '@flagstone-engine/server';
import {
  type ComponentValue,
  type MapInstance,
  Movement,
  Name,
  PlayerControlled,
  Position,
  Unsaved,
} from '@flagstone-engine/sim';
import * as chess from '../chess/rules.ts';
import { placeFigure, placeStatue, recutStatue } from './figures.ts';
import { type BoardLayout, boardLayout, isInEnclosure, isInsideRope, localToSquare, type Point, squareToLocal } from './layout.ts';
import {
  BackMoved,
  Ballot,
  BOARD_TAGS,
  type BoardDef,
  type boardModule,
  BoardRoster,
  BoardState,
  Dither,
  MatchEnded,
  MatchStarted,
  MoveBacked,
  MovePlayed,
  OfferMade,
  type OfferView,
  type Phase,
  Promotion,
  type Result,
  Seat,
  SIDE_NAMES,
  type SeatInfo,
  SteppedIn,
  Switches,
  type Tile,
  Umpire,
} from './shared.ts';
import { type BoardRecord, NO_RECORD, recordKey, RecordSchema, withResult } from './records.ts';
import { fillIn, type UmpireEvent, type UmpireLines } from './umpire.ts';
import { speak } from './voice.ts';

type Ctx = ServerContext<typeof boardModule>;

/** A player's place in a match. */
export interface SeatedPlayer {
  readonly entity: EntityId;
  readonly name: string;
  readonly side: chess.Side;
  /** The square of the piece they are, or null once they are on the bench (R24). */
  square: chess.SquareIndex | null;
  /** Their two switches: the white flag, and an offer to shake hands (R23). */
  flag: boolean;
  shake: boolean;
}

/** A move offered this turn. */
interface Offer {
  readonly number: number;
  readonly move: chess.Move;
  readonly by: EntityId;
  readonly byName: string;
}

/** The Umpire's word for each way a match ends. */
const ABOUT: Readonly<Record<Result['how'], UmpireEvent>> = {
  checkmate: 'checkmate',
  stalemate: 'stalemate',
  repetition: 'automatic_draw',
  fifty_moves: 'automatic_draw',
  material: 'automatic_draw',
  dusk: 'dusk_rule',
  dithers: 'forfeit',
  abandoned: 'abandoned_side',
  resignation: 'white_flag',
  handshake: 'handshake',
};

/** Ticks between looks at who stands on a Gathering board. */
const GATHERING_EVERY = 5;
/** Ticks between looks for strays inside the rope during a match (R5). */
const SWEEP_EVERY = 20;
/** Time left at which the Umpire calls the last ten seconds, and the clock is heard. */
const LAST_CALL_MS = 10_000;
/** What glows where an offer goes, by the side that made it. */
const GLOW: Readonly<Record<chess.Side, string>> = { chalk: 'rank-and-file:offer_glow', soot: 'rank-and-file:offer_glow_soot' };
/** The map layer the rope and gates are on. */
const LAYER = 'ground';

/**
 * One board and the match on it. All but the record is in memory: after a
 * restart every board is Gathering and still has its record (R37).
 */
export class BoardRun {
  readonly id: string;
  readonly def: BoardDef;
  readonly layout: BoardLayout;
  readonly mapId: MapId;
  readonly anchor: Point;
  phase: Phase = 'gathering';
  position: chess.Position;
  /** Who is seated, by entity, in the order they were seated. */
  readonly seats = new Map<EntityId, SeatedPlayer>();
  /** The entity on each square: a seated player or a statue. */
  readonly pieces = new Map<chess.SquareIndex, EntityId>();
  /** The tick the current phase ends at, if it ends by itself. */
  endsAt: number | null = null;
  private result: Result | null = null;
  /** How often each position of this match has stood on the board (R21). */
  private readonly stood = new Map<string, number>();
  /** Pieces each side started this match with: the most players it may seat (R26). */
  private started = { chalk: 0, soot: 0 };
  /** The characters each side has had this match. A side that never had any, after `board:start`, is not abandoned (R28). */
  private readonly peopled = { chalk: new Set<string>(), soot: new Set<string>() };
  /** Moves played this match, by both sides together. */
  private moves = 0;
  /** What the board remembers of its matches (R37). */
  record: BoardRecord;
  /** The side of each character who left this match (R27). */
  private readonly leavers = new Map<string, chess.Side>();
  /** Characters a moderator took out of this match: they get no seat in it again (`board:unseat`). */
  private readonly unseated = new Set<string>();
  /** Dither marks this match (R12). */
  private dithers = { chalk: 0, soot: 0 };
  private lastMove: chess.Move | null = null;
  /** The legal moves of this turn, and the tick it began. */
  private legal: readonly chess.Move[] = [];
  private turnStart = 0;
  /** This turn's offers, in the order made. */
  private offers: Offer[] = [];
  /** Each player's one back: the number of an offer. */
  private readonly backs = new Map<EntityId, number>();
  /** What was last sent, by entity and component, so only changes are. */
  private readonly sent = new Map<string, string>();
  /** Who was carried lately, when and where to. */
  private readonly carried = new Map<EntityId, { readonly tick: number; readonly to: string }>();
  /** The unseen entity that holds what everyone near knows. */
  stateEntity: EntityId | null = null;
  /** The unseen entity that glows on each square an offer goes to. */
  private readonly glows = new Map<chess.SquareIndex, EntityId>();
  /** The Umpire's figure and their lines. */
  private umpire: EntityId | null = null;
  private readonly says: UmpireLines | undefined;
  /** Somebody has heard the call to gather since the board last opened. */
  private called = false;
  /** The last ten seconds of this turn were called. */
  private lastCalled = false;
  private readonly ctx: Ctx;

  constructor(ctx: Ctx, id: string, def: BoardDef, mapId: MapId, anchor: Point) {
    this.ctx = ctx;
    this.id = id;
    this.def = def;
    this.position = chess.startPosition(def.variant);
    this.mapId = mapId;
    this.anchor = anchor;
    this.record = this.loadRecord();
    this.layout = boardLayout(chess.VARIANT_SIZE[def.variant]);
    this.says = [...ctx.content('umpire_lines').values()].find((set) => set.figure === def.umpire);
    if (this.says === undefined) ctx.log(`${id} names the umpire '${def.umpire}', who has no lines in content/umpire_lines.`);
  }

  private loadRecord(): BoardRecord {
    const saved = this.ctx.store.get(recordKey(this.id));
    if (saved === undefined) return NO_RECORD;
    const read = RecordSchema.safeParse(saved);
    if (!read.success) this.ctx.log(`The saved record of ${this.id} does not read, so the board starts a new one: ${read.error.message}`);
    return read.success ? read.data : NO_RECORD;
  }

  /** The map copy the board is on. The green is shared, so there is one. */
  get instance(): MapInstance {
    const instance = this.ctx.world.instance(this.mapId);
    if (instance === undefined) throw new Error(`Map ${this.mapId} is not running.`);
    return instance;
  }

  /** A match is on: pieces stand on the board. */
  get running(): boolean {
    return this.phase === 'turn' || this.phase === 'playing';
  }

  // Places

  tileOf(square: chess.SquareIndex): Point {
    const local = squareToLocal(this.layout.size, { file: chess.fileOf(square) + 1, rank: chess.rankOf(square) + 1 });
    return this.toMap(local);
  }

  /** The tile of a square as events give it, or the middle of the board. */
  private spot(square?: chess.SquareIndex): Tile {
    const { x, y } = square === undefined ? this.toMap({ x: this.layout.size / 2, y: this.layout.size / 2 }) : this.tileOf(square);
    return { x, y, floor: 0 };
  }

  squareAt(tile: Point): chess.SquareIndex | null {
    const square = localToSquare(this.layout.size, this.toLocal(tile));
    return square === null ? null : chess.squareAt(square.file - 1, square.rank - 1);
  }

  /** The west one of the two gates on the south side. */
  get southGate(): Point {
    return this.toMap({ x: this.layout.size / 2, y: this.layout.size + 1 });
  }

  private toMap(p: Point): Point {
    return { x: this.anchor.x + p.x, y: this.anchor.y + p.y };
  }

  private toLocal(p: Point): Point {
    return { x: p.x - this.anchor.x, y: p.y - this.anchor.y };
  }

  /** Inside the rope: the squares, the rope itself and the gates. */
  insideRope(tile: Point): boolean {
    return isInsideRope(this.layout, this.anchor, tile);
  }

  // Gathering (R2)

  /** Runs every tick, after the tick's intents. */
  tick(): void {
    this.placeUmpire();
    this.advance();
    this.placeGlows();
    this.publish();
  }

  private advance(): void {
    const { tick } = this.ctx.world;
    if (this.phase === 'gathering' && tick % GATHERING_EVERY === 0 && this.enoughPlayers()) {
      this.phase = 'countdown';
      this.endsAt = tick + this.ctx.world.ticksFor(this.ctx.config.countdownMs);
      this.announce('countdown_start', { seconds: this.ctx.config.countdownMs / 1000 });
    } else if (this.phase === 'gathering' && !this.called && tick % GATHERING_EVERY === 0) {
      // To whoever comes first: nobody hears it on an empty green.
      this.called = this.announce('gathering_call', { minimum: this.def.minimum });
    } else if (this.phase === 'countdown') {
      const over = tick >= (this.endsAt ?? 0);
      if ((over || tick % GATHERING_EVERY === 0) && !this.enoughPlayers()) {
        this.phase = 'gathering';
        this.endsAt = null;
        const { chalk } = this.gathered();
        this.announce('countdown_cancelled', { side: SIDE_NAMES[chalk < this.def.minimum ? 'chalk' : 'soot'] });
      } else if (over) this.start();
    } else if (this.phase === 'turn') {
      const move = this.decided();
      if (move !== null) {
        if (!this.forced && tick < (this.endsAt ?? 0)) this.announce('early_play', { side: SIDE_NAMES[this.position.toMove] });
        this.play(move);
      }
      // Only a position set by an admin can start with no move to make.
      else if (this.legal.length === 0) this.afterMove();
      else if (tick >= (this.endsAt ?? 0)) this.dither();
      else this.lastCall();
    } else if (this.phase === 'playing' && tick >= (this.endsAt ?? 0)) this.afterMove();
    else if (this.phase === 'finished' && tick >= (this.endsAt ?? 0)) this.reset();
    if (this.running && tick % SWEEP_EVERY === 0) this.sweep();
  }

  /** Whether each side has its minimum of unseated players on its starting squares. */
  private enoughPlayers(): boolean {
    const { chalk, soot } = this.gathered();
    return chalk >= this.def.minimum && soot >= this.def.minimum;
  }

  /** Who stands on a starting square before a match, by side. */
  waiting(): Readonly<Record<chess.Side, number>> {
    return this.phase === 'finished' ? { chalk: 0, soot: 0 } : this.gathered();
  }

  private gathered(): Readonly<Record<chess.Side, number>> {
    const count = { chalk: 0, soot: 0 };
    for (const [square, piece] of this.position.squares.entries())
      if (piece !== null && this.playerOn(square) !== undefined) count[piece.side]++;
    return count;
  }

  // A match

  /** Sets the position the next match starts from. Only between matches. */
  setPosition(position: chess.Position): void {
    this.position = position;
  }

  /**
   * Starts a match now. Every unseated player standing on a square that
   * holds a piece becomes that piece; the other pieces are statues (R3).
   */
  start(): void {
    this.pieces.clear();
    this.stood.clear();
    this.count();
    this.dithers = { chalk: 0, soot: 0 };
    this.started = { chalk: 0, soot: 0 };
    for (const side of [this.peopled.chalk, this.peopled.soot]) side.clear();
    this.moves = 0;
    this.leavers.clear();
    this.unseated.clear();
    this.result = null;
    this.lastMove = null;
    for (const [square, piece] of this.position.squares.entries()) {
      if (piece === null) continue;
      this.started[piece.side]++;
      const player = this.playerOn(square);
      if (player === undefined) this.spawnStatue(square, piece);
      else this.seat(player, square, piece.side);
    }
    this.clearStrays();
    this.setGates(true);
    this.instance.events.emit(MatchStarted, { board: this.id, players: this.seatedPlayers(), at: this.spot() });
    this.announce('match_start', { side: SIDE_NAMES[this.position.toMove] });
    this.startTurn();
  }

  private seatedPlayers(): { entity: EntityId; side: chess.Side }[] {
    return [...this.seats.values()].map(({ entity, side }) => ({ entity, side }));
  }

  /** Closes the gates with rope, or opens them (R3, R29). */
  private setGates(closed: boolean): void {
    for (const gate of this.layout.gates) {
      const { x, y } = this.toMap(gate);
      if (closed) this.instance.setTile(x, y, 0, LAYER, this.ropeTile());
      else this.instance.clearTile(x, y, 0, LAYER);
    }
  }

  /** The map's tile ID for rope: the tile its tilesets tag `rope`. */
  private ropeTile(): number {
    const { project } = this.ctx.world;
    let first = 1;
    for (const id of this.instance.map.meta.tilesets) {
      const tileset = project.tilesets.get(id);
      if (tileset === undefined) break;
      for (const [index, tile] of Object.entries(tileset.tiles))
        if (tile.tags.includes(BOARD_TAGS.rope)) return first + Number(index);
      first += tileset.count;
    }
    throw new Error(`No tileset of ${this.mapId} has a tile tagged '${BOARD_TAGS.rope}'.`);
  }

  /** Whether a player is held on their square: a piece, and inside the rope (R4). The bench may walk (R24). */
  holds(entity: EntityId): boolean {
    if (this.seats.get(entity)?.square == null) return false;
    const at = this.instance.entities.get(entity, Position);
    return at !== undefined && this.insideRope(at);
  }

  /** Clears strays, and puts back any piece that something (an admin) moved off its square. */
  private sweep(): void {
    this.clearStrays();
    for (const [square, entity] of this.pieces) {
      const at = this.instance.entities.get(entity, Position);
      const tile = this.tileOf(square);
      if (this.beingCarried(entity)) continue;
      if (at !== undefined && (at.x !== tile.x || at.y !== tile.y)) this.carry(entity, tile);
    }
  }

  /** Carries every player inside the rope who is not a piece of this board to the stands, or to their bench (R3, R5). */
  clearStrays(): void {
    const { entities } = this.instance;
    for (const id of entities.with(PlayerControlled, Position)) {
      const at = entities.get(id, Position);
      if (at === undefined || at.floor !== 0 || !this.insideRope(at)) continue;
      const seat = this.seats.get(id);
      if ((seat !== undefined && seat.square !== null) || this.beingCarried(id)) continue;
      this.carryToFree(id, seat === undefined ? this.layout.stands : this.layout.bench[seat.side]);
    }
  }

  /** Carries a player to a free one of some tiles that nobody else is on their way to. */
  private carryToFree(entity: EntityId, tiles: readonly Point[]): void {
    const promised = new Set([...this.carried.entries()].filter(([id]) => this.beingCarried(id)).map(([, c]) => c.to));
    const free = tiles
      .map((p) => this.toMap(p))
      .find((p) => !promised.has(`${p.x},${p.y}`) && this.instance.isFree(p.x, p.y, 0));
    // With every tile taken, the engine finds the nearest free tile beside them.
    this.carry(entity, free ?? this.toMap(tiles[0] ?? { x: 0, y: 0 }));
  }

  private startTurn(): void {
    const { world, config } = this.ctx;
    const side = this.position.toMove;
    if (this.peopled[side].size > 0 && this.seatedOn(side).length === 0) {
      this.finish({ winner: chess.otherSide(side), how: 'abandoned' });
      return;
    }
    this.phase = 'turn';
    this.offers = [];
    this.backs.clear();
    this.legal = chess.legalMoves(this.position);
    this.turnStart = world.tick;
    this.endsAt = world.tick + world.ticksFor(this.forced ? config.forcedMoveMs : this.def.clockMs);
    // A turn that is no longer than ten seconds gets no such call.
    this.lastCalled = this.forced || this.def.clockMs <= LAST_CALL_MS;
    if (this.forced) this.announce('forced_move', { side: SIDE_NAMES[side] });
  }

  /** Ends any match with no result: everyone is free and the board is Gathering. */
  reset(): void {
    this.clearBoard();
    this.position = chess.startPosition(this.def.variant);
    this.phase = 'gathering';
    this.endsAt = null;
    this.offers = [];
    this.dithers = { chalk: 0, soot: 0 };
    this.lastMove = null;
    this.result = null;
    this.called = false;
  }

  // The clock (R6, R10, R11, R13)

  /** Adds time to the running clock (R32). */
  extendTurn(ms: number): void {
    if (this.phase !== 'turn' || this.endsAt === null) return;
    this.endsAt += this.ctx.world.ticksFor(ms);
    this.lastCalled = false;
    this.announce('point_of_order', { side: SIDE_NAMES[this.position.toMove], seconds: ms / 1000 });
  }

  /** Calls the last ten seconds of a turn, once, or again after a point of order. The side to move hears them tick by. */
  private lastCall(): void {
    const { world } = this.ctx;
    const left = (this.endsAt ?? 0) - world.tick;
    if (!this.forced && left <= world.ticksFor(LAST_CALL_MS) && left % world.ticksFor(1000) === 0)
      this.ctx.use('audio').play('rank-and-file:tick', null, this.seatedOn(this.position.toMove).map((s) => s.entity));
    if (this.lastCalled || world.tick < (this.endsAt ?? 0) - world.ticksFor(LAST_CALL_MS)) return;
    this.lastCalled = true;
    this.announce('last_ten_seconds', { side: SIDE_NAMES[this.position.toMove] });
  }

  /** The side to move has exactly one legal move, so there is nothing to vote on (R13). */
  private get forced(): boolean {
    return this.legal.length === 1;
  }

  /** The move to play this tick, or null while the turn goes on. */
  private decided(): chess.Move | null {
    const { tick } = this.ctx.world;
    if (tick >= (this.endsAt ?? 0)) return this.bestOffer()?.move ?? (this.forced ? (this.legal[0] ?? null) : null);
    if (this.forced || tick - this.turnStart < this.ctx.world.ticksFor(this.ctx.config.earlyPlayMs)) return null;
    // Early play counts heads, not weight (R10).
    const heads = this.seatedOn(this.position.toMove).length;
    return this.offers.find((o) => this.backers(o).length * 2 > heads)?.move ?? null;
  }

  /** The heaviest offer; a tie goes to the one the moving piece's own player backs, then to the earliest (R11). */
  private bestOffer(): Offer | undefined {
    const ownBack = (o: Offer): boolean => this.backers(o).some((s) => s.square === o.move.from);
    return [...this.offers].sort(
      (a, b) =>
        this.weight(b) - this.weight(a) || Number(ownBack(b)) - Number(ownBack(a)) || a.number - b.number,
    )[0];
  }

  /**
   * The clock ran out with no offer (R12). The side takes a dither mark and
   * the Umpire plays a legal move picked by the world's seeded generator; the
   * last mark forfeits the match instead.
   */
  private dither(): void {
    const side = this.position.toMove;
    const marks = ++this.dithers[side];
    const { dithersToForfeit } = this.ctx.config;
    this.instance.events.emit(Dither, { board: this.id, side, marks, at: this.spot() });
    if (marks >= dithersToForfeit) {
      this.finish({ winner: chess.otherSide(side), how: 'dithers' });
      return;
    }
    this.announce('dither', { side: SIDE_NAMES[side], marks, limit: dithersToForfeit });
    const move = this.legal[this.ctx.world.rng.int(0, this.legal.length - 1)];
    if (move !== undefined) this.play(move);
  }

  /**
   * Plays a move (R14). The pieces are carried at once: the taken piece
   * leaves first, then the mover goes to its square (in castling the king,
   * then the rook), and the rest of the 1.5 seconds is for everyone to see
   * it. Then the other side's clock starts.
   */
  private play(move: chess.Move): void {
    const { world, config } = this.ctx;
    // Someone who has just logged in on the square must not push the mover aside.
    this.clearStrays();
    const { position, piece, promotion, taken, takenOn, rook } = chess.applyMove(this.position, move);
    const offer = this.offers.find((o) => chess.sameMove(o.move, move));
    const backers = offer === undefined ? [] : this.backers(offer).map((s) => s.entity);
    const playerOf = (entity: EntityId | undefined): EntityId | null =>
      entity !== undefined && this.seats.has(entity) ? entity : null;
    const mover = playerOf(this.pieces.get(move.from));
    const loser = takenOn === null ? undefined : this.pieces.get(takenOn);
    if (takenOn !== null) this.pieces.delete(takenOn);
    if (loser !== undefined) this.remove(loser);
    this.movePiece(move);
    if (promotion !== null) this.promote(move.to, promotion);
    if (rook !== null) this.movePiece(rook);
    this.position = position;
    this.moves++;
    this.count();
    this.lastMove = move;
    this.offers = [];
    this.backs.clear();
    this.phase = 'playing';
    this.endsAt = world.tick + world.ticksFor(config.playMs);
    const { events } = this.instance;
    const checked = chess.inCheck(position, position.toMove) ? chess.kingSquare(position, position.toMove) : null;
    events.emit(MovePlayed, {
      board: this.id,
      side: piece.side,
      piece: piece.kind,
      from: chess.squareName(move.from),
      to: chess.squareName(move.to),
      taken: taken?.kind ?? null,
      check: checked !== null,
      mate: chess.statusOf(position).end === 'checkmate',
      by: offer?.by ?? null,
      mover,
      loser: playerOf(loser),
      ...(promotion && { promotion }),
      at: this.spot(move.to),
      takenAt: takenOn === null ? null : this.spot(takenOn),
      checkAt: checked === null ? null : this.spot(checked),
    });
    if (taken !== null) this.announce('capture', { side: SIDE_NAMES[taken.side], piece: taken.kind });
    if (rook !== null) this.announce('castling', { side: SIDE_NAMES[piece.side] });
    if (promotion !== null) this.announce('promotion', { side: SIDE_NAMES[piece.side], piece: promotion });
    events.emit(MoveBacked, { board: this.id, side: piece.side, players: backers });
    if (promotion !== null)
      events.emit(Promotion, { board: this.id, side: piece.side, square: chess.squareName(move.to), piece: promotion, player: mover, at: this.spot(move.to) });
  }

  /** Carries the piece on a square to an empty one. */
  private movePiece({ from, to }: chess.Move): void {
    const mover = this.pieces.get(from);
    if (mover === undefined) return;
    this.pieces.delete(from);
    this.pieces.set(to, mover);
    const seat = this.seats.get(mover);
    if (seat !== undefined) this.setSquare(seat, to);
    this.carry(mover, this.tileOf(to));
  }

  /** Makes a statue pawn a statue of its new kind (R19). A player only needs a new badge, which follows the position. */
  private promote(square: chess.SquareIndex, kind: chess.Kind): void {
    const entity = this.pieces.get(square);
    if (entity === undefined || this.seats.has(entity)) return;
    recutStatue(this.instance, entity, kind);
  }

  /** The move is done: end the match, or announce a check and start the other side's clock (R20). */
  private afterMove(): void {
    const over = this.outcome();
    if (over !== null) {
      this.finish(over);
      return;
    }
    const side = this.position.toMove;
    if (chess.inCheck(this.position, side)) this.announce('check', { side: SIDE_NAMES[side] });
    this.startTurn();
  }

  /** Counts the position now on the board (R21). */
  private count(): void {
    const key = chess.repetitionKey(this.position);
    this.stood.set(key, (this.stood.get(key) ?? 0) + 1);
  }

  /** How the position on the board ends the match, or null if play goes on. Mate comes before any draw, and a draw before dusk (R20 to R22). */
  private outcome(): Result | null {
    const { end } = chess.statusOf(this.position);
    if (end !== null) return { winner: end === 'checkmate' ? chess.otherSide(this.position.toMove) : null, how: end };
    const draw = chess.automaticDraw(this.position, this.stood.get(chess.repetitionKey(this.position)) ?? 1);
    if (draw !== null) return { winner: null, how: draw };
    // Soot's move ends a move by each side, and raises the number.
    if (this.position.moveNumber <= this.def.duskMoves) return null;
    const { points } = this.ctx.use('chess');
    const lead = chess.material(this.position, 'chalk', points) - chess.material(this.position, 'soot', points);
    return { winner: lead === 0 ? null : lead > 0 ? 'chalk' : 'soot', how: 'dusk' };
  }

  // White flag and shaking hands (R23)

  /** Sets one of a player's switches. Returns the reason if it is refused. */
  flip(entity: EntityId, which: 'flag' | 'shake', on: boolean): string | null {
    const seat = this.seats.get(entity);
    if (seat === undefined) return 'not_seated';
    if (!this.running) return 'no_match';
    seat[which] = on;
    this.recount();
    return null;
  }

  private switched(side: chess.Side, which: 'flag' | 'shake'): number {
    return this.seatedOn(side).filter((s) => s[which]).length;
  }

  /** Ends the match if more than half of a side flies the white flag, or more than half of each offers to shake hands. */
  private recount(): void {
    // A move that has just ended the game counts first.
    if (!this.running || (this.phase === 'playing' && this.outcome() !== null)) return;
    const most = (side: chess.Side, which: 'flag' | 'shake'): boolean =>
      this.switched(side, which) * 2 > this.seatedOn(side).length;
    for (const side of ['chalk', 'soot'] as const)
      if (most(side, 'flag')) {
        this.finish({ winner: chess.otherSide(side), how: 'resignation' });
        return;
      }
    if (most('chalk', 'shake') && most('soot', 'shake')) this.finish({ winner: null, how: 'handshake' });
  }

  /** Ends the match (R29): everyone is free at once, and the board is Gathering again 15 seconds later. */
  private finish(result: Result): void {
    const { world, config } = this.ctx;
    const players = this.seatedPlayers();
    const { chalk, soot } = this.peopled;
    this.record = withResult(this.record, { ...result, moves: this.moves, players: { chalk: chalk.size, soot: soot.size } });
    this.ctx.store.set(recordKey(this.id), this.record);
    this.clearBoard();
    this.result = result;
    this.phase = 'finished';
    this.endsAt = world.tick + world.ticksFor(config.resetMs);
    this.announceResult(result);
    this.instance.events.emit(MatchEnded, { board: this.id, ...result, players, at: this.spot() });
  }

  /**
   * The Umpire says one of their lines about something to everyone in the
   * enclosure: a line of chat, and an event for the words over their head.
   * Returns whether anybody was there to hear it.
   */
  private announce(about: UmpireEvent, words: Readonly<Record<string, string | number>>): boolean {
    const near = this.instance.entities.with(PlayerControlled, Position).filter((id) => this.inEnclosure(id));
    const figure = this.placeUmpire();
    if (this.says !== undefined && figure !== null)
      speak(this.ctx, this.says, { board: this.id, figure, about, words: { board: this.def.name, ...words }, to: near });
    return near.length > 0;
  }

  private announceResult({ winner, how }: Result): void {
    const sides: Record<string, string> = winner === null ? {} : { winner: SIDE_NAMES[winner], loser: SIDE_NAMES[chess.otherSide(winner)] };
    const why = how === 'repetition' || how === 'fifty_moves' || how === 'material' ? this.says?.draws[how] : undefined;
    const count = how === 'dusk' ? this.says?.dusk?.[winner === null ? 'level' : 'won'] : undefined;
    this.announce(ABOUT[how], { ...sides, ...(why && { why }), ...(count && { result: fillIn(count, sides) }) });
  }

  /** Has a glow in the side's colour on every square that a live offer goes to, and on no other. */
  private placeGlows(): void {
    const wanted = new Set(this.phase === 'turn' ? this.offers.map((o) => o.move.to) : []);
    const { entities } = this.instance;
    for (const [square, glow] of this.glows)
      if (!wanted.has(square)) {
        entities.destroy(glow);
        this.glows.delete(square);
      }
    for (const square of wanted) {
      if (this.glows.has(square)) continue;
      const glow = entities.create();
      entities.set(glow, Position, { ...this.tileOf(square), floor: 0, facing: 'south' });
      entities.set(glow, Unsaved, {});
      this.ctx.use('particles').attach(glow, GLOW[this.position.toMove]);
      this.glows.set(square, glow);
    }
  }

  /** Puts the Umpire beside the rope, if they are not there: a plain figure that blocks its tile and is never saved. */
  private placeUmpire(): EntityId | null {
    const { entities } = this.instance;
    if (this.says === undefined || (this.umpire !== null && entities.exists(this.umpire))) return this.umpire;
    const { speaker, animation } = this.says;
    const id = placeFigure(this.instance, { at: this.toMap(this.layout.umpire), sprite: 'rank-and-file:umpire', animation, name: speaker });
    entities.set(id, Umpire, { board: this.id });
    this.umpire = id;
    return id;
  }

  /** Whether an entity stands in the enclosure: the board, its benches, its stands and the grass between. */
  inEnclosure(entity: EntityId): boolean {
    const at = this.instance.entities.get(entity, Position);
    return at?.floor === 0 && isInEnclosure(this.layout, this.anchor, at);
  }

  /** Takes a piece off the board: a statue is gone, and a player goes to their side's bench, still seated (R24). */
  private remove(entity: EntityId): void {
    const seat = this.seats.get(entity);
    if (seat === undefined) {
      this.instance.entities.destroy(entity);
      return;
    }
    this.setSquare(seat, null);
    this.carryToFree(entity, this.layout.bench[seat.side]);
  }

  /** Sets which piece a seated player is, and tells everyone who sees them. */
  private setSquare(seat: SeatedPlayer, square: chess.SquareIndex | null): void {
    seat.square = square;
    const name = square === null ? null : chess.squareName(square);
    this.instance.entities.set(seat.entity, Seat, { board: this.id, side: seat.side, square: name });
  }

  // Offers and backs (R7, R8, R9)

  /** Why a player may not offer or back now, or null if they may. */
  notNow(player: EntityId): string | null {
    const seat = this.seats.get(player);
    if (seat === undefined) return 'not_seated';
    if (this.phase === 'playing') return 'move_being_played';
    if (this.phase !== 'turn') return 'no_match';
    if (seat.side !== this.position.toMove) return 'not_your_turn';
    return this.forced ? 'forced_move' : null;
  }

  /** Offers a move and backs it. Returns the reason if it is refused. */
  offer(player: EntityId, asked: chess.Move): string | null {
    const refused = this.notNow(player);
    if (refused !== null) return refused;
    const move = chess.fullMove(this.position, asked);
    const live = this.offers.find((o) => chess.sameMove(o.move, move));
    if (live !== undefined) {
      this.moveBack(player, live.number);
      return null;
    }
    const illegal = chess.refusal(this.position, move);
    if (illegal !== null) return illegal;
    if (this.offersLeft(player) === 0) return 'offers_spent';
    if (this.offers.length >= this.ctx.config.offersPerTurn) return 'offers_full';
    const number = this.offers.length + 1;
    this.offers.push({ number, move, by: player, byName: this.seats.get(player)?.name ?? '?' });
    this.backs.set(player, number);
    this.instance.events.emit(OfferMade, {
      board: this.id,
      side: this.position.toMove,
      player,
      number,
      from: chess.squareName(move.from),
      to: chess.squareName(move.to),
      ...(move.promotion && { promotion: move.promotion }),
      at: this.spot(move.to),
    });
    return null;
  }

  private moveBack(player: EntityId, number: number): void {
    if (this.backs.get(player) === number) return;
    this.backs.set(player, number);
    this.instance.events.emit(BackMoved, { board: this.id, side: this.position.toMove, offer: number });
  }

  /** Moves a player's back to an offer. Returns the reason if it is refused. */
  back(player: EntityId, number: number): string | null {
    const refused = this.notNow(player);
    if (refused !== null) return refused;
    if (!this.offers.some((o) => o.number === number)) return 'no_such_offer';
    this.moveBack(player, number);
    return null;
  }

  private offersLeft(player: EntityId): number {
    return this.ctx.config.offersPerPlayer - this.offers.filter((o) => o.by === player).length;
  }

  /** Who backs an offer. */
  private backers(offer: Offer): SeatedPlayer[] {
    return [...this.seats.values()].filter((s) => this.backs.get(s.entity) === offer.number);
  }

  /** A back counts 1, or 2 when the offer moves the backer's own piece (R9). From the bench it is always 1 (R24). */
  private weight(offer: Offer): number {
    return this.backers(offer).reduce((n, s) => n + (s.square === offer.move.from ? 2 : 1), 0);
  }

  offerViews(): OfferView[] {
    return this.offers.map((o) => ({
      number: o.number,
      from: chess.squareName(o.move.from),
      to: chess.squareName(o.move.to),
      ...(o.move.promotion && { promotion: o.move.promotion }),
      by: o.byName,
      backs: this.backers(o).length,
      weight: this.weight(o),
    }));
  }

  // What players are told

  /** Sends the board's state to everyone near, and to each seated player who on their side backs what. */
  private publish(): void {
    const { entities } = this.instance;
    if (this.stateEntity === null || !entities.exists(this.stateEntity)) {
      this.stateEntity = entities.create();
      const middle = this.layout.size / 2;
      entities.set(this.stateEntity, Position, { ...this.toMap({ x: middle, y: middle }), floor: 0, facing: 'south' });
      entities.set(this.stateEntity, Unsaved, {});
    }
    this.send(this.stateEntity, BoardState, {
      board: this.id,
      anchor: { x: this.anchor.x, y: this.anchor.y },
      size: this.layout.size,
      phase: this.phase,
      position: chess.writePosition(this.position),
      endsAt: this.endsAt === null ? null : (this.endsAt * 1000) / this.ctx.world.tickRate,
      seated: { chalk: this.seatedOn('chalk').length, soot: this.seatedOn('soot').length },
      dithers: { ...this.dithers },
      flags: { chalk: this.switched('chalk', 'flag'), soot: this.switched('soot', 'flag') },
      shakes: { chalk: this.switched('chalk', 'shake'), soot: this.switched('soot', 'shake') },
      offers: this.offerViews(),
      lastMove: this.lastMove && {
        from: chess.squareName(this.lastMove.from),
        to: chess.squareName(this.lastMove.to),
      },
      result: this.result,
    });
    this.send(this.stateEntity, BoardRoster, {
      players: [...this.seats.values()].map(({ name, side, square }) => ({
        name,
        side,
        square: square === null ? null : chess.squareName(square),
      })),
    });
    for (const side of ['chalk', 'soot'] as const) {
      const players = this.seatedOn(side);
      const backs = players.flatMap((s) => {
        const offer = this.backs.get(s.entity);
        return offer === undefined ? [] : [{ name: s.name, offer }];
      });
      for (const { entity, flag, shake } of players) {
        this.send(entity, Ballot, {
          mine: this.backs.get(entity) ?? null,
          offersLeft: this.offersLeft(entity),
          backs,
        });
        this.send(entity, Switches, { flag, shake });
      }
    }
  }

  /** Sets a component if its value changed since this board last set it. */
  private send<C extends typeof BoardState | typeof BoardRoster | typeof Ballot | typeof Switches>(
    entity: EntityId,
    def: C,
    value: ComponentValue<C>,
  ): void {
    const text = JSON.stringify(value);
    const key = `${entity} ${def.id}`;
    if (this.sent.get(key) === text && this.instance.entities.has(entity, def)) return;
    this.sent.set(key, text);
    this.instance.entities.set(entity, def, value);
  }

  seatInfo(entity: EntityId): SeatInfo | undefined {
    const seat = this.seats.get(entity);
    if (seat === undefined) return undefined;
    const { name, side, square } = seat;
    const character = this.characterOf(entity) ?? '';
    return { entity, name, character, board: this.id, side, square: square === null ? null : chess.squareName(square) };
  }

  seatInfos(): SeatInfo[] {
    return [...this.seats.keys()].flatMap((entity) => this.seatInfo(entity) ?? []);
  }

  seatedOn(side: chess.Side): SeatedPlayer[] {
    return [...this.seats.values()].filter((s) => s.side === side);
  }

  /** Removes the statues and unseats everyone. */
  private clearBoard(): void {
    this.setGates(false);
    for (const entity of this.pieces.values()) if (!this.seats.has(entity)) this.instance.entities.destroy(entity);
    this.pieces.clear();
    for (const entity of [...this.seats.keys()]) this.unseat(entity);
  }

  /** The unseated player standing on a square. */
  private playerOn(square: chess.SquareIndex): EntityId | undefined {
    const { x, y } = this.tileOf(square);
    const { index, entities } = this.instance;
    return index.at(x, y, 0).find((id) => {
      const at = entities.get(id, Position);
      // A walker also holds the tile it is stepping to; it stands on its position.
      return at?.x === x && at.y === y && entities.has(id, PlayerControlled) && !this.isSeated(id);
    });
  }

  /** Seated at this or any other board (R40). */
  private isSeated(entity: EntityId): boolean {
    return this.instance.entities.get(entity, Seat)?.board != null;
  }

  /** Makes a player the piece on a square, or seats them on the bench. They must stand there, or be on their way by transfer. */
  private seat(entity: EntityId, square: chess.SquareIndex | null, side: chess.Side): void {
    const { entities } = this.instance;
    const seat: SeatedPlayer = { entity, name: entities.get(entity, Name)?.name ?? '?', side, square, flag: false, shake: false };
    this.seats.set(entity, seat);
    this.peopled[side].add(this.characterOf(entity) ?? '');
    if (square !== null) this.pieces.set(square, entity);
    this.setSquare(seat, square);
    this.halt(entity);
  }

  /** Stops a player's walk. The step under way is dropped, so they stay on their tile. */
  private halt(entity: EntityId): void {
    const { entities } = this.instance;
    const movement = entities.get(entity, Movement);
    if (movement !== undefined) entities.set(entity, Movement, { ...movement, path: [], step: null });
  }

  /** Frees a player. Their piece, if they still are one, is the caller's to see to. */
  private unseat(entity: EntityId): void {
    this.seats.delete(entity);
    this.backs.delete(entity);
    for (const def of [Ballot, Switches]) this.sent.delete(`${entity} ${def.id}`);
    const { entities } = this.instance;
    if (!entities.exists(entity)) return;
    entities.set(entity, Seat, { board: null, side: null, square: null });
    entities.set(entity, Ballot, { mine: null, offersLeft: 0, backs: [] });
    entities.set(entity, Switches, { flag: false, shake: false });
  }

  /** Puts a player in a statue's place during a match (`board:seat`). A string says why not. */
  takeOver(entity: EntityId, square: chess.SquareIndex): true | string {
    const piece = this.position.squares[square] ?? null;
    const there = this.pieces.get(square);
    if (piece === null || there === undefined) return `No piece stands on ${chess.squareName(square)}.`;
    if (this.seats.has(there)) return `${this.seats.get(there)?.name} is the piece on ${chess.squareName(square)}.`;
    if (this.isSeated(entity)) return 'They are already seated.';
    this.instance.entities.destroy(there);
    this.seat(entity, square, piece.side);
    this.carry(entity, this.tileOf(square));
    return true;
  }

  /** The side whose bench a player stands on, or null. */
  benchUnder(entity: EntityId): chess.Side | null {
    const at = this.instance.entities.get(entity, Position);
    if (at === undefined || at.floor !== 0) return null;
    const { x, y } = this.toLocal(at);
    return (['chalk', 'soot'] as const).find((side) => this.layout.bench[side].some((p) => p.x === x && p.y === y)) ?? null;
  }

  /**
   * Puts a player in a statue's place: one of this side's bench (R25), or
   * someone not in the match who stands on a side's empty bench (R26).
   * Returns the reason if it is refused.
   */
  stepIn(entity: EntityId, square: chess.SquareIndex): string | null {
    if (this.phase === 'playing') return 'move_being_played';
    if (this.phase !== 'turn') return 'no_match';
    if (this.unseated.has(this.characterOf(entity) ?? '')) return 'unseated';
    const seat = this.seats.get(entity);
    if (seat !== undefined && seat.square !== null) return 'already_a_piece';
    const side = seat?.side ?? this.benchUnder(entity);
    if (side === null) return 'not_on_bench';
    const statue = this.pieces.get(square);
    if (statue === undefined || this.seats.has(statue)) return 'not_a_statue';
    if (this.position.squares[square]?.side !== side) return 'not_your_piece';
    // With the bench empty and a statue left, the side has fewer players than pieces, so it never gets too many.
    if (seat === undefined && this.seatedOn(side).some((s) => s.square === null)) return 'bench_first';
    this.instance.entities.destroy(statue);
    if (seat === undefined) this.seat(entity, square, side);
    else {
      this.pieces.set(square, entity);
      this.setSquare(seat, square);
      this.halt(entity);
    }
    this.carry(entity, this.tileOf(square));
    this.instance.events.emit(SteppedIn, { board: this.id, side, square: chess.squareName(square), player: entity });
    return null;
  }

  /** A seated player stops being a piece; a statue takes their square. */
  leave(entity: EntityId): void {
    const seat = this.seats.get(entity);
    if (seat === undefined) return;
    this.unseat(entity);
    const piece = seat.square === null ? null : this.position.squares[seat.square];
    if (seat.square !== null && piece) this.spawnStatue(seat.square, piece);
    // One head fewer may make a majority of the rest (R23).
    this.recount();
  }

  /** The player chose Leave match (R27): their piece is a statue, and they stand free outside the rope. */
  leaveMatch(entity: EntityId): string | null {
    if (!this.running) return 'no_match';
    this.wentAway(entity);
    this.sendOff(entity);
    return null;
  }

  /**
   * A moderator takes a player out of the match (`board:unseat`). It is like
   * leaving, but the match does not hold their side for them: they are not
   * seated again until the next one.
   */
  unseatForGood(entity: EntityId): void {
    const character = this.characterOf(entity);
    if (character !== undefined) this.unseated.add(character);
    this.leave(entity);
    this.sendOff(entity);
  }

  /** Puts a player who has just given up their seat outside the rope. */
  private sendOff(entity: EntityId): void {
    // Leaving may have ended the match, and then everyone is free where they stand.
    if (!this.running) return;
    this.clearStrays();
    // On their way to a square already, they are sent on from there.
    if (this.beingCarried(entity)) this.carryToFree(entity, this.layout.stands);
  }

  /** A player gives up their seat, by choice or by leaving the world. The match remembers their side (R27). */
  wentAway(entity: EntityId): void {
    const seat = this.seats.get(entity);
    if (seat === undefined) return;
    const character = this.characterOf(entity);
    if (character !== undefined) this.leavers.set(character, seat.side);
    this.leave(entity);
  }

  /** Someone came into the world. If they left this match, they are on their old side's bench again (R27). */
  welcomeBack(entity: EntityId): void {
    const side = this.leavers.get(this.characterOf(entity) ?? '');
    if (!this.running || side === undefined || this.isSeated(entity)) return;
    // A late arrival may have filled the side. It never seats more players than it had pieces (R26).
    if (this.seatedOn(side).length >= this.started[side]) return;
    this.seat(entity, null, side);
    this.carryToFree(entity, this.layout.bench[side]);
  }

  private characterOf(entity: EntityId): string | undefined {
    return this.instance.entities.get(entity, PlayerControlled)?.characterId;
  }

  /**
   * Carries an entity to a tile when the engine next moves people: at the
   * end of this tick, or of the next one if asked between ticks.
   */
  carry(entity: EntityId, to: Point): void {
    this.carried.set(entity, { tick: this.ctx.world.tick, to: `${to.x},${to.y}` });
    this.instance.requestTransfer(entity, { map: this.mapId, x: to.x, y: to.y, floor: 0 });
  }

  /** On their way already. Asking twice would push them off the tile they land on. */
  private beingCarried(entity: EntityId): boolean {
    const last = this.carried.get(entity);
    if (last === undefined) return false;
    if (this.ctx.world.tick - last.tick <= 1) return true;
    this.carried.delete(entity);
    return false;
  }

  private spawnStatue(square: chess.SquareIndex, piece: chess.Piece): void {
    this.pieces.set(square, placeStatue(this.instance, this.tileOf(square), piece));
  }

  /** The board in a few lines of text, for `board:state`. */
  describe(): string {
    const { tick, tickRate } = this.ctx.world;
    const left = this.endsAt === null ? '-' : `${((this.endsAt - tick) / tickRate).toFixed(1)} s`;
    const seats = [...this.seats.values()].map((s) => `${s.name} (${s.side} ${s.square === null ? 'bench' : chess.squareName(s.square)})`);
    return [
      `${this.def.name} (${this.id}): ${this.phase}`,
      `position: ${chess.writePosition(this.position)}`,
      `clock: ${left}`,
      `record: Chalk ${this.record.chalk}, Soot ${this.record.soot}, draws ${this.record.draws}`,
      `dither marks: Chalk ${this.dithers.chalk}, Soot ${this.dithers.soot}`,
      `seats: ${seats.length === 0 ? 'none' : seats.join(', ')}`,
      ...this.offerViews().map((o) => `offer ${o.number}: ${o.from}${o.to}${o.promotion ? ` ${o.promotion}` : ''} by ${o.by}, ${o.backs} back(s), weight ${o.weight}`),
    ].join('\n');
  }
}
