import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Bot } from '@flagstone-engine/bots';
import type { EntityId, MapId } from '@flagstone-engine/schema';
import { openProject } from '@flagstone-engine/server';
import { Blocker, type MapInstance, Position, Sprite } from '@flagstone-engine/sim';
import type { ScenarioContext, StartGameOptions, TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { isOnBoard, type Kind, KINDS, readPosition, squareName } from '../chess/rules.ts';
import { PieceSchema } from '../chess/shared.ts';
import config from '../../flagstone.config.ts';
import { boardLayout, isInsideRope } from './layout.ts';
import { BoardConfigSchema, type BoardDef, BoardSchema, Seat, UmpireSays } from './shared.ts';
import { fillIn, type LineEvent, type UmpireEvent, type UmpireLines, UmpireLinesSchema } from './umpire.ts';

/** Helpers for the module's scenario tests. */

/** The Umpires, by their name in `content/umpire_lines`, and the boards they stand at. */
export const UMPIRES = { hob: 'The Well Dispute', ottoline: 'The Hedge Dispute', pip: 'The Goose Dispute', marrow: 'The Bridge Toll' } as const;
export type UmpireName = keyof typeof UMPIRES;
/** Everyone with lines: the Umpires, and the Long Game's Tallykeeper. */
const SPEAKERS = { ...UMPIRES, wenna: 'The Long Game' } as const;
export type SpeakerName = keyof typeof SPEAKERS;

/** An Umpire's line set, from content. */
export const linesOf = (umpire: SpeakerName): UmpireLines =>
  UmpireLinesSchema.parse(JSON.parse(readFileSync(new URL(`../../content/umpire_lines/lines_${umpire}.json`, import.meta.url), 'utf8')));

/** What `flagstone.config.ts` sets for a module; the module's own schema fills in the rest. */
export const configOf = (id: string): unknown =>
  (config.modules as readonly (readonly [{ readonly def: { readonly id: string } }, unknown])[]).find(([module]) => module.def.id === id)?.[1];
const boardDef = (name: string): BoardDef => BoardSchema.parse(JSON.parse(readFileSync(new URL(`../../content/boards/${name}.json`, import.meta.url), 'utf8')));

/** The numbers the game plays by, read from its content and config. A test of a rule takes them from here and holds none of its own. */
export const RULES = {
  ...BoardConfigSchema.parse(configOf('board')),
  well: boardDef('well_dispute'),
  hedge: boardDef('hedge_dispute'),
  goose: boardDef('goose_dispute'),
  bridge: boardDef('bridge_toll'),
} as const;

/** What each kind of piece counts at dusk (R22), from `content/pieces`. */
export const POINTS = Object.fromEntries(
  KINDS.map((kind) => [kind, PieceSchema.parse(JSON.parse(readFileSync(new URL(`../../content/pieces/${kind}.json`, import.meta.url), 'utf8'))).points ?? 0]),
) as Record<Kind, number>;
/** Milliseconds as ticks. */
export const ticksOf = (ms: number): number => (ms * (config.tickRate ?? 20)) / 1000;
/** Until an offer with a majority may be played (R10). */
export const FLOOR = { ms: RULES.earlyPlayMs } as const;
/** From a move being chosen to the other side's turn, and a tick more (R14). */
export const PLAYED = { ticks: ticksOf(RULES.playMs) + 1 } as const;
/** Until a forced move has been played and is over (R13, R14). */
export const FORCED = { ms: RULES.forcedMoveMs + RULES.playMs + 500 } as const;

const game = fileURLToPath(new URL('../..', import.meta.url));
export const GREEN = 'rank-and-file:midsummer_cross' as MapId;
export const WELL = 'rank-and-file:well_dispute';
export const HEDGE = 'rank-and-file:hedge_dispute';
export const GOOSE = 'rank-and-file:goose_dispute';
export const BRIDGE = 'rank-and-file:bridge_toll';

/** Each board's enclosure on the map: its anchor, and squares a side (docs/content.md, Maps). */
const PLACES: Readonly<Record<string, { readonly x: number; readonly y: number; readonly size: number }>> = {
  [WELL]: { x: 20, y: 16, size: 8 },
  [HEDGE]: { x: 78, y: 16, size: 8 },
  [GOOSE]: { x: 22, y: 52, size: 6 },
  [BRIDGE]: { x: 82, y: 52, size: 6 },
};
const placeOf = (board: string) => {
  const there = PLACES[board];
  if (there === undefined) throw new Error(`${board} is not in PLACES.`);
  return there;
};
/** A board's name as the commands take it. */
const nameOf = (board: string): string => board.split(':')[1] ?? board;

export interface BoardGame extends StartGameOptions {
  /** Changes to the Well Dispute's definition. */
  readonly well?: Partial<BoardDef>;
  /** The same for any board, by ID. */
  readonly boards?: Readonly<Record<string, Partial<BoardDef>>>;
}

/** Starts the game, with its boards changed for the test. */
export async function boardGame(t: ScenarioContext, options: BoardGame = {}): Promise<TestWorld> {
  const { well = {}, boards: changes = {}, ...rest } = options;
  const { project } = await openProject(game);
  const boards = project?.content.get('boards') as Map<string, { value: unknown }> | undefined;
  if (project === null || boards === undefined) throw new Error('The game does not load.');
  for (const [id, change] of Object.entries({ [WELL]: well, ...changes })) {
    const entry = boards.get(id);
    if (entry === undefined) throw new Error(`There is no board ${id}.`);
    boards.set(id, { ...entry, value: { ...(entry.value as BoardDef), ...change } });
  }
  return t.startGame(project, rest);
}

export function greenOf(world: TestWorld): MapInstance {
  const instance = world.instance(GREEN);
  if (instance === undefined) throw new Error('The green is not running.');
  return instance;
}

/** The tile of a board's square: a1 of the Well Dispute is (21,24). */
export function tileOf(square: string, board = WELL): { x: number; y: number } {
  const { x, y, size } = placeOf(board);
  return { x: x + 1 + 'abcdefgh'.indexOf(square.charAt(0)), y: y + size + 1 - Number(square.charAt(1)) };
}

/** The tile of a square, as events give it. */
export const spot = (square: string, board = WELL) => ({ ...tileOf(square, board), floor: 0 });
/** The middle of a board, as events give it. */
export const middle = (board = WELL) => {
  const { x, y, size } = placeOf(board);
  return { x: x + size / 2, y: y + size / 2, floor: 0 };
};

/** Whether a tile is on a side's bench of a board. */
export const onBench = (side: 'chalk' | 'soot', tile: { x: number; y: number } | undefined, board = WELL): boolean => {
  const { x, y, size } = placeOf(board);
  return tile !== undefined && boardLayout(size).bench[side].some((p) => p.x + x === tile.x && p.y + y === tile.y);
};

/** One of the tiles of a board's stands, or of a side's bench. */
export function sideTile(board: string, where: 'stands' | 'chalk' | 'soot', index: number): { x: number; y: number } {
  const { x, y, size } = placeOf(board);
  const { stands, bench } = boardLayout(size);
  const tile = (where === 'stands' ? stands : bench[where])[index];
  if (tile === undefined) throw new Error(`${board} has no tile ${index} there.`);
  return { x: x + tile.x, y: y + tile.y };
}

/** Where an entity stands, on the server. */
export function at(world: TestWorld, entity: number): { x: number; y: number } | undefined {
  const p = greenOf(world).entities.get(entity as EntityId, Position);
  return p === undefined ? undefined : { x: p.x, y: p.y };
}

/** Where the Long Game stands (docs/content.md, Maps). */
export const LONG_GAME = { x: 50, y: 34 } as const;

const isStatue = (world: TestWorld, id: EntityId): boolean => greenOf(world).entities.get(id, Sprite)?.spriteId.includes('statue') === true;
const isLongGames = (world: TestWorld, id: EntityId): boolean => {
  const p = at(world, id);
  return p !== undefined && isInsideRope(boardLayout(8), LONG_GAME, p);
};
/** Every statue on the green but the Long Game's, which always stand: those of the matches. */
export const matchStatues = (world: TestWorld): EntityId[] =>
  greenOf(world).entities.with(Sprite).filter((id) => isStatue(world, id) && !isLongGames(world, id));
/** The Long Game's statues. */
export const longGameStatues = (world: TestWorld): EntityId[] =>
  greenOf(world).entities.with(Sprite).filter((id) => isStatue(world, id) && isLongGames(world, id));

/** Runs a command that must work. */
export function run(world: TestWorld, line: string): string {
  const result = world.command(line);
  if (!result.ok) throw new Error(`${line}: ${result.output}`);
  return result.output;
}

/** Moves players to squares of a board, as an admin. */
export async function place(world: TestWorld, places: Readonly<Record<string, string>>, board = WELL): Promise<void> {
  for (const [name, square] of Object.entries(places)) {
    const { x, y } = tileOf(square, board);
    run(world, `teleport ${name} ${x} ${y}`);
  }
  await world.advance({ ticks: 1 });
}

/** Offers a move written `e2e4`, or `e7e8` with the piece a pawn becomes. */
export const offer = (bot: Bot, move: string, promotion?: string) =>
  bot.intent('board:offer', { from: move.slice(0, 2), to: move.slice(2, 4), ...(promotion && { promotion }) });
export const back = (bot: Bot, number: number) => bot.intent('board:back', { offer: number });

/** What the Umpire said to a player, in order: all of it, or only about some things. */
export function said(bot: Bot, ...about: readonly LineEvent[]): string[] {
  const events = bot.events().filter((e) => e.name === UmpireSays.name);
  return events
    .map((e) => UmpireSays.schema.parse(e.data))
    .filter((e) => about.length === 0 || about.includes(e.about))
    .map((e) => e.text);
}

/** The events that end a match, so `said(bot, ...ENDINGS)` is how it was announced. */
export const ENDINGS = [
  'white_flag',
  'handshake',
  'checkmate',
  'stalemate',
  'automatic_draw',
  'dusk_rule',
  'forfeit',
  'abandoned_side',
] as const satisfies readonly UmpireEvent[];

/** Matches either of an Umpire's lines about something, with its blanks filled in. */
export function lineOf(umpire: SpeakerName, about: LineEvent, words: Readonly<Record<string, string | number>> = {}): unknown {
  const lines = (linesOf(umpire).lines[about] ?? []).map((line) => fillIn(line, { board: SPEAKERS[umpire], ...words }));
  return expect.stringMatching(new RegExp(`^(${lines.map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`));
}
/** The same for Hob, at the Well Dispute. */
export const hob = (about: UmpireEvent, words?: Readonly<Record<string, string | number>>): unknown => lineOf('hob', about, words);

/** Offers a move as the only voter of the side and waits until its 1.5 seconds are over. */
export async function playMove(world: TestWorld, bot: Bot, move: string, id = WELL): Promise<void> {
  const board = world.server.modules.use('board');
  const offered = await offer(bot, move);
  if (!offered.ok) throw new Error(`${move}: ${offered.code}`);
  while (board.phase(id) === 'turn') await world.advance({ ticks: 1 });
  while (board.phase(id) === 'playing') await world.advance({ ticks: 1 });
}

/** Bots by name, each seated on a square, with a match just started from a position (default: the start). */
export async function seated<N extends string>(
  world: TestWorld,
  places: Readonly<Record<N, string>>,
  position?: string,
  board = WELL,
): Promise<Record<N, Bot>> {
  const names = Object.keys(places) as N[];
  const bots = await world.bots(...names);
  if (position !== undefined) run(world, `board:set ${nameOf(board)} ${position}`);
  await place(world, places, board);
  run(world, `board:start ${nameOf(board)}`);
  return Object.fromEntries(names.map((n, i) => [n, bots[i]])) as Record<N, Bot>;
}

/** Every way the entities on a board differ from its position: empty when all is right. */
export function mismatches(world: TestWorld, id = WELL): string[] {
  const board = world.server.modules.use('board');
  const position = readPosition(board.position(id) ?? '');
  if (position === null) return ['no position'];
  const green = greenOf(world);
  const out: string[] = [];
  for (const [i, piece] of position.squares.entries()) {
    if (!isOnBoard(position.variant, i)) continue;
    const square = squareName(i);
    const { x, y } = tileOf(square, id);
    const entity = board.pieceOn(id, square);
    const there = green.index.at(x, y, 0).filter((e) => green.entities.has(e, Blocker));
    if (piece === null) {
      if (entity !== undefined || there.length > 0) out.push(`${square} should be empty`);
      continue;
    }
    if (entity === undefined || there.length !== 1 || there[0] !== entity) {
      out.push(`${square} should hold only its ${piece.kind}`);
      continue;
    }
    const seat = green.entities.get(entity as EntityId, Seat);
    const sprite = green.entities.get(entity as EntityId, Sprite);
    const right =
      board.seatedAt(entity) === id
        ? seat?.side === piece.side
        : sprite?.spriteId === `rank-and-file:statue_${piece.side}` && sprite.animation === piece.kind;
    if (!right) out.push(`${square} holds the wrong piece`);
  }
  return out;
}
