import type { EntityId } from '@flagstone-engine/schema';
import type { PlacedOf, ServerContext } from '@flagstone-engine/server';
import { type ComponentValue, type MapInstance, PlayerControlled, Position, Unsaved } from '@flagstone-engine/sim';
import { placeStatue } from '../board/figures.ts';
import { boardLayout, isInEnclosure, isInsideRope, type Point, squareToLocal } from '../board/layout.ts';
import * as chess from '../chess/rules.ts';
import { LongGame } from './game.ts';
import { type longgameModule, LongGameState } from './shared.ts';

type Ctx = ServerContext<typeof longgameModule>;

/** The Long Game plays ordinary chess on a big board. */
const LAYOUT = boardLayout(8);
/** Ticks between looks for strays inside the rope and for statues off their squares (R5: within a second). */
const SWEEP_EVERY = 10;
/** Where the game is in the module's store. */
export const GAME_KEY = 'game';

/** The Long Game on the map: its statues, and everyone who comes to it. */
export class LongGameRun {
  game: LongGame;
  /** The statue on each square. */
  readonly statues = new Map<chess.SquareIndex, EntityId>();
  private stateEntity: EntityId | null = null;
  private sent = '';
  private readonly ctx: Ctx;
  private readonly place: PlacedOf<unknown>;

  constructor(ctx: Ctx, place: PlacedOf<unknown>) {
    this.ctx = ctx;
    this.place = place;
    this.game = this.load();
  }

  private load(): LongGame {
    const saved = this.ctx.store.get(GAME_KEY);
    if (saved === undefined) return new LongGame();
    try {
      return LongGame.read(saved);
    } catch (error) {
      this.ctx.log(`The saved Long Game does not read, so a new one starts: ${String(error)}`);
      return new LongGame();
    }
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
    if (this.ctx.world.tick % SWEEP_EVERY === 0) this.sweep();
    this.publish();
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
    for (const [square, statue] of this.statues) {
      const at = entities.get(statue, Position);
      const { x, y } = this.tileOf(square);
      if (at !== undefined && (at.x !== x || at.y !== y)) entities.set(statue, Position, { ...at, x, y });
    }
  }

  /** Sends the game's state to everyone near, when it has changed. */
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
      lastMove: last === undefined ? null : { from: chess.squareName(last.from), to: chess.squareName(last.to) },
    };
    const text = JSON.stringify(state);
    if (text === this.sent) return;
    this.sent = text;
    entities.set(this.stateEntity, LongGameState, state);
  }
}
